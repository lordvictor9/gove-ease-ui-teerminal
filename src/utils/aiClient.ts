import {
  AiAffidavitDraft,
  AiDocumentAuditResult,
  AiLifeEventPlan,
  CertId,
  LanguageCode,
} from '../types';
import { CivicContextSnapshot, extractSseEvents } from './aiHelpers';

async function readJsonSafely<T>(res: Response): Promise<T | null> {
  const text = await res.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function fetchAiStatus(): Promise<{
  ok: boolean;
  configured: boolean;
  model?: string;
  capabilities: string[];
}> {
  const res = await fetch('/api/ai/status');
  const body = await readJsonSafely<{
    ok: boolean;
    configured: boolean;
    model?: string;
    capabilities: string[];
  }>(res);
  if (!res.ok || !body) {
    throw new Error('Unable to reach GovEase Digital AI server.');
  }
  return body;
}

export async function streamCivicChat(params: {
  messages: Array<{ role: 'user' | 'model'; text: string }>;
  context: CivicContextSnapshot;
  onChunk: (deltaText: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  const res = await fetch('/api/ai/civic-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: params.messages,
      context: params.context,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    const errBody = await readJsonSafely<{ error?: string }>(res);
    throw new Error(
      errBody?.error || `GovEase AI request failed (HTTP ${res.status}).`
    );
  }

  if (!res.body) {
    throw new Error('Streaming response body unavailable.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  const processEvents = (
    events: Array<{ type: string; text?: string; error?: string }>
  ) => {
    for (const ev of events) {
      if (ev.type === 'chunk' && ev.text) {
        fullText += ev.text;
        params.onChunk(ev.text);
      } else if (ev.type === 'error') {
        throw new Error(ev.error || 'AI stream interrupted.');
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { events, remaining } = extractSseEvents(buffer);
    buffer = remaining;
    processEvents(events);
  }

  // Flush final UTF-8 bytes and any trailing SSE frame without double newline
  buffer += decoder.decode();
  if (buffer.trim()) {
    const { events } = extractSseEvents(`${buffer}\n\n`);
    processEvents(events);
  }

  if (!fullText.trim()) {
    throw new Error('GovEase AI finished without sending text. Please retry.');
  }

  return fullText;
}

export async function scanDocumentWithAi(params: {
  imageDataUrl: string;
  fileName: string;
  certId: CertId;
  language: LanguageCode;
}): Promise<AiDocumentAuditResult> {
  const res = await fetch('/api/ai/scan-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const body = await readJsonSafely<{
    audit?: AiDocumentAuditResult;
    error?: string;
  }>(res);
  if (!res.ok || !body?.audit) {
    throw new Error(
      body?.error || `Document AI scan failed (HTTP ${res.status}).`
    );
  }
  return body.audit;
}

export async function routeLifeEventWithAi(params: {
  situation: string;
  language: LanguageCode;
}): Promise<AiLifeEventPlan> {
  const res = await fetch('/api/ai/smart-route', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const body = await readJsonSafely<{
    plan?: AiLifeEventPlan;
    error?: string;
  }>(res);
  if (!res.ok || !body?.plan) {
    throw new Error(
      body?.error || `AI Case Planner failed (HTTP ${res.status}).`
    );
  }
  return body.plan;
}

export async function draftAffidavitWithAi(params: {
  draftKind: 'self-declaration' | 'income-affidavit' | 'sla-appeal' | 'rti-status';
  applicantName: string;
  fatherOrGuardianName: string;
  address: string;
  certId: CertId;
  extraDetails: string;
  language: LanguageCode;
}): Promise<AiAffidavitDraft> {
  const res = await fetch('/api/ai/draft-affidavit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const body = await readJsonSafely<{
    draft?: AiAffidavitDraft;
    error?: string;
  }>(res);
  if (!res.ok || !body?.draft) {
    throw new Error(
      body?.error || `AI Affidavit Drafter failed (HTTP ${res.status}).`
    );
  }
  return body.draft;
}
