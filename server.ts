import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildCivicSystemInstruction,
  CivicContextSnapshot,
  filterValidCertIds,
  normalizeGeminiContents,
  parseImageDataUrl,
  safeParseModelJson,
} from './src/utils/aiHelpers.ts';
import { CERT_LIST, WELFARE_SCHEMES } from './src/data/goveaseData.ts';
import { CertId } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
  app.use(express.json({ limit: '12mb' }));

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

  // Dev vs Production frontend serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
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
