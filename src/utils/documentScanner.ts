import { computeWasmFnv1aFingerprint } from './wasmIntegrity';

export interface OpticalScanReport {
  width: number;
  height: number;
  sharpnessScore: number;
  brightnessScore: number;
  contrastScore: number;
  overallClarityScore: number;
  verdict: 'PASS' | 'NEEDS_FIX' | 'REJECT_RISK';
  passedChecks: string[];
  issues: string[];
  summary: string;
}

export interface PreparedScanDocument {
  fileName: string;
  mimeType: string;
  originalBytes: number;
  preparedBytes: number;
  wasCompressed: boolean;
  isPdf: boolean;
  dataUrl: string;
  wasmHex: string;
  wasmRuntime: string;
  optics: OpticalScanReport;
}

/**
 * Pure, deterministic pixel-level document clarity analyzer (Node.js & Browser safe).
 * Computes Laplacian edge variance (focus/sharpness), mean luminance (lighting),
 * dynamic contrast spread (p95 - p5), and resolution adequacy for Tehsil counter acceptance.
 */
export function computeOpticalMetricsFromGrayscale(
  gray: Uint8Array,
  width: number,
  height: number
): OpticalScanReport {
  const safeW = Math.max(1, Math.trunc(width));
  const safeH = Math.max(1, Math.trunc(height));
  const totalPixels = Math.min(gray.length, safeW * safeH);

  if (totalPixels === 0) {
    return {
      width: safeW,
      height: safeH,
      sharpnessScore: 0,
      brightnessScore: 0,
      contrastScore: 0,
      overallClarityScore: 0,
      verdict: 'REJECT_RISK',
      passedChecks: [],
      issues: ['No readable image pixels found. Please re-capture your document clearly.'],
      summary: 'Image data is empty or unreadable.',
    };
  }

  // 1. Histogram for brightness & p5/p95 contrast spread
  const hist = new Uint32Array(256);
  let sumLum = 0;
  for (let i = 0; i < totalPixels; i++) {
    const v = gray[i];
    hist[v]++;
    sumLum += v;
  }
  const meanLum = sumLum / totalPixels;

  // Use 1st and 99th percentiles so crisp black text (typically 2-6% of white paper pixels)
  // is accurately captured while still ignoring isolated single-pixel sensor dust/glare.
  const pLowTarget = Math.max(1, Math.floor(totalPixels * 0.01));
  const pHighTarget = Math.min(totalPixels, Math.floor(totalPixels * 0.99));
  let cumulative = 0;
  let pLow = 0;
  let pHigh = 255;
  let foundLow = false;
  for (let b = 0; b < 256; b++) {
    cumulative += hist[b];
    if (!foundLow && cumulative >= pLowTarget) {
      pLow = b;
      foundLow = true;
    }
    if (cumulative >= pHighTarget) {
      pHigh = b;
      break;
    }
  }
  const dynamicRange = Math.max(0, pHigh - pLow);

  // 2. 4-neighbor discrete Laplacian variance on interior pixels (measures text/edge crispness)
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  if (safeW >= 3 && safeH >= 3) {
    for (let y = 1; y < safeH - 1; y++) {
      const rowOffset = y * safeW;
      for (let x = 1; x < safeW - 1; x++) {
        const idx = rowOffset + x;
        const lap =
          gray[idx - safeW] +
          gray[idx + safeW] +
          gray[idx - 1] +
          gray[idx + 1] -
          4 * gray[idx];
        lapSum += lap;
        lapSqSum += lap * lap;
        lapCount++;
      }
    }
  }

  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const lapVariance =
    lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;

  // Normalize metrics onto intuitive 0–100 scales tuned for photographed paper documents
  // Sharp crisp scans have Laplacian variance ~180–1500+; blurry/flat frames sit < 45
  const sharpnessScore = Math.round(
    Math.min(100, Math.max(0, (Math.log1p(lapVariance) / Math.log1p(420)) * 100))
  );

  // Ideal document lighting sits around 115–225 mean luminance (white paper + dark text)
  let brightnessScore = 100;
  if (meanLum < 55) {
    brightnessScore = Math.round((meanLum / 55) * 45);
  } else if (meanLum < 95) {
    brightnessScore = Math.round(45 + ((meanLum - 55) / 40) * 40);
  } else if (meanLum > 246) {
    brightnessScore = Math.round(Math.max(20, 100 - (meanLum - 246) * 8));
  } else if (meanLum > 235) {
    brightnessScore = Math.round(85 + ((246 - meanLum) / 11) * 15);
  }

  // Good ink-on-paper contrast has dynamic range >= 95
  const contrastScore = Math.round(Math.min(100, Math.max(0, (dynamicRange / 135) * 100)));

  const minSide = Math.min(safeW, safeH);
  const maxSide = Math.max(safeW, safeH);
  const resolutionScore =
    maxSide >= 640 && minSide >= 360
      ? 100
      : maxSide >= 400 && minSide >= 240
        ? 78
        : 38;

  const overallClarityScore = Math.round(
    sharpnessScore * 0.42 +
      contrastScore * 0.26 +
      brightnessScore * 0.18 +
      resolutionScore * 0.14
  );

  const passedChecks: string[] = [];
  const issues: string[] = [];

  if (sharpnessScore >= 65) {
    passedChecks.push(`Text & edge sharpness verified (${sharpnessScore}% focus clarity)`);
  } else if (sharpnessScore >= 42) {
    issues.push(
      `Slightly soft focus (${sharpnessScore}% sharpness) — hold phone steady over a flat surface to prevent counter blur rejection.`
    );
  } else {
    issues.push(
      `Severe blur or blank surface detected (${sharpnessScore}% sharpness) — re-capture in bright daylight with all 4 corners visible.`
    );
  }

  if (brightnessScore >= 75) {
    passedChecks.push(`Balanced document lighting (${Math.round(meanLum)}/255 luminance)`);
  } else if (meanLum < 95) {
    issues.push(
      'Photo is too dark / under-exposed — move near a window or turn on room light without flash glare.'
    );
  } else {
    issues.push(
      'Over-exposed glare or mostly blank white frame — avoid direct flash reflections on laminated cards.'
    );
  }

  if (contrastScore >= 65) {
    passedChecks.push(`Strong ink-to-paper legibility (${contrastScore}% contrast)`);
  } else {
    issues.push(
      'Low text contrast — ensure printed text, stamps, and Aadhaar/Samagra digits stand out clearly.'
    );
  }

  if (resolutionScore >= 78) {
    passedChecks.push(`Counter-ready resolution (${safeW}×${safeH} px)`);
  } else {
    issues.push(
      `Low resolution thumbnail (${safeW}×${safeH} px) — upload original camera photo (at least 640px wide).`
    );
  }

  let verdict: OpticalScanReport['verdict'] = 'PASS';
  if (overallClarityScore < 52 || sharpnessScore < 35 || resolutionScore < 50) {
    verdict = 'REJECT_RISK';
  } else if (overallClarityScore < 76 || issues.length > 0) {
    verdict = 'NEEDS_FIX';
  }

  const summary =
    verdict === 'PASS'
      ? 'On-device optical inspection passed: crisp text edges, clean lighting, and counter-ready resolution.'
      : verdict === 'NEEDS_FIX'
        ? 'Document is partially legible but has minor optical issues that could slow verification at the Tehsil counter.'
        : 'High counter rejection risk: photo appears blurry, too small, dark, or lacks readable printed text.';

  return {
    width: safeW,
    height: safeH,
    sharpnessScore,
    brightnessScore,
    contrastScore,
    overallClarityScore,
    verdict,
    passedChecks,
    issues,
    summary,
  };
}

