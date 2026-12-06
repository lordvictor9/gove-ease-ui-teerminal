import type {
  NativeCivicAuditInput,
  NativeCivicAuditResult,
  PassphraseAuditResult,
  PiiAnalysisResult,
} from './securityCore';
import type { WasmIntegrityFingerprint } from './wasmIntegrity';

export interface SecurityPostureResponse {
  ok: boolean;
  runtimes: {
    nativeEngine?: {
      language: string;
      version: string;
      role: string;
      active: boolean;
      latencyMicros?: number | null;
    };
    gateway: { language: string; version: string; role: string; active: boolean };
    privacyEngine: {
      language: string;
      version: string;
      role: string;
      active: boolean;
      capabilities: string[];
    };
    integrityKernel: { language: string; version: string; role: string; active: boolean };
    browserVault: { language: string; version: string; role: string; active: boolean };
  };
  protections: string[];
}

export interface PiiScanApiResponse extends PiiAnalysisResult {
  wasmFingerprint: WasmIntegrityFingerprint;
}

export interface DossierSealInput {
  dossierId: string;
  certName: string;
  applicantName: string;
  officeName: string;
  statutoryFeeInr: number;
  issuedAt: string;
}

export interface DossierSealResponse {
  algorithm: string;
  canonicalPayload: string;
  signature: string;
  sha256: string;
  wasmFingerprint: WasmIntegrityFingerprint;
  issuedAt: string;
}

export interface DossierVerifyResponse {
  verified: boolean;
  algorithm?: string;
  recomputedSha256?: string;
  wasmFingerprint?: WasmIntegrityFingerprint;
  reason: string;
}

async function parseJsonOrThrow<T>(resp: Response): Promise<T> {
  const data = (await resp.json().catch(() => ({}))) as { error?: string } & T;
  if (!resp.ok) {
    throw new Error(data.error || `Security service error (${resp.status}).`);
  }
  return data;
}

export async function fetchSecurityPosture(): Promise<SecurityPostureResponse> {
  const resp = await fetch('/api/security/posture');
  return parseJsonOrThrow<SecurityPostureResponse>(resp);
}

export async function runNativeCivicAudit(
  input: NativeCivicAuditInput
): Promise<NativeCivicAuditResult> {
  const resp = await fetch('/api/security/native-audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<NativeCivicAuditResult>(resp);
}

export async function runPiiAndThreatScan(text: string): Promise<PiiScanApiResponse> {
  const resp = await fetch('/api/security/scan-pii', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  return parseJsonOrThrow<PiiScanApiResponse>(resp);
}

export async function auditPassphraseStrength(
  passphrase: string
): Promise<PassphraseAuditResult> {
  const resp = await fetch('/api/security/passphrase-audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passphrase }),
  });
  return parseJsonOrThrow<PassphraseAuditResult>(resp);
}

export async function signCivicDossier(
  input: DossierSealInput
): Promise<DossierSealResponse> {
  const resp = await fetch('/api/security/sign-dossier', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<DossierSealResponse>(resp);
}

export async function verifyCivicDossier(
  input: DossierSealInput & { signature: string }
): Promise<DossierVerifyResponse> {
  const resp = await fetch('/api/security/verify-dossier', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<DossierVerifyResponse>(resp);
}
