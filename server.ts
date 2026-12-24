import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildCivicSystemInstruction,
  type CivicContextSnapshot,
  filterValidCertIds,
  normalizeGeminiContents,
  parseImageDataUrl,
  safeParseModelJson,
} from './src/utils/aiHelpers.ts';
import { CERT_LIST, WELFARE_SCHEMES } from './src/data/goveaseData.ts';
import type { CertId } from './src/types.ts';
import { TtlResponseCache } from './src/utils/adaptiveLearning.ts';
import {
  analyzePiiAndThreatsFallback,
  canonicalizeDossierPayload,
  evaluateNativeCivicAuditFallback,
  evaluatePassphraseFallback,
  inspectUntrustedJsonPayload,
  SlidingWindowRateLimiter,
} from './src/utils/securityCore.ts';
import { computeWasmFnv1aFingerprint } from './src/utils/wasmIntegrity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PYTHON_SECURITY_SCRIPT = path.resolve(
  __dirname,
  'security_engine',
  'civic_guard.py'
);
const CPP_SCORER_BINARY = path.resolve(
  __dirname,
  'native_engine',
  'civic_scorer'
);

// Cryptographic HMAC signing secret: reads process.env or generates ephemeral 256-bit key in memory
const DOSSIER_HMAC_KEY: Buffer = process.env.SECURITY_SIGNING_SECRET?.trim()
  ? Buffer.from(process.env.SECURITY_SIGNING_SECRET.trim(), 'utf8')
  : crypto.randomBytes(32);

function runPythonSecurityWorker<T>(
  payload: Record<string, unknown>,
  timeoutMs = 3500
): Promise<T | null> {
  if (!fs.existsSync(PYTHON_SECURITY_SCRIPT)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: T | null) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(result);
      }
    };

    let child;
    try {
      // Strictly fixed path + shell:false eliminates any shell/command injection surface
      child = spawn('python3', [PYTHON_SECURITY_SCRIPT], {
        shell: false,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch {
      finish(null);
      return;
    }

    let stdout = '';
    const MAX_OUT_BYTES = 256 * 1024;
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore cleanup errors
      }
      finish(null);
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length + chunk.length <= MAX_OUT_BYTES) {
        stdout += chunk.toString('utf8');
      }
    });

    child.on('error', () => finish(null));
    child.on('close', (code) => {
      if (code !== 0 || !stdout.trim()) {
        finish(null);
        return;
      }
      try {
        const parsed = JSON.parse(stdout) as T;
        finish(parsed);
      } catch {
        finish(null);
      }
    });

    try {
      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    } catch {
      finish(null);
    }
  });
}

function runCppCivicWorker<T>(
  payload: Record<string, unknown>,
  timeoutMs = 1500
): Promise<T | null> {
  if (!fs.existsSync(CPP_SCORER_BINARY)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: T | null) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(result);
      }
    };

    let child;
    try {
      // Strictly fixed binary path + shell:false eliminates any command injection surface
      child = spawn(CPP_SCORER_BINARY, [], {
        shell: false,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch {
      finish(null);
      return;
    }

    let stdout = '';
    const MAX_OUT_BYTES = 64 * 1024;
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore cleanup errors
      }
      finish(null);
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length + chunk.length <= MAX_OUT_BYTES) {
        stdout += chunk.toString('utf8');
      }
    });

    child.on('error', () => finish(null));
    child.on('close', (code) => {
      if (code !== 0 || !stdout.trim()) {
        finish(null);
        return;
      }
      try {
        finish(JSON.parse(stdout) as T);
      } catch {
        finish(null);
      }
    });

    try {
      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    } catch {
      finish(null);
    }
  });
}

// Load local .env files if present without overriding platform-injected secrets
for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.join(__dirname, envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(fullPath);
    } catch {
      // Ignore malformed optional local env file
    }
  }
}

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

const ALL_CERT_IDS: CertId[] = CERT_LIST.map((c) => c.id);
const CERT_CATALOG_BRIEF = CERT_LIST.map(
  (c) =>
    `${c.id}: ${c.shortName} (Fee ₹${c.statutoryFee}, SLA ${c.slaDays}, Room ${c.roomCode}, Act: ${c.statutoryAct})`
).join('\n');

const SCHEME_CATALOG_BRIEF = WELFARE_SCHEMES.map(
  (s) =>
    `${s.id}: ${s.name} (${s.benefitHeadline}, Max Income ₹${s.maxIncomeLakhs}L, Required Certs: ${s.requiredCertIds.join(', ')})`
).join('\n');