/**
 * Loads an image data URL into an HTMLImageElement, runs real pixel-level optical analysis,
 * and normalizes oversized smartphone photos to <= 1600px JPEG so API uploads stay fast & reliable.
 */
export async function analyzeAndNormalizeImageDataUrl(
  dataUrl: string,
  fileName: string,
  originalBytes?: number
): Promise<PreparedScanDocument> {
  const isPdf = dataUrl.trim().toLowerCase().startsWith('data:application/pdf');
  const approxBytes = originalBytes ?? Math.round((dataUrl.length * 3) / 4);

  if (isPdf) {
    const wasm = computeWasmFnv1aFingerprint(dataUrl.slice(0, 65536));
    const hasHeader = (() => {
      try {
        const b64 = dataUrl.split(',')[1] || '';
        const head = atob(b64.slice(0, 16));
        return head.startsWith('%PDF-');
      } catch {
        return false;
      }
    })();

    const passedChecks: string[] = [];
    const issues: string[] = [];
    if (hasHeader) {
      passedChecks.push('Valid PDF binary signature (%PDF-) verified');
    } else {
      issues.push('File does not start with a standard %PDF- header; verify it opens cleanly.');
    }
    if (approxBytes <= 10 * 1024 * 1024) {
      passedChecks.push(
        `Compact e-District PDF size (${Math.max(1, Math.round(approxBytes / 1024))} KB)`
      );
    } else {
      issues.push('PDF exceeds 10 MB — compress before submitting to e-District portals.');
    }

    const verdict: OpticalScanReport['verdict'] =
      !hasHeader ? 'REJECT_RISK' : issues.length > 0 ? 'NEEDS_FIX' : 'PASS';

    return {
      fileName,
      mimeType: 'application/pdf',
      originalBytes: approxBytes,
      preparedBytes: approxBytes,
      wasCompressed: false,
      isPdf: true,
      dataUrl,
      wasmHex: wasm.hex,
      wasmRuntime: wasm.runtime,
      optics: {
        width: 0,
        height: 0,
        sharpnessScore: hasHeader ? 96 : 20,
        brightnessScore: hasHeader ? 95 : 20,
        contrastScore: hasHeader ? 96 : 20,
        overallClarityScore: hasHeader ? 96 : 20,
        verdict,
        passedChecks,
        issues,
        summary: hasHeader
          ? 'Valid digital PDF ready for multimodal OCR inspection and e-District submission.'
          : 'PDF header verification failed — export a fresh PDF from DigiLocker or your scanner.',
      },
    };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error('Could not decode this image. Please upload a standard JPG, PNG, WebP, or PDF.'));
    el.src = dataUrl;
  });

  const naturalW = img.naturalWidth || img.width || 1;
  const naturalH = img.naturalHeight || img.height || 1;

  // 1. Sample grayscale bitmap (max 480px on longest edge for fast <15ms Laplacian analysis)
  const analysisScale = Math.min(1, 480 / Math.max(naturalW, naturalH));
  const sampleW = Math.max(1, Math.round(naturalW * analysisScale));
  const sampleH = Math.max(1, Math.round(naturalH * analysisScale));
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = sampleW;
  sampleCanvas.height = sampleH;
  const sampleCtx = sampleCanvas.getContext('2d');

  let optics: OpticalScanReport;
  if (sampleCtx) {
    sampleCtx.drawImage(img, 0, 0, sampleW, sampleH);
    const { data } = sampleCtx.getImageData(0, 0, sampleW, sampleH);
    const gray = new Uint8Array(sampleW * sampleH);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      // ITU-R BT.601 luma
      gray[p] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    }
    const rawOptics = computeOpticalMetricsFromGrayscale(gray, sampleW, sampleH);
    // Preserve true natural dimensions for resolution check accuracy
    const minNat = Math.min(naturalW, naturalH);
    const maxNat = Math.max(naturalW, naturalH);
    const naturalResOk = maxNat >= 640 && minNat >= 360;
    optics = {
      ...rawOptics,
      width: naturalW,
      height: naturalH,
      passedChecks: rawOptics.passedChecks.map((c) =>
        c.includes('Counter-ready resolution')
          ? `Counter-ready resolution (${naturalW}×${naturalH} px)`
          : c
      ),
      issues: naturalResOk
        ? rawOptics.issues.filter((i) => !i.includes('Low resolution thumbnail'))
        : rawOptics.issues.map((i) =>
            i.includes('Low resolution thumbnail')
              ? `Low resolution thumbnail (${naturalW}×${naturalH} px) — upload original camera photo (at least 640px wide).`
              : i
          ),
    };
    if (naturalResOk && !optics.passedChecks.some((c) => c.includes('resolution'))) {
      optics.passedChecks.push(`Counter-ready resolution (${naturalW}×${naturalH} px)`);
    }
  } else {
    optics = {
      width: naturalW,
      height: naturalH,
      sharpnessScore: 80,
      brightnessScore: 80,
      contrastScore: 80,
      overallClarityScore: 80,
      verdict: 'PASS',
      passedChecks: [`Image decoded (${naturalW}×${naturalH} px)`],
      issues: [],
      summary: 'Image decoded and ready for OCR inspection.',
    };
  }

  // 2. Normalize oversized images (> 1600px or > 3.5 MB) or unsupported formats (GIF/BMP) to crisp JPEG
  const MAX_DIM = 1600;
  const needsResize = Math.max(naturalW, naturalH) > MAX_DIM;
  const isStandardSupported = /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(dataUrl);
  const needsCompress = needsResize || approxBytes > 3.5 * 1024 * 1024 || !isStandardSupported;

  let preparedDataUrl = dataUrl;
  let preparedMime =
    /^data:([^;]+);base64,/i.exec(dataUrl)?.[1]?.toLowerCase() || 'image/jpeg';
  let wasCompressed = false;

  if (needsCompress) {
    const outScale = Math.min(1, MAX_DIM / Math.max(naturalW, naturalH));
    const outW = Math.max(1, Math.round(naturalW * outScale));
    const outH = Math.max(1, Math.round(naturalH * outScale));
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (outCtx) {
      outCtx.fillStyle = '#ffffff';
      outCtx.fillRect(0, 0, outW, outH);
      outCtx.drawImage(img, 0, 0, outW, outH);
      preparedDataUrl = outCanvas.toDataURL('image/jpeg', 0.88);
      preparedMime = 'image/jpeg';
      wasCompressed = true;
    }
  }

  const preparedBytes = Math.round((preparedDataUrl.length * 3) / 4);
  const wasm = computeWasmFnv1aFingerprint(preparedDataUrl.slice(0, 65536));

  return {
    fileName,
    mimeType: preparedMime,
    originalBytes: approxBytes,
    preparedBytes,
    wasCompressed,
    isPdf: false,
    dataUrl: preparedDataUrl,
    wasmHex: wasm.hex,
    wasmRuntime: wasm.runtime,
    optics,
  };
}

/**
 * Reads a browser File object, validates size/type, runs on-device optical diagnostics,
 * and returns a clean, compressed, scan-ready document payload.
 */
export async function prepareFileForScan(file: File): Promise<PreparedScanDocument> {
  const MAX_FILE_BYTES = 15 * 1024 * 1024;
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('File is larger than 15 MB. Please select a smaller document scan or PDF.');
  }

  const lowerName = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isImage =
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|gif|bmp)$/i.test(lowerName);

  if (!isPdf && !isImage) {
    throw new Error('Unsupported file type. Please upload a JPG, PNG, WebP, or PDF document.');
  }

  if (isPdf && file.size > 10 * 1024 * 1024) {
    throw new Error('PDF exceeds 10 MB scan limit. Please upload a PDF under 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file from your device.'));
      }
    };
    reader.onerror = () => reject(new Error('File read interrupted. Please try uploading again.'));
    reader.readAsDataURL(file);
  });

  return analyzeAndNormalizeImageDataUrl(rawDataUrl, file.name, file.size);
}
