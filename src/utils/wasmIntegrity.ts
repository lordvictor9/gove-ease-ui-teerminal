/**
 * GovEase WebAssembly (WASM) Binary Integrity Accelerator
 *
 * Executes a real compiled WebAssembly binary module (fnv1a_32 over WASM linear memory)
 * natively in both the browser and Node.js 22 without external build toolchains.
 *
 * Equivalent WebAssembly Text (WAT) source compiled into WASM_FNV1A_BYTES below:
 *   (module
 *     (memory (export "memory") 1)
 *     (func (export "fnv1a") (param $ptr i32) (param $len i32) (result i32)
 *       (local $hash i32)
 *       (local $i i32)
 *       (local.set $hash (i32.const -2128831035)) ;; 0x811c9dc5 FNV-1a offset basis
 *       (block $done
 *         (loop $again
 *           (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
 *           (local.set $hash
 *             (i32.mul
 *               (i32.xor
 *                 (local.get $hash)
 *                 (i32.load8_u (i32.add (local.get $ptr) (local.get $i))))
 *               (i32.const 16777619))) ;; 0x01000193 FNV-1a prime
 *           (local.set $i (i32.add (local.get $i) (i32.const 1)))
 *           (br $again)))
 *       (local.get $hash)))
 */

const WASM_FNV1A_BYTES = new Uint8Array([
  // Magic "\0asm" + Version 1
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  // Type section (id=1): 1 func type (i32, i32) -> i32
  0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01, 0x7f,
  // Function section (id=3): func 0 uses type 0
  0x03, 0x02, 0x01, 0x00,
  // Memory section (id=5): 1 memory, min 1 page (64 KiB)
  0x05, 0x03, 0x01, 0x00, 0x01,
  // Export section (id=7): export "memory" (mem 0) & "fnv1a" (func 0)
  0x07, 0x12, 0x02,
  0x06, 0x6d, 0x65, 0x6d, 0x6f, 0x72, 0x79, 0x02, 0x00,
  0x05, 0x66, 0x6e, 0x76, 0x31, 0x61, 0x00, 0x00,
  // Code section (id=10): 1 function body (57 bytes total, 55-byte body)
  0x0a, 0x39, 0x01, 0x37,
  // Locals: 2 x i32 ($hash = local 2, $i = local 3)
  0x01, 0x02, 0x7f,
  // local.set $hash (i32.const 0x811c9dc5)
  0x41, 0xc5, 0xbb, 0xf2, 0x88, 0x78, 0x21, 0x02,
  // block (void)
  0x02, 0x40,
  //   loop (void)
  0x03, 0x40,
  //     br_if 1 (i32.ge_u $i $len)
  0x20, 0x03, 0x20, 0x01, 0x4f, 0x0d, 0x01,
  //     $hash = ($hash ^ load8_u($ptr + $i)) * 0x01000193
  0x20, 0x02,
  0x20, 0x00, 0x20, 0x03, 0x6a, 0x2d, 0x00, 0x00,
  0x73,
  0x41, 0x93, 0x83, 0x80, 0x08,
  0x6c,
  0x21, 0x02,
  //     $i = $i + 1
  0x20, 0x03, 0x41, 0x01, 0x6a, 0x21, 0x03,
  //     br 0
  0x0c, 0x00,
  //   end loop
  0x0b,
  // end block
  0x0b,
  // return $hash
  0x20, 0x02,
  // end func
  0x0b,
]);

interface WasmIntegrityExports {
  memory: WebAssembly.Memory;
  fnv1a: (ptr: number, len: number) => number;
}

let cachedExports: WasmIntegrityExports | null = null;
let wasmInitFailed = false;

function getWasmExports(): WasmIntegrityExports | null {
  if (cachedExports) return cachedExports;
  if (wasmInitFailed || typeof WebAssembly === 'undefined') return null;
  try {
    const mod = new WebAssembly.Module(WASM_FNV1A_BYTES);
    const inst = new WebAssembly.Instance(mod);
    const exportsObj = inst.exports as unknown as WasmIntegrityExports;
    if (
      exportsObj &&
      exportsObj.memory instanceof WebAssembly.Memory &&
      typeof exportsObj.fnv1a === 'function'
    ) {
      cachedExports = exportsObj;
      return cachedExports;
    }
  } catch {
    wasmInitFailed = true;
  }
  return null;
}

export interface WasmIntegrityFingerprint {
  hex: string;
  byteLength: number;
  runtime: 'WebAssembly (WASM-32)' | 'JS Fallback';
}

/**
 * Computes a deterministic 32-bit FNV-1a integrity fingerprint of any UTF-8 string
 * or byte buffer using the compiled WebAssembly linear-memory kernel.
 */
export function computeWasmFnv1aFingerprint(input: string | Uint8Array): WasmIntegrityFingerprint {
  const bytes =
    typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const wasm = getWasmExports();

  if (wasm) {
    const pageBytes = wasm.memory.buffer.byteLength;
    if (bytes.byteLength > pageBytes) {
      const neededPages = Math.ceil((bytes.byteLength - pageBytes) / 65536);
      wasm.memory.grow(neededPages);
    }
    const view = new Uint8Array(wasm.memory.buffer, 0, bytes.byteLength);
    view.set(bytes);
    const unsignedHash = wasm.fnv1a(0, bytes.byteLength) >>> 0;
    return {
      hex: unsignedHash.toString(16).padStart(8, '0'),
      byteLength: bytes.byteLength,
      runtime: 'WebAssembly (WASM-32)',
    };
  }

  // Deterministic fallback if WebAssembly is disabled in a restricted environment
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return {
    hex: (hash >>> 0).toString(16).padStart(8, '0'),
    byteLength: bytes.byteLength,
    runtime: 'JS Fallback',
  };
}
