import type { CertId, LanguageCode } from '../types';

export interface ParsedDataUrl {
  mimeType: string;
  base64Data: string;
}

export interface CivicContextSnapshot {
  activeCertId: CertId;
  activeCertName: string;
  statutoryFee: number;
  roomLabel: string;
  slaDays: string;
  readinessPercent: number;
  missingDocTitles: string[];
  language: LanguageCode;
  applicationsCount: number;
  vaultDocsCount: number;
  activeOfficeName?: string;
  learnedProfileBrief?: string;
}

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

export interface GeminiContentTurn {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  en: 'English',
  hi: 'Hindi (Devanagari script with helpful English statutory terms in brackets)',
  ta: 'Tamil (with English statutory terms in brackets)',
  mr: 'Marathi (Devanagari script with English statutory terms in brackets)',
  bn: 'Bengali (with English statutory terms in brackets)',
  kn: 'Kannada (with English statutory terms in brackets)',
  te: 'Telugu (with English statutory terms in brackets)',
};

/**
 * Safely parses a browser data URL (`data:image/jpeg;base64,...`) into MIME type and raw base64.
 */
export function parseImageDataUrl(dataUrl: string): ParsedDataUrl | null {
  const trimmed = dataUrl.trim();
  const match = /^data:(image\/(?:jpeg|jpg|png|webp|gif|bmp)|application\/pdf);base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    trimmed
  );
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const base64Data = match[2].replace(/\s+/g, '');
  if (!base64Data) return null;
  return { mimeType, base64Data };
}

/**
 * Normalizes chat history into valid Gemini `contents` turns:
 * - Removes empty/whitespace messages
 * - Drops leading `model` welcome greetings so the first turn is always `user`
 * - Merges consecutive same-role turns so roles strictly alternate `user` -> `model` -> `user`
 * - Trims to the latest `maxTurns` while preserving a leading `user` turn
 */
export function normalizeGeminiContents(
  messages: ReadonlyArray<ChatTurnInput>,
  maxTurns = 12
): GeminiContentTurn[] {
  const cleaned: ChatTurnInput[] = [];
  for (const item of messages) {
    const text = String(item?.text ?? '').trim().slice(0, 3000);
    if (!text) continue;
    const role: 'user' | 'model' = item.role === 'model' ? 'model' : 'user';
    if (cleaned.length === 0 && role === 'model') {
      // Gemini multi-turn contents must begin with a user turn
      continue;
    }
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.role === role) {
      prev.text = `${prev.text}\n\n${text}`.slice(0, 4000);
    } else {
      cleaned.push({ role, text });
    }
  }

  let sliced = cleaned.slice(-Math.max(1, maxTurns));
  while (sliced.length > 0 && sliced[0].role !== 'user') {
    sliced = sliced.slice(1);
  }

  return sliced.map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }],
  }));
}

/**
 * Safely parses JSON returned by a language model, stripping optional markdown code fences
 * or surrounding prose if present.
 */
export function safeParseModelJson<T extends Record<string, unknown>>(
  rawText: string | undefined
): T {
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) {
    throw new Error('AI returned an empty structured response.');
  }

  // Strip ```json ... ``` or ``` ... ``` wrappers
  const fenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(fenced) as T;
  } catch {
    // Fallback: locate the outermost JSON object braces
    const start = fenced.indexOf('{');
    const end = fenced.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(fenced.slice(start, end + 1)) as T;
    }
    throw new Error('AI returned malformed JSON output. Please retry.');
  }
}

/**
 * Builds a grounded system instruction for the GovEase Digital Civic Copilot.
 */
export function buildCivicSystemInstruction(ctx: CivicContextSnapshot): string {
  const langName = LANGUAGE_LABELS[ctx.language] ?? 'English';
  const missingSummary =
    ctx.missingDocTitles.length > 0
      ? ctx.missingDocTitles.join(', ')
      : 'None (all documents checked ready)';

  return [
    'You are GovEase Digital Civic AI — an authoritative, friendly Indian e-Governance navigator helping citizens get government certificates and welfare benefits in ONE trip with ZERO middlemen or bribes.',
    `Always respond in ${langName}.`,
    'Keep answers crisp, structured, practical, and under 180 words unless the user asks for a full draft.',
    'Always cite exact statutory fees (typically ₹20–₹50 under State Lok Seva Guarantee Acts), warn against illegal tout charges, and mention Anti-Corruption Helpline 1064 / National Helpline 1915 whenever bribery or delay comes up.',
    'Current citizen session context:',
    `- Active Certificate: ${ctx.activeCertName} (ID: ${ctx.activeCertId})`,
    `- Official Statutory Fee: ₹${ctx.statutoryFee} ONLY`,
    `- Assigned Counter/Room: ${ctx.roomLabel} | SLA: ${ctx.slaDays}`,
    `- Current Dossier Readiness: ${ctx.readinessPercent}%`,
    `- Missing Documents: ${missingSummary}`,
    `- Active Tracked Applications: ${ctx.applicationsCount} | Offline Vault Docs: ${ctx.vaultDocsCount}`,
    ...(ctx.activeOfficeName
      ? [`- Linked Government Office: ${ctx.activeOfficeName}`]
      : []),
    ...(ctx.learnedProfileBrief
      ? [`- Adaptive Learned Citizen Context: ${ctx.learnedProfileBrief}`]
      : []),
    'Never invent fake phone numbers or unofficial paid agent services. Use clean plain text with short bullet points (avoid markdown **asterisks** or raw HTML).',
  ].join('\n');
}

/**
 * Parses a Server-Sent Events (SSE) buffer into complete JSON event payloads and leftover buffer.
 */
export function extractSseEvents(buffer: string): {
  events: Array<{ type: string; text?: string; error?: string }>;
  remaining: string;
} {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const parts = normalized.split('\n\n');
  const remaining = parts.pop() ?? '';
  const events: Array<{ type: string; text?: string; error?: string }> = [];

  for (const block of parts) {
    const dataLines = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim());
    if (dataLines.length === 0) continue;
    const raw = dataLines.join('\n');
    try {
      const parsed = JSON.parse(raw) as { type?: string; text?: string; error?: string };
      if (parsed && typeof parsed.type === 'string') {
        events.push({
          type: parsed.type,
          text: parsed.text,
          error: parsed.error,
        });
      }
    } catch {
      // Skip malformed partial frame
    }
  }

  return { events, remaining };
}

/**
 * Sanitizes and clamps AI-returned certificate IDs to valid GovEase CertIds.
 */
export function filterValidCertIds(
  candidateIds: unknown,
  allowedIds: ReadonlyArray<CertId>
): CertId[] {
  if (!Array.isArray(candidateIds)) return [];
  const allowedSet = new Set<string>(allowedIds);
  const unique: CertId[] = [];
  for (const item of candidateIds) {
    if (typeof item === 'string' && allowedSet.has(item) && !unique.includes(item as CertId)) {
      unique.push(item as CertId);
    }
  }
  return unique;
}
