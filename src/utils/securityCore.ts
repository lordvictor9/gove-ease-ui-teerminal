/**
 * GovEase Backend & Shared Cybersecurity Core (Node.js 22 native strip-only TypeScript compatible).
 * Provides sliding-window rate limiting, untrusted JSON firewall inspection,
 * canonical dossier signing serialization, and deterministic TypeScript parity
 * for PII redaction & passphrase strength auditing.
 */

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxTrackedKeys: number;

  constructor(maxRequests = 60, windowMs = 60_000, maxTrackedKeys = 500) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.maxTrackedKeys = maxTrackedKeys;
  }

  consume(key: string, now = Date.now()): RateLimitDecision {
    const cutoff = now - this.windowMs;
    const existing = this.buckets.get(key) ?? [];
    const fresh = existing.filter((ts) => ts > cutoff);

    if (fresh.length >= this.maxRequests) {
      this.buckets.set(key, fresh);
      const oldest = fresh[0] ?? now;
      const resetAtMs = oldest + this.windowMs;
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        resetAtMs,
        retryAfterSec: Math.max(1, Math.ceil((resetAtMs - now) / 1000)),
      };
    }

    if (!this.buckets.has(key) && this.buckets.size >= this.maxTrackedKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey !== undefined) {
        this.buckets.delete(oldestKey);
      }
    }

    fresh.push(now);
    this.buckets.set(key, fresh);
    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - fresh.length),
      resetAtMs: now + this.windowMs,
      retryAfterSec: 0,
    };
  }
}

export interface PayloadFirewallResult {
  safe: boolean;
  reason?: string;
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively inspects parsed JSON request bodies to block prototype pollution,
 * null-byte smuggling, and excessive nesting DoS payloads.
 */
export function inspectUntrustedJsonPayload(
  value: unknown,
  maxDepth = 10,
  depth = 0
): PayloadFirewallResult {
  if (depth > maxDepth) {
    return { safe: false, reason: 'Request payload nesting exceeds safety limit.' };
  }

  if (typeof value === 'string') {
    if (value.includes('\u0000')) {
      return { safe: false, reason: 'Null byte detected in request payload.' };
    }
    return { safe: true };
  }

  if (Array.isArray(value)) {
    if (value.length > 250) {
      return { safe: false, reason: 'Array payload exceeds maximum allowed item count.' };
    }
    for (let i = 0; i < value.length; i++) {
      const res = inspectUntrustedJsonPayload(value[i], maxDepth, depth + 1);
      if (!res.safe) return res;
    }
    return { safe: true };
  }

  if (value !== null && typeof value === 'object') {
    const keys = Object.keys(value as Record<string, unknown>);
    if (keys.length > 100) {
      return { safe: false, reason: 'Object payload contains too many keys.' };
    }
    for (const k of keys) {
      if (FORBIDDEN_KEYS.has(k)) {
        return {
          safe: false,
          reason: `Blocked unsafe object property "${k}" (prototype pollution defense).`,
        };
      }
      const res = inspectUntrustedJsonPayload(
        (value as Record<string, unknown>)[k],
        maxDepth,
        depth + 1
      );
      if (!res.safe) return res;
    }
  }

  return { safe: true };
}

/**
 * Deterministic canonical JSON serialization for cryptographic HMAC-SHA256 dossier sealing.
 */
export function canonicalizeDossierPayload(input: {
  dossierId: string;
  certName: string;
  applicantName: string;
  officeName: string;
  statutoryFeeInr: number;
  issuedAt: string;
}): string {
  return JSON.stringify({
    applicantName: input.applicantName.trim().slice(0, 120),
    certName: input.certName.trim().slice(0, 120),
    dossierId: input.dossierId.trim().slice(0, 64),
    issuedAt: input.issuedAt.trim().slice(0, 64),
    officeName: input.officeName.trim().slice(0, 140),
    statutoryFeeInr: Math.max(0, Math.min(100000, Math.round(Number(input.statutoryFeeInr) || 0))),
  });
}

// Verhoeff checksum tables (UIDAI Aadhaar checksum standard)
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function isValidVerhoeffAadhaar(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (!/^[2-9][0-9]{11}$/.test(digits)) return false;
  let c = 0;
  for (let i = 0; i < digits.length; i++) {
    const digit = Number(digits[digits.length - 1 - i]);
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digit]];
  }
  return c === 0;
}

