import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CERTIFICATES } from '../data/goveaseData';
import { AiChatMessage, CertId, LanguageCode, NavPath } from '../types';
import { streamCivicChat } from '../utils/aiClient';
import { CivicContextSnapshot } from '../utils/aiHelpers';

interface FloatingAiDockProps {
  activePath: NavPath;
  selectedCertId: CertId;
  checkedDocs: Record<string, boolean>;
  language: LanguageCode;
  applicationsCount: number;
  vaultDocsCount: number;
  activeOfficeName?: string;
  learnedProfileBrief?: string;
  onNavigate: (path: NavPath) => void;
}

export const FloatingAiDock: React.FC<FloatingAiDockProps> = ({
  activePath,
  selectedCertId,
  checkedDocs,
  language,
  applicationsCount,
  vaultDocsCount,
  activeOfficeName,
  learnedProfileBrief,
  onNavigate,
}) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const cert = CERTIFICATES[selectedCertId];
  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'dock-init',
      role: 'model',
      text: `Hi! I'm GovEase Digital AI. Ask any quick question about ${cert.shortName} (Fee ₹${cert.statutoryFee}, ${cert.roomCode}) or jump to the full AI Civic Desk for Vision OCR scans.`,
      timestamp: 'Live',
    },
  ]);

  const contextSnapshot = useMemo<CivicContextSnapshot>(() => {
    const missingDocTitles = cert.documents
      .filter((d) => !checkedDocs[d.id])
      .map((d) => d.title);
    const readyCount = cert.documents.length - missingDocTitles.length;
    const readinessPercent =
      cert.documents.length > 0
        ? Math.round((readyCount / cert.documents.length) * 100)
        : 0;
    return {
      activeCertId: cert.id,
      activeCertName: cert.shortName,
      statutoryFee: cert.statutoryFee,
      roomLabel: cert.roomLabel,
      slaDays: cert.slaDays,
      readinessPercent,
      missingDocTitles,
      language,
      applicationsCount,
      vaultDocsCount,
      activeOfficeName,
      learnedProfileBrief,
    };
  }, [
    cert,
    checkedDocs,
    language,
    applicationsCount,
    vaultDocsCount,
    activeOfficeName,
    learnedProfileBrief,
  ]);

  // Hide floating launcher when already on the full AI Civic Desk page
  if (activePath === 'ai-civic-copilot') return null;

  const scrollToBottom = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || streaming) return;
    setError(null);
    setLastFailedPrompt(null);
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: AiChatMessage = {
      id: `du-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: now,
    };
    const modelId = `dm-${Date.now() + 1}`;
    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, { id: modelId, role: 'model', text: '', timestamp: now }]);
    setInput('');
    setStreaming(true);
    window.setTimeout(scrollToBottom, 20);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'dock-init')
        .map((m) => ({ role: m.role, text: m.text }));

      await streamCivicChat({
        messages: apiMessages,
        context: contextSnapshot,
        signal: controller.signal,
        onChunk: (delta) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === modelId ? { ...m, text: m.text + delta } : m))
          );
          scrollToBottom();
        },
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setMessages((prev) =>
          prev.filter((m) => !(m.id === modelId && !m.text.trim()))
        );
      } else {
        setError(err instanceof Error ? err.message : 'Unable to connect to Digital AI.');
        setLastFailedPrompt(trimmed);
        setMessages((prev) => prev.filter((m) => m.id !== modelId));
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
      window.setTimeout(scrollToBottom, 40);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-[60] no-print flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label="GovEase Digital AI Quick Copilot"
          className="animate-view-enter w-[min(92vw,390px)] bg-surface-card rounded-2xl shadow-2xl border border-royal-indigo/25 overflow-hidden flex flex-col"
        >
          <div className="bg-[#0C1424] text-[#FAF8F4] px-4 py-3.5 flex items-center justify-between gap-2 border-b border-white/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-white/10 border border-[#D4913B]/35 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[#D4913B] text-[18px]">
                  neurology
                </span>
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">GovEase Civic AI</div>
                <div className="text-[11px] text-[#A8B3C5] truncate font-mono tabular-nums">
                  {cert.shortName} · ₹{cert.statutoryFee}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate('ai-civic-copilot');
                }}
                title="Open Full AI Civic Desk (Vision OCR & Affidavit Drafter)"
                className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer"
              >
                Full Desk
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Copilot"
                className="p-1 rounded-md hover:bg-white/10 text-white cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>

          <div
            ref={scrollContainerRef}
            className="p-3.5 space-y-3 h-[300px] overflow-y-auto bg-[#FAF8F4] text-xs"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-3.5 py-2.5 leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-[#0C1424] text-[#FAF8F4]'
                      : 'bg-white text-[#0C1424] border border-[#E7E1D6]'
                  }`}
                >
                  {m.text || 'Streaming...'}
                </div>
              </div>
            ))}
            {error && (
              <div
                role="alert"
                className="p-2.5 rounded-xl bg-error-container/70 text-error text-[11px] font-semibold flex items-center justify-between gap-2"
              >
                <span className="break-words">{error}</span>
                {lastFailedPrompt && (
                  <button
                    type="button"
                    onClick={() => void sendPrompt(lastFailedPrompt)}
                    className="px-2 py-1 rounded bg-error text-white text-[10px] font-bold shrink-0 cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="px-3 py-2 bg-[#F4F0E8] border-t border-[#E7E1D6] flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={streaming}
              onClick={() =>
                void sendPrompt(`What documents are mandatory for ${cert.shortName}?`)
              }
              className="px-2.5 py-1 rounded-md bg-white hover:bg-[#0C1424] hover:text-white border border-[#E7E1D6] text-[11px] font-medium text-[#0C1424] transition-colors cursor-pointer"
            >
              Docs needed?
            </button>
            <button
              type="button"
              disabled={streaming}
              onClick={() =>
                void sendPrompt(`How do I avoid bribery for ${cert.shortName}?`)
              }
              className="px-2.5 py-1 rounded-md bg-white hover:bg-[#0C1424] hover:text-white border border-[#E7E1D6] text-[11px] font-medium text-[#0C1424] transition-colors cursor-pointer"
            >
              Fee shield
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('smart-document-checklist');
              }}
              className="px-2.5 py-1 rounded-md bg-[#ECFDF5] text-[#047857] text-[11px] font-semibold cursor-pointer"
            >
              {contextSnapshot.missingDocTitles.length > 0
                ? `${contextSnapshot.missingDocTitles.length} Missing Docs →`
                : 'Checklist Ready ✓'}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('ai-civic-copilot');
              }}
              className="px-2.5 py-1 rounded-md bg-[#FBF4EA] text-[#9A5518] text-[11px] font-semibold cursor-pointer"
            >
              Vision OCR →
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(input);
            }}
            className="p-2.5 bg-white border-t border-[#E7E1D6] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask GovEase Civic AI..."
              className="flex-1 h-9 px-3 rounded-lg bg-[#FAF8F4] border border-[#E7E1D6] text-xs text-[#0C1424] focus:outline-none focus:border-[#0C1424]"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="h-9 px-3 rounded-lg bg-[#0C1424] hover:bg-[#19253C] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">send</span>
            </button>
          </form>
        </div>
      )}

      {/* Understated Obsidian & Burnished Brass Concierge Launcher */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group h-11 px-4 rounded-full bg-[#0C1424] hover:bg-[#162238] active:scale-[0.98] text-[#FAF8F4] shadow-[0_14px_32px_-10px_rgba(12,20,36,0.45)] border border-[#D4913B]/40 flex items-center gap-2 transition-all duration-200 cursor-pointer"
      >
        <span className="material-symbols-outlined text-[18px] text-[#D4913B]">
          neurology
        </span>
        <span className="text-xs font-semibold tracking-wide whitespace-nowrap">
          {open ? 'Close Desk' : 'Ask Civic AI'}
        </span>
      </button>
    </div>
  );
};