function resolveGeminiApiKey(): string {
  const candidate =
    process.env.GEMINI_API_KEY?.trim() || process.env.API_KEY?.trim() || '';
  if (!candidate || candidate === 'MY_GEMINI_API_KEY') {
    return '';
  }
  return candidate;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw Object.assign(
      new Error(
        'Gemini API key is not configured yet. Please select or add GEMINI_API_KEY in Settings > Secrets to enable live AI responses.'
      ),
      { statusCode: 503 }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractReadableErrorMessage(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { message?: string };
        message?: string;
      };
      if (parsed.error?.message) return parsed.error.message;
      if (parsed.message) return parsed.message;
    } catch {
      // Fall through to raw message
    }
  }
  return trimmed;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const statusRaw =
    typeof err === 'object' && err !== null && 'statusCode' in err
      ? Number((err as { statusCode?: number }).statusCode)
      : typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: number }).status)
        : 500;
  const status =
    Number.isFinite(statusRaw) && statusRaw >= 400 && statusRaw < 600
      ? statusRaw
      : 500;
  const rawMsg = extractReadableErrorMessage(
    err instanceof Error ? err.message : 'Unexpected AI service error.'
  );

  if (
    rawMsg.includes('API_KEY_INVALID') ||
    rawMsg.includes('PERMISSION_DENIED') ||
    status === 403
  ) {
    return {
      status: 403,
      message:
        'AI API key was rejected by Gemini. Please verify your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (rawMsg.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return {
      status: 429,
      message:
        'AI rate limit reached right now. Please wait a few seconds and try again, or check your quota in Settings > Secrets.',
    };
  }
  if (rawMsg.includes('NOT_FOUND') || status === 404) {
    return {
      status: 502,
      message: `The configured AI model (${MODEL_NAME}) was not found by the upstream service.`,
    };
  }
  return { status, message: rawMsg };
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status)
          : typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
      if (
        status === 400 ||
        status === 401 ||
        status === 403 ||
        status === 404 ||
        status === 503
      ) {
        throw err;
      }
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 450 * (i + 1)));
      }
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Defense-in-depth HTTP security headers (iframe-compatible for AI Studio preview)
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = crypto.randomUUID();
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader(
      'Permissions-Policy',
      'camera=*, microphone=*, geolocation=*, payment=(), usb=()'
    );
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains'
      );
    }
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      if (req.path.startsWith('/api/security/') || req.path.startsWith('/api/ai/')) {
        res.setHeader('Cache-Control', 'no-store');
      }
    }
    next();
  });

  app.use(express.json({ limit: '16mb' }));

  // JSON payload firewall: blocks prototype pollution, null bytes, and excessive nesting
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (req.body && typeof req.body === 'object') {
      const check = inspectUntrustedJsonPayload(req.body);
      if (!check.safe) {
        res.status(400).json({ error: check.reason || 'Unsafe request payload blocked.' });
        return;
      }
    }
    next();
  });

  // Sliding-window per-IP rate limiters across API tiers
  const aiRateLimiter = new SlidingWindowRateLimiter(30, 60_000);
  const publicRateLimiter = new SlidingWindowRateLimiter(90, 60_000);
  const securityRateLimiter = new SlidingWindowRateLimiter(60, 60_000);

  const attachRateLimit = (limiter: SlidingWindowRateLimiter) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const clientKey = String(req.ip || req.socket.remoteAddress || 'unknown');
      const decision = limiter.consume(clientKey);
      res.setHeader('X-RateLimit-Limit', String(decision.limit));
      res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
      if (!decision.allowed) {
        res.setHeader('Retry-After', String(decision.retryAfterSec));
        res.status(429).json({
          error: `Rate limit reached. Please wait ${decision.retryAfterSec}s before retrying.`,
        });
        return;
      }
      next();
    };
  };

  app.use('/api/ai', attachRateLimit(aiRateLimiter));
  app.use('/api/public', attachRateLimit(publicRateLimiter));
  app.use('/api/security', attachRateLimit(securityRateLimiter));

  // Health & AI availability endpoint (never exposes secrets)
  app.get('/api/ai/status', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      configured: Boolean(resolveGeminiApiKey()),
      model: MODEL_NAME,
      capabilities: [
        'streaming-chat',
        'vision-ocr-audit',
        'life-event-router',
        'affidavit-drafter',
      ],
    });
  });

  // 1. Streaming Digital Civic Copilot (SSE)
  app.post('/api/ai/civic-chat', async (req: Request, res: Response) => {
    try {
      const { messages, context } = req.body as {
        messages?: Array<{ role: 'user' | 'model'; text: string }>;
        context?: CivicContextSnapshot;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res
          .status(400)
          .json({ error: 'Please provide a message for GovEase Digital AI.' });
        return;
      }

      const contents = normalizeGeminiContents(messages, 12);
      if (contents.length === 0) {
        res
          .status(400)
          .json({ error: 'Please type a question before sending to GovEase AI.' });
        return;
      }

      const safeContext: CivicContextSnapshot = context ?? {
        activeCertId: 'ews',
        activeCertName: 'EWS Certificate',
        statutoryFee: 30,
        roomLabel: 'Room 04 (SDM Court)',
        slaDays: '7 Working Days',
        readinessPercent: 60,
        missingDocTitles: [],
        language: 'en',
        applicationsCount: 3,
        vaultDocsCount: 4,
      };

      const ai = getGeminiClient();

      // Establish upstream Gemini stream BEFORE sending 200 SSE headers so startup errors
      // return proper HTTP error codes and cleanly support retries.
      const stream = await withRetry(() =>
        ai.models.generateContentStream({
          model: MODEL_NAME,
          contents,
          config: {
            systemInstruction: buildCivicSystemInstruction(safeContext),
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      let clientDisconnected = false;
      req.on('close', () => {
        clientDisconnected = true;
      });

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      let emittedChars = 0;
      for await (const chunk of stream) {
        if (clientDisconnected || res.writableEnded) break;
        const delta = chunk.text;
        if (delta) {
          emittedChars += delta.length;
          res.write(`data: ${JSON.stringify({ type: 'chunk', text: delta })}\n\n`);
        }
      }

      if (!clientDisconnected && !res.writableEnded) {
        if (emittedChars === 0) {
          res.write(
            `data: ${JSON.stringify({
              type: 'error',
              error: 'AI returned an empty reply. Please rephrase and try again.',
            })}\n\n`
          );
        } else {
          res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
        }
        res.end();
      }
    } catch (err) {
      const { status, message } = formatApiError(err);
      if (res.headersSent) {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify({ type: 'error', error: message })}\n\n`);
          res.end();
        }
      } else {
        res.status(status).json({ error: message });
      }
    }
  });

  // 2. Multimodal Vision Document OCR & Pre-Flight Rejection Auditor
  app.post('/api/ai/scan-document', async (req: Request, res: Response) => {
    try {
      const { imageDataUrl, fileName, certId, language } = req.body as {
        imageDataUrl?: string;
        fileName?: string;
        certId?: CertId;
        language?: string;
      };

      if (!imageDataUrl || typeof imageDataUrl !== 'string') {
        res.status(400).json({ error: 'Please upload a valid document photo or PDF.' });
        return;
      }

      const parsed = parseImageDataUrl(imageDataUrl);
      if (!parsed) {
        res
          .status(400)
          .json({ error: 'Unsupported file format. Please upload JPG, PNG, WebP, or PDF.' });
        return;
      }

      const cert = CERT_LIST.find((c) => c.id === certId) ?? CERT_LIST[0];
      const ai = getGeminiClient();

      const promptText = [
        `Inspect this uploaded citizen document (${fileName || 'uploaded_document'}) for an Indian government ${cert.shortName} application.`,
        `Statutory basis: ${cert.statutoryAct}. Official fee: ₹${cert.statutoryFee}.`,
        `Common counter rejection pitfalls to check against: ${cert.rejectionPitfalls.join(' | ')}.`,
        `Return a strict JSON pre-flight OCR & clarity audit in ${language === 'hi' ? 'Hindi + English' : 'clear English'}.`,
        'If the image is NOT a real government document (e.g. blank, blurry, random scene, or unrelated photo), score clarity/approval honestly, mark passStatus as NEEDS_FIX or REJECT_RISK, and explain clearly what the citizen should capture instead. Never fabricate fake Aadhaar numbers or names not present in the image.',
      ].join('\n');

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: parsed.mimeType,
                    data: parsed.base64Data,
                  },
                },
                { text: promptText },
              ],
            },
          ],
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              required: [
                'detectedDocumentType',
                'clarityScore',
                'approvalProbability',
                'passStatus',
                'extractedFields',
                'checksPassed',
                'rejectionRisks',
                'officerReadySummary',
              ],
              properties: {
                detectedDocumentType: { type: Type.STRING },
                clarityScore: { type: Type.INTEGER },
                approvalProbability: { type: Type.INTEGER },
                passStatus: {
                  type: Type.STRING,
                  description: 'One of PASS, NEEDS_FIX, or REJECT_RISK',
                },
                extractedFields: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    required: ['label', 'value'],
                    properties: {
                      label: { type: Type.STRING },
                      value: { type: Type.STRING },
                    },
                  },
                },
                checksPassed: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                rejectionRisks: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                officerReadySummary: { type: Type.STRING },
              },
            },
          },
        })
      );

      const audit = safeParseModelJson<Record<string, unknown>>(response.text);
      res.json({
        audit: {
          detectedDocumentType: String(audit.detectedDocumentType ?? 'Uploaded Document'),
          clarityScore: Math.max(0, Math.min(100, Number(audit.clarityScore) || 0)),
          approvalProbability: Math.max(
            0,
            Math.min(100, Number(audit.approvalProbability) || 0)
          ),
          passStatus:
            audit.passStatus === 'PASS' || audit.passStatus === 'REJECT_RISK'
              ? audit.passStatus
              : 'NEEDS_FIX',
          extractedFields: Array.isArray(audit.extractedFields)
            ? audit.extractedFields.slice(0, 8)
            : [],
          checksPassed: Array.isArray(audit.checksPassed)
            ? audit.checksPassed.slice(0, 6).map(String)
            : [],
          rejectionRisks: Array.isArray(audit.rejectionRisks)
            ? audit.rejectionRisks.slice(0, 6).map(String)
            : [],
          officerReadySummary: String(
            audit.officerReadySummary ?? 'Pre-flight scan completed.'
          ),
          dossierRef: `${cert.dossierPrefix}-${Math.floor(1000 + Math.random() * 8999)}`,
        },
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. AI Life-Event Case Planner & Smart Certificate Router
  app.post('/api/ai/smart-route', async (req: Request, res: Response) => {
    try {
      const { situation, language } = req.body as {
        situation?: string;
        language?: string;
      };

      const cleanSituation = String(situation ?? '').trim();
      if (cleanSituation.length < 6) {
        res.status(400).json({
          error: 'Please describe your household or certificate need in a short sentence.',
        });
        return;
      }

      const ai = getGeminiClient();
      const prompt = [
        'Analyze this Indian citizen life-event request and return an optimal one-trip GovEase execution plan.',
        `Citizen request: "${cleanSituation.slice(0, 1200)}"`,
        `Preferred language for text fields: ${language === 'hi' ? 'Hindi with English terms' : 'English'}.`,
        'Available GovEase Certificate IDs (ONLY return IDs from this exact list):',
        CERT_CATALOG_BRIEF,
        'Available GovEase Welfare Scheme IDs (ONLY return IDs from this exact list):',
        SCHEME_CATALOG_BRIEF,
      ].join('\n\n');

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              required: [
                'caseHeadline',
                'summaryAdvice',
                'recommendedCertIds',
                'recommendedSchemeIds',
                'stepByStepPlan',
                'estimatedTotalStatutoryFeeInr',
                'antiBriberyTip',
              ],
              properties: {
                caseHeadline: { type: Type.STRING },
                summaryAdvice: { type: Type.STRING },
                recommendedCertIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                recommendedSchemeIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                stepByStepPlan: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                estimatedTotalStatutoryFeeInr: { type: Type.INTEGER },
                antiBriberyTip: { type: Type.STRING },
              },
            },
          },
        })
      );

      const parsed = safeParseModelJson<Record<string, unknown>>(response.text);
      const validCertIds = filterValidCertIds(parsed.recommendedCertIds, ALL_CERT_IDS);
      const allowedSchemeSet = new Set(WELFARE_SCHEMES.map((s) => s.id));
      const validSchemeIds = Array.isArray(parsed.recommendedSchemeIds)
        ? parsed.recommendedSchemeIds.filter(
            (id: unknown): id is string =>
              typeof id === 'string' && allowedSchemeSet.has(id)
          )
        : [];

      const computedFee = validCertIds.reduce((sum, cid) => {
        const match = CERT_LIST.find((c) => c.id === cid);
        return sum + (match?.statutoryFee ?? 30);
      }, 0);

      res.json({
        plan: {
          caseHeadline: String(parsed.caseHeadline ?? 'Personalized Civic Action Plan'),
          summaryAdvice: String(parsed.summaryAdvice ?? ''),
          recommendedCertIds: validCertIds.length > 0 ? validCertIds : ['income'],
          recommendedSchemeIds: validSchemeIds,
          stepByStepPlan: Array.isArray(parsed.stepByStepPlan)
            ? parsed.stepByStepPlan.slice(0, 6).map(String)
            : [],
          estimatedTotalStatutoryFeeInr:
            computedFee > 0
              ? computedFee
              : Number(parsed.estimatedTotalStatutoryFeeInr) || 30,
          antiBriberyTip: String(
            parsed.antiBriberyTip ??
              'Pay only the official ₹20–₹50 Lok Seva counter fee via UPI and insist on a stamped receipt.'
          ),
        },
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 4. AI Digital Self-Declaration, Affidavit & Appeal Drafter
  app.post('/api/ai/draft-affidavit', async (req: Request, res: Response) => {
    try {
      const {
        draftKind,
        applicantName,
        fatherOrGuardianName,
        address,
        certId,
        extraDetails,
        language,
      } = req.body as {
        draftKind?: 'self-declaration' | 'income-affidavit' | 'sla-appeal' | 'rti-status';
        applicantName?: string;
        fatherOrGuardianName?: string;
        address?: string;
        certId?: CertId;
        extraDetails?: string;
        language?: string;
      };

      const cert = CERT_LIST.find((c) => c.id === certId) ?? CERT_LIST[0];
      const ai = getGeminiClient();

      const prompt = [
        `Draft an official, print-ready Indian civic document of type "${draftKind || 'self-declaration'}" for ${cert.shortName} (${cert.statutoryAct}).`,
        `Applicant Name: ${String(applicantName || 'Citizen Applicant').slice(0, 120)}`,
        `Father / Guardian Name: ${String(fatherOrGuardianName || 'Not specified').slice(0, 120)}`,
        `Address / Tehsil: ${String(address || 'Bhopal Sadar, Madhya Pradesh').slice(0, 240)}`,
        `Specific facts to include: ${String(extraDetails || 'Standard statutory declaration for one-trip clearance').slice(0, 1200)}`,
        `Language: ${language === 'hi' ? 'Hindi (Devanagari)' : 'Formal Indian Administrative English'}.`,
        'Keep the body cleanly formatted with verification clause, date/place line, and signature line. Note clearly where NO notarized ₹500 lawyer stamp is legally required (self-attestation under DoPT self-certification reform).',
      ].join('\n');

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              required: [
                'documentTitle',
                'statutoryAuthorityNote',
                'stampRequirementNote',
                'bodyText',
                'submissionChecklist',
              ],
              properties: {
                documentTitle: { type: Type.STRING },
                statutoryAuthorityNote: { type: Type.STRING },
                stampRequirementNote: { type: Type.STRING },
                bodyText: { type: Type.STRING },
                submissionChecklist: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
            },
          },
        })
      );

      const parsed = safeParseModelJson<Record<string, unknown>>(response.text);
      res.json({
        draft: {
          documentTitle: String(parsed.documentTitle ?? `${cert.shortName} Self-Declaration`),
          statutoryAuthorityNote: String(parsed.statutoryAuthorityNote ?? cert.statutoryAct),
          stampRequirementNote: String(
            parsed.stampRequirementNote ??
              'Plain A4 paper self-attestation accepted (₹0 notary fee).'
          ),
          bodyText: String(parsed.bodyText ?? ''),
          submissionChecklist: Array.isArray(parsed.submissionChecklist)
            ? parsed.submissionChecklist.slice(0, 5).map(String)
            : [],
        },
      });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // =========================================================================
  // FREE PUBLIC INTERNET API PROXIES (STRICT INPUT VALIDATION + TTL CACHING)
  // =========================================================================
  const publicApiCache = new TtlResponseCache<Record<string, unknown>>(250);
  const PUBLIC_FETCH_HEADERS = {
    'User-Agent': 'GovEaseCivicPortal/1.0 (https://govease.gov.in; citizen-service-demo)',
    Accept: 'application/json',
  };

  function describeWmoWeatherCode(code: number): string {
    if (code === 0) return 'Clear Sky';
    if (code <= 3) return 'Partly Cloudy';
    if (code === 45 || code === 48) return 'Fog / Mist';
    if (code >= 51 && code <= 57) return 'Light Drizzle';
    if (code >= 61 && code <= 67) return 'Rain Showers';
    if (code >= 80 && code <= 82) return 'Rain Showers';
    if (code >= 95) return 'Thunderstorm';
    return 'Mild Conditions';
  }

  // Server cache efficiency telemetry
  app.get('/api/public/cache-stats', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      ...publicApiCache.getStats(),
    });
  });

  // Public API 1: India Post Live PIN Code & Jurisdiction API
  app.get('/api/public/pincode/:pin', async (req: Request, res: Response) => {
    try {
      const pin = String(req.params.pin ?? '').trim();
      if (!/^[1-9][0-9]{5}$/.test(pin)) {
        res.status(400).json({
          error: 'Please enter a valid 6-digit Indian PIN code (for example 751001 or 751024).',
        });
        return;
      }

      const cacheKey = `pin:${pin}`;
      const hit = publicApiCache.get(cacheKey);
      if (hit) {
        res.json({ ...hit, cached: true });
        return;
      }

      const upstream = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
        headers: PUBLIC_FETCH_HEADERS,
        signal: AbortSignal.timeout(6000),
      });
      if (!upstream.ok) {
        res.status(502).json({ error: 'India Post PIN directory is temporarily busy.' });
        return;
      }

      const raw = (await upstream.json()) as Array<{
        Status?: string;
        Message?: string;
        PostOffice?: Array<Record<string, string>> | null;
      }>;
      const first = Array.isArray(raw) ? raw[0] : undefined;
      const list = Array.isArray(first?.PostOffice) ? first.PostOffice : [];

      if (first?.Status !== 'Success' || list.length === 0) {
        res.status(404).json({
          error: `No India Post office found for PIN ${pin}. Check the digits and try again.`,
        });
        return;
      }

      const postOffices = list.slice(0, 12).map((po) => ({
        name: String(po.Name ?? ''),
        branchType: String(po.BranchType ?? ''),
        deliveryStatus: String(po.DeliveryStatus ?? ''),
        circle: String(po.Circle ?? ''),
        district: String(po.District ?? ''),
        division: String(po.Division ?? ''),
        block: String(po.Block ?? ''),
        state: String(po.State ?? ''),
      }));

      const payload = {
        pinCode: pin,
        count: list.length,
        district: postOffices[0].district,
        state: postOffices[0].state,
        postOffices,
        cached: false,
        source: 'India Post Live API (postalpincode.in)',
      };
      // PIN data is stable; cache for 6 hours
      publicApiCache.set(cacheKey, payload, 6 * 60 * 60 * 1000);
      res.json(payload);
    } catch {
      res.status(504).json({
        error: 'India Post lookup timed out. Please try again in a moment.',
      });
    }
  });

  // Public API 2: Razorpay Free Bank IFSC & DBT Readiness API
  app.get('/api/public/ifsc/:code', async (req: Request, res: Response) => {
    try {
      const code = String(req.params.code ?? '').trim().toUpperCase();
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code)) {
        res.status(400).json({
          error: 'Enter a valid 11-character Indian IFSC code (e.g. SBIN0000041 or HDFC0000122).',
        });
        return;
      }

      const cacheKey = `ifsc:${code}`;
      const hit = publicApiCache.get(cacheKey);
      if (hit) {
        res.json({ ...hit, cached: true });
        return;
      }

      const upstream = await fetch(`https://ifsc.razorpay.com/${code}`, {
        headers: PUBLIC_FETCH_HEADERS,
        signal: AbortSignal.timeout(6000),
      });
      if (upstream.status === 404) {
        res.status(404).json({
          error: `IFSC ${code} was not found in the RBI bank directory.`,
        });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ error: 'Bank IFSC directory is temporarily unavailable.' });
        return;
      }

      const data = (await upstream.json()) as Record<string, unknown>;
      const payload = {
        ifsc: String(data.IFSC ?? code),
        bank: String(data.BANK ?? 'Unknown Bank'),
        bankCode: String(data.BANKCODE ?? code.slice(0, 4)),
        branch: String(data.BRANCH ?? ''),
        address: String(data.ADDRESS ?? ''),
        city: String(data.CITY ?? ''),
        district: String(data.DISTRICT ?? ''),
        state: String(data.STATE ?? ''),
        micr: String(data.MICR ?? 'Not listed'),
        upi: Boolean(data.UPI),
        neft: Boolean(data.NEFT),
        rtgs: Boolean(data.RTGS),
        imps: Boolean(data.IMPS),
        cached: false,
        source: 'RBI / Razorpay Open IFSC API',
      };

      publicApiCache.set(cacheKey, payload, 12 * 60 * 60 * 1000);
      res.json(payload);
    } catch {
      res.status(504).json({
        error: 'Bank IFSC lookup timed out. Please retry.',
      });
    }
  });

  // Public API 3: Open-Meteo Real-Time Weather & Air Quality API (Zero-Key)
  app.get('/api/public/weather', async (req: Request, res: Response) => {
    try {
      const rawLat = Number(req.query.lat ?? 20.2961);
      const rawLng = Number(req.query.lng ?? 85.8245);
      const cityLabel = String(req.query.city ?? 'Bhubaneswar, Odisha')
        .replace(/[^\w\s,.-]/g, '')
        .trim()
        .slice(0, 60) || 'Bhubaneswar, Odisha';

      if (
        !Number.isFinite(rawLat) ||
        !Number.isFinite(rawLng) ||
        rawLat < 6 ||
        rawLat > 38 ||
        rawLng < 68 ||
        rawLng > 98
      ) {
        res.status(400).json({ error: 'Coordinates must be within India.' });
        return;
      }

      const lat = Number(rawLat.toFixed(4));
      const lng = Number(rawLng.toFixed(4));
      const cacheKey = `weather:${lat}:${lng}`;
      const hit = publicApiCache.get(cacheKey);
      if (hit) {
        res.json({ ...hit, cityLabel, cached: true });
        return;
      }

      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&hourly=precipitation_probability&forecast_days=1&timezone=Asia%2FKolkata`;
      const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=pm2_5,pm10,us_aqi&timezone=Asia%2FKolkata`;

      const [weatherResp, aqiResp] = await Promise.all([
        fetch(weatherUrl, { headers: PUBLIC_FETCH_HEADERS, signal: AbortSignal.timeout(6000) }),
        fetch(aqiUrl, { headers: PUBLIC_FETCH_HEADERS, signal: AbortSignal.timeout(6000) }),
      ]);

      if (!weatherResp.ok) {
        res.status(502).json({ error: 'Live weather feed temporarily unavailable.' });
        return;
      }

      const wJson = (await weatherResp.json()) as {
        current?: {
          temperature_2m?: number;
          apparent_temperature?: number;
          relative_humidity_2m?: number;
          weather_code?: number;
          wind_speed_10m?: number;
        };
        hourly?: { precipitation_probability?: number[] };
      };
      const aJson = aqiResp.ok
        ? ((await aqiResp.json()) as {
            current?: { pm2_5?: number; pm10?: number; us_aqi?: number };
          })
        : {};

      const rainArr = Array.isArray(wJson.hourly?.precipitation_probability)
        ? wJson.hourly.precipitation_probability.slice(0, 12)
        : [0];
      const maxRainProb = Math.max(0, ...rainArr.map((n) => Number(n) || 0));
      const weatherCode = Number(wJson.current?.weather_code ?? 0);

      const payload = {
        cityLabel,
        lat,
        lng,
        temperatureC: Number((wJson.current?.temperature_2m ?? 28).toFixed(1)),
        feelsLikeC: Number((wJson.current?.apparent_temperature ?? 29).toFixed(1)),
        humidityPercent: Math.round(Number(wJson.current?.relative_humidity_2m ?? 60)),
        windKmh: Number((wJson.current?.wind_speed_10m ?? 8).toFixed(1)),
        weatherCode,
        weatherLabel: describeWmoWeatherCode(weatherCode),
        rainProbabilityPercent: Math.round(maxRainProb),
        usAqi: Math.round(Number(aJson.current?.us_aqi ?? 55)),
        pm25: Number((aJson.current?.pm2_5 ?? 18).toFixed(1)),
        pm10: Number((aJson.current?.pm10 ?? 32).toFixed(1)),
        fetchedAt: new Date().toISOString(),
        cached: false,
        source: 'Open-Meteo Weather & Air Quality API',
      };

      // Cache live weather/AQI for 15 minutes
      publicApiCache.set(cacheKey, payload, 15 * 60 * 1000);
      res.json(payload);
    } catch {
      res.status(504).json({ error: 'Weather & AQI lookup timed out. Please retry.' });
    }
  });

  // Public API 4: Wikimedia / Wikipedia Live Civic & Legal Knowledge API
  app.get('/api/public/civic-wiki', async (req: Request, res: Response) => {
    try {
      const rawQ = String(req.query.q ?? '').trim();
      const query = rawQ.replace(/[\r\n\t<>]/g, '').slice(0, 80);
      if (query.length < 2) {
        res.status(400).json({ error: 'Enter a civic act, scheme, or office name to look up.' });
        return;
      }

      const cacheKey = `wiki:${query.toLowerCase()}`;
      const hit = publicApiCache.get(cacheKey);
      if (hit) {
        res.json({ ...hit, cached: true });
        return;
      }

      const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=5&namespace=0&format=json`;
      const searchResp = await fetch(searchUrl, {
        headers: PUBLIC_FETCH_HEADERS,
        signal: AbortSignal.timeout(6000),
      });
      if (!searchResp.ok) {
        res.status(502).json({ error: 'Wikipedia knowledge API temporarily unavailable.' });
        return;
      }

      const searchData = (await searchResp.json()) as [string, string[], string[], string[]];
      const titles = Array.isArray(searchData[1]) ? searchData[1] : [];
      if (titles.length === 0) {
        res.status(404).json({
          error: `No civic knowledge article matched "${query}". Try "DigiLocker", "Bhubaneswar Municipal Corporation", or "Ayushman Bharat".`,
        });
        return;
      }

      const primaryTitle = titles[0];
      const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(primaryTitle.replace(/\s+/g, '_'))}`;
      const summaryResp = await fetch(summaryUrl, {
        headers: PUBLIC_FETCH_HEADERS,
        signal: AbortSignal.timeout(6000),
      });
      if (!summaryResp.ok) {
        res.status(502).json({ error: 'Could not load civic article summary.' });
        return;
      }

      const summary = (await summaryResp.json()) as {
        title?: string;
        description?: string;
        extract?: string;
        content_urls?: { desktop?: { page?: string } };
        thumbnail?: { source?: string };
      };

      const rawPageUrl = summary.content_urls?.desktop?.page ?? '';
      const safePageUrl = rawPageUrl.startsWith('https://')
        ? rawPageUrl
        : `https://en.wikipedia.org/wiki/${encodeURIComponent(primaryTitle.replace(/\s+/g, '_'))}`;

      const rawThumb = summary.thumbnail?.source ?? '';
      const safeThumb = rawThumb.startsWith('https://') ? rawThumb : undefined;

      const payload = {
        query,
        title: String(summary.title ?? primaryTitle),
        description: String(summary.description ?? 'Public Reference Entry'),
        extract: String(summary.extract ?? 'No summary available.'),
        url: safePageUrl,
        thumbnailUrl: safeThumb,
        relatedTitles: titles.slice(1, 5),
        cached: false,
        source: 'Wikimedia REST Knowledge API',
      };

      publicApiCache.set(cacheKey, payload, 6 * 60 * 60 * 1000);
      res.json(payload);
    } catch {
      res.status(504).json({ error: 'Civic knowledge lookup timed out. Please retry.' });
    }
  });

  // Public API 5: Frankfurter Free Open Exchange Rates API (ECB/RBI INR Reference)
  app.get('/api/public/fx-inr', async (req: Request, res: Response) => {
    try {
      const rawAmt = Number(req.query.amount ?? 800000);
      const amountInr =
        Number.isFinite(rawAmt) && rawAmt >= 1 && rawAmt <= 100_000_000
          ? Math.round(rawAmt)
          : 800000;

      const cacheKey = 'fx:INR';
      let baseFx = publicApiCache.get(cacheKey) as
        | { date: string; rates: Record<string, number> }
        | undefined;
      let cached = true;

      if (!baseFx) {
        cached = false;
        const upstream = await fetch(
          'https://api.frankfurter.dev/v1/latest?base=INR&symbols=USD,EUR,GBP,AUD,CAD',
          {
            headers: PUBLIC_FETCH_HEADERS,
            signal: AbortSignal.timeout(6000),
          }
        );
        if (!upstream.ok) {
          res.status(502).json({ error: 'Open currency exchange API temporarily unavailable.' });
          return;
        }
        const json = (await upstream.json()) as {
          date?: string;
          rates?: Record<string, number>;
        };
        baseFx = {
          date: String(json.date ?? new Date().toISOString().slice(0, 10)),
          rates: json.rates ?? {},
        };
        publicApiCache.set(cacheKey, baseFx, 2 * 60 * 60 * 1000);
      }

      const converted = Object.entries(baseFx.rates).map(([currency, rate]) => ({
        currency,
        rate: Number(rate),
        amount: Number((amountInr * Number(rate)).toFixed(2)),
      }));

      res.json({
        base: 'INR',
        amountInr,
        date: baseFx.date,
        rates: baseFx.rates,
        converted,
        cached,
        source: 'Frankfurter Open FX API (ECB Reference)',
      });
    } catch {
      res.status(504).json({ error: 'Currency exchange lookup timed out.' });
    }
  });

  // Public API 6: OpenStreetMap Nominatim Civic Address & Locality Lookup
  app.get('/api/public/osm-address', async (req: Request, res: Response) => {
    try {
      const rawQ = String(req.query.q ?? '').trim();
      const query = rawQ.replace(/[\r\n\t<>]/g, '').slice(0, 120);
      if (query.length < 3) {
        res.status(400).json({ error: 'Enter a Bhubaneswar locality, ward, or landmark (3+ characters).' });
        return;
      }

      const scopedQuery = /india|odisha|bhubaneswar/i.test(query)
        ? query
        : `${query}, Bhubaneswar, Odisha, India`;
      const cacheKey = `osm:${scopedQuery.toLowerCase()}`;
      const hit = publicApiCache.get(cacheKey);
      if (hit) {
        res.json({ ...hit, cached: true });
        return;
      }

      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(scopedQuery)}&format=json&limit=5&countrycodes=in`;
      const upstream = await fetch(url, {
        headers: PUBLIC_FETCH_HEADERS,
        signal: AbortSignal.timeout(6000),
      });
      if (!upstream.ok) {
        res.status(502).json({ error: 'OpenStreetMap address search temporarily unavailable.' });
        return;
      }

      const raw = (await upstream.json()) as Array<{
        display_name?: string;
        type?: string;
        class?: string;
        lat?: string;
        lon?: string;
        importance?: number;
      }>;

      const places = (Array.isArray(raw) ? raw : []).slice(0, 5).map((item) => ({
        displayName: String(item.display_name ?? ''),
        type: String(item.type ?? 'place'),
        category: String(item.class ?? 'civic'),
        lat: Number(item.lat ?? 20.2961),
        lng: Number(item.lon ?? 85.8245),
        importance: Number(item.importance ?? 0),
      }));

      const payload = {
        query,
        places,
        cached: false,
        source: 'OpenStreetMap Nominatim Geocoding API',
      };

      publicApiCache.set(cacheKey, payload, 60 * 60 * 1000);
      res.json(payload);
    } catch {
      res.status(504).json({ error: 'OpenStreetMap address lookup timed out.' });
    }
  });

  // =========================================================================
  // POLYGLOT CYBERSECURITY & DATA PROTECTION APIs (NODE + PYTHON 3.11 + C++17 + WASM)
  // =========================================================================
  app.get('/api/security/posture', async (_req: Request, res: Response) => {
    const [pyHealth, cppHealth] = await Promise.all([
      runPythonSecurityWorker<{
        ok?: boolean;
        engine?: string;
        capabilities?: string[];
      }>({ action: 'health' }, 2500),
      runCppCivicWorker<{
        ok?: boolean;
        engine?: string;
        latencyMicros?: number;
        capabilities?: string[];
      }>({ action: 'health' }, 1500),
    ]);
    const wasmProbe = computeWasmFnv1aFingerprint('govease-security-probe');

    res.json({
      ok: true,
      runtimes: {
        nativeEngine: {
          language: 'C++17 (Native Binary)',
          version: cppHealth?.ok
            ? cppHealth.engine || 'C++17 Native Binary'
            : 'TypeScript BigInt Parity Fallback',
          role: 'Sub-millisecond Civic Readiness Scoring, Queue Wait Simulation & 64-bit Dual Integrity Hashing',
          active: Boolean(cppHealth?.ok),
          latencyMicros: cppHealth?.latencyMicros ?? null,
        },
        privacyEngine: {
          language: 'Python 3',
          version: pyHealth?.ok ? pyHealth.engine || 'Python 3' : 'TypeScript Parity Fallback',
          role: 'Verhoeff Aadhaar Checksum, Indian PII Redactor, Threat Scanner & NIST Entropy Auditor',
          active: Boolean(pyHealth?.ok),
          capabilities: pyHealth?.capabilities ?? [
            'verhoeff-aadhaar',
            'pii-redaction',
            'threat-scan',
            'nist-entropy',
          ],
        },
        integrityKernel: {
          language: 'WebAssembly (WASM-32)',
          version: wasmProbe.runtime,
          role: 'Compiled Binary FNV-1a Linear-Memory Integrity Fingerprinting',
          active: wasmProbe.runtime === 'WebAssembly (WASM-32)',
        },
        gateway: {
          language: 'TypeScript / Node.js',
          version: process.version,
          role: 'Hardened Express 5 Gateway, Rate Limiter, Payload Firewall & HMAC-SHA256 Signer',
          active: true,
        },
        browserVault: {
          language: 'Web Crypto API (Browser)',
          version: 'AES-256-GCM + PBKDF2-SHA256 (150k rounds)',
          role: 'Zero-Knowledge Client-Side Encrypted Citizen Vault & Portable Backups',
          active: true,
        },
      },
      protections: [
        'Strict HTTP security headers (nosniff, Referrer-Policy, Permissions-Policy, Request-ID)',
        'Per-IP sliding-window API rate limiting across AI, Public API, and Security routes',
        'Automatic prototype-pollution & null-byte JSON firewall on all API writes',
        'Compiled C++17 native civic readiness scoring & dual 64-bit FNV-1a/DJB2 integrity hashing',
        'Constant-time HMAC-SHA256 verification for tamper-evident civic dossier receipts',
        'Python 3.11 Verhoeff Aadhaar checksum & Indian PII scrubbing with zero shell execution',
      ],
    });
  });

  // Security API 0: Native C++17 Civic Readiness, Queue & Dual 64-Bit Hash Audit
  app.post('/api/security/native-audit', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        certName?: string;
        officeName?: string;
        officerStatus?: string;
        docsReady?: number;
        docsTotal?: number;
        statutoryFee?: number;
        typicalToutFee?: number;
        queueCount?: number;
      };

      const sanitized = {
        certName: String(body.certName ?? 'EWS Certificate').trim().slice(0, 120),
        officeName: String(body.officeName ?? 'Bhubaneswar Tehsil Office').trim().slice(0, 140),
        officerStatus: String(body.officerStatus ?? 'PRESENT').trim().slice(0, 40),
        docsReady: Number(body.docsReady ?? 3),
        docsTotal: Number(body.docsTotal ?? 5),
        statutoryFee: Number(body.statutoryFee ?? 30),
        typicalToutFee: Number(body.typicalToutFee ?? 480),
        queueCount: Number(body.queueCount ?? 6),
      };

      const cppResult = await runCppCivicWorker<Record<string, unknown>>({
        action: 'civic_audit',
        ...sanitized,
      });

      const result =
        cppResult && cppResult.ok === true
          ? cppResult
          : evaluateNativeCivicAuditFallback(sanitized);

      res.json(result);
    } catch {
      res.status(500).json({ error: 'Unable to execute C++17 civic audit.' });
    }
  });

  // Security API 1: Python 3.11 + WASM Indian PII Redaction & Threat Scanner
  app.post('/api/security/scan-pii', async (req: Request, res: Response) => {
    try {
      const text = String((req.body as { text?: string })?.text ?? '').trim();
      if (text.length < 2) {
        res.status(400).json({ error: 'Enter civic text or document notes to scan for PII and threats.' });
        return;
      }
      if (text.length > 12_000) {
        res.status(400).json({ error: 'Input exceeds the 12,000-character security scan limit.' });
        return;
      }

      const pyResult = await runPythonSecurityWorker<Record<string, unknown>>({
        action: 'analyze_pii',
        text,
      });

      const base =
        pyResult && !('error' in pyResult)
          ? pyResult
          : {
              ...analyzePiiAndThreatsFallback(text),
              inputSha256: crypto.createHash('sha256').update(text, 'utf8').digest('hex'),
              redactedSha256: crypto
                .createHash('sha256')
                .update(analyzePiiAndThreatsFallback(text).redactedText, 'utf8')
                .digest('hex'),
            };

      const redactedText = String(base.redactedText ?? text);
      const wasmFingerprint = computeWasmFnv1aFingerprint(redactedText);

      res.json({
        ...base,
        wasmFingerprint,
      });
    } catch {
      res.status(500).json({ error: 'Unable to complete PII & threat security scan.' });
    }
  });

  // Security API 2: Python 3.11 NIST Passphrase Entropy Auditor (passphrase never stored/logged)
  app.post('/api/security/passphrase-audit', async (req: Request, res: Response) => {
    try {
      const passphrase = String((req.body as { passphrase?: string })?.passphrase ?? '');
      if (passphrase.length > 256) {
        res.status(400).json({ error: 'Passphrase must be 256 characters or fewer.' });
        return;
      }

      const pyResult = await runPythonSecurityWorker<Record<string, unknown>>({
        action: 'password_strength',
        passphrase,
      });

      const result =
        pyResult && !('error' in pyResult)
          ? pyResult
          : evaluatePassphraseFallback(passphrase);

      res.json(result);
    } catch {
      res.status(500).json({ error: 'Passphrase strength audit failed.' });
    }
  });

  // Security API 3: Tamper-Evident HMAC-SHA256 Civic Dossier Seal Generator
  app.post('/api/security/sign-dossier', (req: Request, res: Response) => {
    try {
      const body = req.body as {
        dossierId?: string;
        certName?: string;
        applicantName?: string;
        officeName?: string;
        statutoryFeeInr?: number;
        issuedAt?: string;
      };

      const dossierId = String(body.dossierId ?? '').trim();
      const certName = String(body.certName ?? '').trim();
      const applicantName = String(body.applicantName ?? '').trim();
      const officeName = String(body.officeName ?? '').trim();
      if (!dossierId || !certName || !applicantName || !officeName) {
        res.status(400).json({
          error: 'Dossier ID, certificate name, applicant name, and issuing office are required.',
        });
        return;
      }

      const issuedAt = String(body.issuedAt ?? new Date().toISOString()).trim();
      const canonical = canonicalizeDossierPayload({
        dossierId,
        certName,
        applicantName,
        officeName,
        statutoryFeeInr: Number(body.statutoryFeeInr ?? 30),
        issuedAt,
      });

      const signature = crypto
        .createHmac('sha256', DOSSIER_HMAC_KEY)
        .update(canonical, 'utf8')
        .digest('hex');
      const sha256 = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
      const wasmFingerprint = computeWasmFnv1aFingerprint(canonical);

      res.json({
        algorithm: 'HMAC-SHA256',
        canonicalPayload: canonical,
        signature,
        sha256,
        wasmFingerprint,
        issuedAt,
      });
    } catch {
      res.status(500).json({ error: 'Unable to sign civic dossier payload.' });
    }
  });

  // Security API 4: Constant-Time HMAC-SHA256 Civic Dossier Verifier
  app.post('/api/security/verify-dossier', (req: Request, res: Response) => {
    try {
      const body = req.body as {
        dossierId?: string;
        certName?: string;
        applicantName?: string;
        officeName?: string;
        statutoryFeeInr?: number;
        issuedAt?: string;
        signature?: string;
      };

      const providedSig = String(body.signature ?? '').trim().toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(providedSig)) {
        res.json({
          verified: false,
          reason: 'Malformed or incomplete HMAC-SHA256 signature.',
        });
        return;
      }

      const canonical = canonicalizeDossierPayload({
        dossierId: String(body.dossierId ?? ''),
        certName: String(body.certName ?? ''),
        applicantName: String(body.applicantName ?? ''),
        officeName: String(body.officeName ?? ''),
        statutoryFeeInr: Number(body.statutoryFeeInr ?? 0),
        issuedAt: String(body.issuedAt ?? ''),
      });

      const expectedSig = crypto
        .createHmac('sha256', DOSSIER_HMAC_KEY)
        .update(canonical, 'utf8')
        .digest('hex');

      const providedBuf = Buffer.from(providedSig, 'hex');
      const expectedBuf = Buffer.from(expectedSig, 'hex');
      const verified =
        providedBuf.length === expectedBuf.length &&
        crypto.timingSafeEqual(providedBuf, expectedBuf);

      res.json({
        verified,
        algorithm: 'HMAC-SHA256 (Constant-Time Verified)',
        recomputedSha256: crypto.createHash('sha256').update(canonical, 'utf8').digest('hex'),
        wasmFingerprint: computeWasmFnv1aFingerprint(canonical),
        reason: verified
          ? 'Cryptographic seal matches — dossier fields are authentic and untampered.'
          : 'Tampering detected: one or more dossier fields or the signature were modified after sealing.',
      });
    } catch {
      res.status(500).json({ error: 'Unable to verify cryptographic dossier seal.' });
    }
  });

  // Dev vs Production frontend serving
  // Cloud Run sets K_SERVICE even in dev preview containers, so only serve static dist/
  // when not running in development mode AND a compiled dist/index.html actually exists.
  const distDir = path.resolve(__dirname, 'dist');
  const distIndexFile = path.join(distDir, 'index.html');
  const hasDistBuild = fs.existsSync(distIndexFile);
  const isDevEnv = process.env.NODE_ENV === 'development';
  const serveStaticProd = !isDevEnv && hasDistBuild;

  if (!serveStaticProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      if (fs.existsSync(distIndexFile)) {
        res.sendFile(distIndexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GovEase Full-Stack Digital AI Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GovEase server:', err);
  process.exit(1);
});