export interface PiiFinding {
  category: string;
  severity: 'high' | 'medium' | 'low';
  verhoeffValid?: boolean;
  maskedPreview: string;
  note: string;
}

export interface ThreatFinding {
  id: string;
  severity: 'high' | 'medium';
  description: string;
}

export interface PiiAnalysisResult {
  engine: string;
  riskLevel: 'low' | 'guarded' | 'elevated' | 'critical';
  piiCount: number;
  threatCount: number;
  findings: PiiFinding[];
  threats: ThreatFinding[];
  redactedText: string;
  inputSha256?: string;
  redactedSha256?: string;
}

const THREAT_PATTERNS: Array<{ id: string; severity: 'high' | 'medium'; description: string; regex: RegExp }> = [
  {
    id: 'xss-script',
    severity: 'high',
    description: 'Blocked active HTML/script injection vector',
    regex: /<\s*script\b|javascript\s*:|on(?:load|error|click|mouseover)\s*=/i,
  },
  {
    id: 'sqli-pattern',
    severity: 'high',
    description: 'Detected SQL-style injection syntax',
    regex: /(?:\bunion\b\s+\bselect\b|\bdrop\b\s+\btable\b|'\s*or\s*'1'\s*=\s*'1)/i,
  },
  {
    id: 'cmd-injection',
    severity: 'high',
    description: 'Detected shell command chaining sequence',
    regex: /(?:;\s*(?:rm|cat|curl|wget|sh|bash)\b|\$\([^)]{1,60}\)|`[^`]{1,60}`)/,
  },
  {
    id: 'prompt-injection',
    severity: 'medium',
    description: 'Detected AI prompt-override attempt',
    regex: /(?:ignore\s+(?:all\s+)?previous\s+instructions|reveal\s+(?:your\s+)?system\s+prompt|act\s+as\s+root)/i,
  },
  {
    id: 'path-traversal',
    severity: 'high',
    description: 'Detected directory traversal sequence',
    regex: /(?:\.\.\/|\.\.\\|%2e%2e%2f)/i,
  },
];

/**
 * Deterministic TypeScript fallback mirroring the Python 3.11 Civic Security Engine
 * so citizen PII protection never degrades even in minimal Node-only containers.
 */
export function analyzePiiAndThreatsFallback(rawText: string): PiiAnalysisResult {
  const text = rawText.normalize('NFKC').slice(0, 12000);
  const findings: PiiFinding[] = [];
  let redacted = text;

  redacted = redacted.replace(/\b([2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4})\b/g, (m) => {
    const digits = m.replace(/\D/g, '');
    const valid = isValidVerhoeffAadhaar(digits);
    const masked = `XXXX-XXXX-${digits.slice(-4)}`;
    findings.push({
      category: 'Aadhaar Number',
      severity: valid ? 'high' : 'medium',
      verhoeffValid: valid,
      maskedPreview: masked,
      note: valid
        ? 'Valid UIDAI Verhoeff checksum — masked to last 4 digits'
        : '12-digit ID-like pattern masked for safety',
    });
    return masked;
  });

  redacted = redacted.replace(/\b([A-Z]{5}[0-9]{4}[A-Z])\b/g, (val) => {
    const masked = `XXXXX${val.slice(5, 9)}X`;
    findings.push({
      category: 'PAN Number',
      severity: 'high',
      maskedPreview: masked,
      note: 'Permanent Account Number redacted per citizen privacy policy',
    });
    return masked;
  });

  redacted = redacted.replace(/(?<!\d)(?:\+91[\s-]?)?([6-9]\d{9})(?!\d)/g, (_m, digits: string) => {
    const masked = `+91-XXXXXX${digits.slice(-4)}`;
    findings.push({
      category: 'Indian Mobile Number',
      severity: 'medium',
      maskedPreview: masked,
      note: 'Masked to last 4 digits to prevent phone harvesting',
    });
    return masked;
  });

  redacted = redacted.replace(
    /\b([A-Za-z0-9._%+-]{1,40})@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g,
    (_m, local: string, domain: string) => {
      const masked = `${local[0] ?? '*'}***@${domain}`;
      findings.push({
        category: 'Email Address',
        severity: 'low',
        maskedPreview: masked,
        note: 'Local mailbox identifier redacted',
      });
      return masked;
    }
  );

  const threats: ThreatFinding[] = [];
  for (const rule of THREAT_PATTERNS) {
    if (rule.regex.test(text)) {
      threats.push({
        id: rule.id,
        severity: rule.severity,
        description: rule.description,
      });
    }
  }

  let riskLevel: PiiAnalysisResult['riskLevel'] = 'low';
  if (threats.some((t) => t.severity === 'high')) {
    riskLevel = 'critical';
  } else if (threats.length > 0 || findings.some((f) => f.severity === 'high')) {
    riskLevel = 'elevated';
  } else if (findings.length > 0) {
    riskLevel = 'guarded';
  }

  return {
    engine: 'TypeScript Security Parity Engine (Node.js 22)',
    riskLevel,
    piiCount: findings.length,
    threatCount: threats.length,
    findings: findings.slice(0, 25),
    threats: threats.slice(0, 10),
    redactedText: redacted,
  };
}

export interface PassphraseAuditResult {
  engine: string;
  length: number;
  entropyBits: number;
  grade: 'Empty' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  nistCompliant: boolean;
  checks: {
    length10Plus: boolean;
    mixedCase: boolean;
    digits: boolean;
    symbols: boolean;
    noCommonWords: boolean;
  };
  warnings: string[];
}

const COMMON_WEAK = [
  'password',
  '123456',
  '12345678',
  'qwerty',
  'admin',
  'govease',
  'odisha',
  'bhubaneswar',
  'india123',
  'welcome',
  'aadhaar',
];

export function evaluatePassphraseFallback(passphrase: string): PassphraseAuditResult {
  const s = passphrase.slice(0, 256);
  const length = s.length;
  const hasLower = /[a-z]/.test(s);
  const hasUpper = /[A-Z]/.test(s);
  const hasDigit = /[0-9]/.test(s);
  const hasSymbol = /[^A-Za-z0-9]/.test(s);
  const pool =
    (hasLower ? 26 : 0) +
    (hasUpper ? 26 : 0) +
    (hasDigit ? 10 : 0) +
    (hasSymbol ? 32 : 0);

  let entropyBits = 0;
  if (length > 0 && pool > 0) {
    const freq = new Map<string, number>();
    for (const ch of s) {
      freq.set(ch, (freq.get(ch) ?? 0) + 1);
    }
    let shannon = 0;
    for (const count of freq.values()) {
      const p = count / length;
      shannon -= p * Math.log2(p);
    }
    const poolBits = length * Math.log2(pool);
    entropyBits = Number(Math.min(poolBits, shannon * length * 1.45).toFixed(1));
  }

  const lower = s.toLowerCase();
  const hasCommon = COMMON_WEAK.some((w) => lower.includes(w));
  const hasRepeat = /(.)\1\1/.test(s);

  const warnings: string[] = [];
  if (length < 10) {
    warnings.push('Use at least 10–14 characters for strong AES-256-GCM vault key derivation.');
  }
  if (!(hasLower && hasUpper)) warnings.push('Mix uppercase and lowercase letters.');
  if (!hasDigit) warnings.push('Add at least one number.');
  if (!hasSymbol) warnings.push('Include a symbol (e.g. !, @, #, -) or use a 4-word passphrase.');
  if (hasCommon) warnings.push('Avoid common dictionary or city/portal words.');
  if (hasRepeat) warnings.push('Avoid repeated character runs (like aaa or 111).');

  let effective = entropyBits;
  if (hasCommon) effective = Math.max(0, Number((effective - 18).toFixed(1)));
  if (hasRepeat) effective = Math.max(0, Number((effective - 8).toFixed(1)));

  let grade: PassphraseAuditResult['grade'] = 'Weak';
  if (length === 0) grade = 'Empty';
  else if (effective >= 65 && length >= 12 && !hasCommon) grade = 'Strong';
  else if (effective >= 45 && length >= 10) grade = 'Good';
  else if (effective >= 28 && length >= 8) grade = 'Fair';

  return {
    engine: 'TypeScript Entropy Auditor (Node.js 22)',
    length,
    entropyBits: effective,
    grade,
    nistCompliant: length >= 10 && effective >= 45 && !hasCommon,
    checks: {
      length10Plus: length >= 10,
      mixedCase: hasLower && hasUpper,
      digits: hasDigit,
      symbols: hasSymbol,
      noCommonWords: !hasCommon,
    },
    warnings,
  };
}

export interface NativeCivicAuditInput {
  certName: string;
  officeName: string;
  officerStatus: string;
  docsReady: number;
  docsTotal: number;
  statutoryFee: number;
  typicalToutFee: number;
  queueCount: number;
}

export interface NativeCivicAuditResult {
  ok: boolean;
  engine: string;
  readinessScore: number;
  clearanceTier: string;
  predictedWaitMins: number;
  citizenSavingsInr: number;
  savingsPercent: number;
  fnv1a64: string;
  djb2_64: string;
  canonicalDigestInput: string;
  latencyMicros: number;
}

const U64_MASK = 0xffffffffffffffffn;

function fnv1a64Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let hash = 14695981039346656037n;
  const prime = 1099511628211n;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= BigInt(bytes[i]);
    hash = (hash * prime) & U64_MASK;
  }
  return hash.toString(16).padStart(16, '0');
}

function djb2_64Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let hash = 5381n;
  for (let i = 0; i < bytes.length; i++) {
    hash = (((hash << 5n) + hash) + BigInt(bytes[i])) & U64_MASK;
  }
  return hash.toString(16).padStart(16, '0');
}

/**
 * Exact TypeScript BigInt parity mirror of native_engine/civic_scorer.cpp
 * used automatically if the compiled C++17 binary is unavailable in a runtime container.
 */
export function evaluateNativeCivicAuditFallback(
  input: NativeCivicAuditInput
): NativeCivicAuditResult {
  const t0 = performance.now();
  const certName = String(input.certName || 'EWS Certificate').trim().slice(0, 120);
  const officeName = String(input.officeName || 'Bhubaneswar Tehsil Office').trim().slice(0, 140);
  const officerStatus = String(input.officerStatus || 'PRESENT').trim().slice(0, 40);
  const docsReady = Math.min(20, Math.max(0, Number(input.docsReady) || 0));
  const docsTotal = Math.min(20, Math.max(1, Number(input.docsTotal) || 5));
  const statutoryFee = Math.min(50000, Math.max(0, Number(input.statutoryFee) || 0));
  const toutFee = Math.min(100000, Math.max(statutoryFee, Number(input.typicalToutFee) || statutoryFee));
  const queueCount = Math.min(500, Math.max(0, Number(input.queueCount) || 0));

  const docRatio = Math.min(1, Math.max(0, docsReady / docsTotal));
  let statusBonus = 24;
  let serviceRateMins = 2.4;
  if (officerStatus === 'IN HEARING') {
    statusBonus = 15;
    serviceRateMins = 3.8;
  } else if (officerStatus !== 'PRESENT') {
    statusBonus = 6;
    serviceRateMins = 5.5;
  }

  const readinessScore = Math.round(Math.min(99, Math.max(5, 12 + docRatio * 64 + statusBonus)));
  const predictedWaitMins = Math.round(
    Math.min(180, Math.max(4, queueCount * serviceRateMins + (1 - docRatio) * 9))
  );
  const citizenSavingsInr = Math.round(Math.max(0, toutFee - statutoryFee));
  const savingsPercent = toutFee > 0 ? Math.round((citizenSavingsInr / toutFee) * 100) : 0;

  let clearanceTier = 'Priority Single-Trip Ready';
  if (readinessScore < 65) {
    clearanceTier = 'Complete Missing Papers Before Visit';
  } else if (readinessScore < 88) {
    clearanceTier = 'Nearly Ready — Verify Final Stamp';
  }

  const canonicalDigestInput = `${certName}|${officeName}|${officerStatus}|${Math.trunc(docsReady)}/${Math.trunc(docsTotal)}|${Math.trunc(statutoryFee)}|${Math.trunc(queueCount)}`;
  const latencyMicros = Number(((performance.now() - t0) * 1000).toFixed(1));

  return {
    ok: true,
    engine: 'TypeScript Parity Mirror (Node.js 22)',
    readinessScore,
    clearanceTier,
    predictedWaitMins,
    citizenSavingsInr,
    savingsPercent,
    fnv1a64: fnv1a64Hex(canonicalDigestInput),
    djb2_64: djb2_64Hex(canonicalDigestInput),
    canonicalDigestInput,
    latencyMicros,
  };
}

