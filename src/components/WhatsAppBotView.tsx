import React, { useEffect, useRef, useState } from 'react';
import { CERTIFICATES, GENERATED_IMAGES, TRANSLATIONS } from '../data/goveaseData';
import { CertId, ChatMessage, LanguageCode } from '../types';
import { scanDocumentWithAi, streamCivicChat } from '../utils/aiClient';
import {
  analyzeAndNormalizeImageDataUrl,
  prepareFileForScan,
  PreparedScanDocument,
} from '../utils/documentScanner';

interface WhatsAppBotViewProps {
  selectedCertId: CertId;
  language: LanguageCode;
  onOpenApplyModal: () => void;
}

const QUICK_SCANS: { label: string; fileName: string; clarity: string; note: string }[] = [
  {
    label: 'Scan Aadhaar Card',
    fileName: 'Aadhaar_Front_Back_QR.jpg',
    clarity: '98.4%',
    note: 'UIDAI Secure QR verified & mobile OTP linked.',
  },
  {
    label: 'Scan Ration / Samagra',
    fileName: 'Samagra_Family_ID_Page2.jpg',
    clarity: '96.9%',
    note: '4 family members extracted; annual income bracket eligible.',
  },
  {
    label: 'Scan Self-Declaration',
    fileName: 'Signed_Form_II_Photo.jpg',
    clarity: '97.2%',
    note: 'Applicant signature detected inside lower box; no notary needed.',
  },
];

function nowTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const WhatsAppBotView: React.FC<WhatsAppBotViewProps> = ({
  selectedCertId,
  language,
  onOpenApplyModal,
}) => {
  const cert = CERTIFICATES[selectedCertId];
  const t = TRANSLATIONS[language];
  const fileRef = useRef<HTMLInputElement>(null);
  const chatStreamRef = useRef<HTMLDivElement>(null);

  const [inputText, setInputText] = useState('');
  const [typing, setTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init-1',
      sender: 'bot',
      text: `${t.botGreeting}\nOfficial WhatsApp Desk (+91 90131 51515). Active service: ${cert.shortName}. Send a JPG, PNG, WebP, or PDF document for instant optical + AI Vision inspection, or ask about fees, docs, or office rooms.`,
      time: '08:14 AM',
    },
  ]);

  useEffect(() => {
    const el = chatStreamRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, typing]);

  const generateQuickSampleImage = (label: string, fileName: string): string => {
    const canvas = document.createElement('canvas');
    canvas.width = 840;
    canvas.height = 520;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#fffdf9';
    ctx.fillRect(0, 0, 840, 520);
    ctx.strokeStyle = '#0C1424';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 800, 480);
    ctx.fillStyle = '#0C1424';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(label.toUpperCase(), 44, 78);
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(`GovEase Pre-Flight Sample · ${cert.shortName}`, 44, 114);
    ctx.strokeStyle = '#E7E1D6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(44, 134);
    ctx.lineTo(796, 134);
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.font = '18px sans-serif';
    ctx.fillText(`Document File: ${fileName}`, 44, 178);
    ctx.fillText('Holder: Sunita Meena   |   Ward 14, Bhubaneswar / Khordha', 44, 218);
    ctx.fillText('ID Reference: XXXX-XXXX-4912   |   FY 2025-26 Verified', 44, 258);
    ctx.fillText(`Target Statutory Fee: Rs. ${cert.statutoryFee} (Official Counter)`, 44, 298);
    ctx.fillText('Self-Attestation: Declared true under ORTPSA / e-District Charter.', 44, 338);
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(560, 382, 224, 84);
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('SELF-ATTESTED', 604, 412);
    ctx.fillStyle = '#0C1424';
    ctx.font = 'italic 20px serif';
    ctx.fillText('Sunita Meena', 604, 444);
    return canvas.toDataURL('image/jpeg', 0.92);
  };

  const runPreparedDocumentScan = async (prepared: PreparedScanDocument, userCaption: string) => {
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      fileName: prepared.fileName,
      filePreviewUrl: prepared.isPdf ? undefined : prepared.dataUrl,
      isPdf: prepared.isPdf,
      text: prepared.wasCompressed
        ? `${userCaption} Auto-optimized to ${Math.max(1, Math.round(prepared.preparedBytes / 1024))} KB for crisp scanning.`
        : userCaption,
      time: nowTime(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setTyping(true);

    try {
      const audit = await scanDocumentWithAi({
        imageDataUrl: prepared.dataUrl,
        fileName: prepared.fileName,
        certId: cert.id,
        language,
      });
      const combinedVerdict: 'PASS' | 'NEEDS_FIX' | 'REJECT_RISK' =
        audit.passStatus === 'REJECT_RISK' || prepared.optics.verdict === 'REJECT_RISK'
          ? 'REJECT_RISK'
          : audit.passStatus === 'NEEDS_FIX' || prepared.optics.verdict === 'NEEDS_FIX'
            ? 'NEEDS_FIX'
            : 'PASS';

      const passedPoints = [
        ...audit.checksPassed,
        ...prepared.optics.passedChecks.slice(0, 2),
      ];
      const issues = [...audit.rejectionRisks, ...prepared.optics.issues];

      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          time: nowTime(),
          report: {
            clarity: `${audit.clarityScore}% AI · ${prepared.optics.overallClarityScore}% Optical`,
            verdict: combinedVerdict,
            points: passedPoints.length > 0 ? passedPoints : [audit.officerReadySummary],
            issues,
            dossierId: audit.dossierRef,
            certName: audit.detectedDocumentType,
            wasmHex: prepared.wasmHex,
            opticsSummary: `Sharpness ${prepared.optics.sharpnessScore}% · Light ${prepared.optics.brightnessScore}% · Contrast ${prepared.optics.contrastScore}%`,
          },
        },
      ]);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Vision OCR unavailable.';
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          time: nowTime(),
          report: {
            clarity: `${prepared.optics.overallClarityScore}% Optical`,
            verdict: prepared.optics.verdict,
            points:
              prepared.optics.passedChecks.length > 0
                ? prepared.optics.passedChecks
                : [prepared.optics.summary],
            issues: prepared.optics.issues,
            dossierId: `${cert.dossierPrefix}-${prepared.wasmHex.slice(0, 6).toUpperCase()}`,
            certName: prepared.isPdf ? 'PDF Document (On-Device Pre-Check)' : `${cert.shortName} (On-Device Optical Pre-Check)`,
            wasmHex: prepared.wasmHex,
            opticsSummary: `Sharpness ${prepared.optics.sharpnessScore}% · Light ${prepared.optics.brightnessScore}% · Contrast ${prepared.optics.contrastScore}%`,
            aiStatusNote: `Cloud AI Vision OCR skipped: ${errMsg}`,
          },
        },
      ]);
    } finally {
      setTyping(false);
    }
  };

  const sendScan = async (fileName: string, _clarity: string, previewUrl?: string) => {
    if (typing) return;
    try {
      const dataUrl =
        previewUrl || generateQuickSampleImage(fileName.replace(/[_.-]+/g, ' '), fileName);
      const prepared = await analyzeAndNormalizeImageDataUrl(dataUrl, fileName);
      await runPreparedDocumentScan(prepared, 'Sent via WhatsApp sample scan for optical + AI OCR audit.');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Could not prepare document sample.';
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          time: nowTime(),
          text: `Document Scan Error: ${errMsg}`,
        },
      ]);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || typing) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      time: nowTime(),
    };
    const botId = `b-${Date.now() + 1}`;
    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: botId, sender: 'bot', text: '', time: nowTime() },
    ]);
    setInputText('');
    setTyping(true);

    try {
      const priorTurns = messages
        .filter((m) => m.id !== 'init-1' && Boolean(m.text))
        .slice(-6)
        .map((m) => ({
          role: (m.sender === 'bot' ? 'model' : 'user') as 'user' | 'model',
          text: m.text ?? '',
        }));
      await streamCivicChat({
        messages: [...priorTurns, { role: 'user', text: trimmed }],
        context: {
          activeCertId: cert.id,
          activeCertName: cert.shortName,
          statutoryFee: cert.statutoryFee,
          roomLabel: cert.roomLabel,
          slaDays: cert.slaDays,
          readinessPercent: 70,
          missingDocTitles: cert.documents.filter((d) => !d.defaultChecked).map((d) => d.title),
          language,
          applicationsCount: 3,
          vaultDocsCount: 4,
        },
        onChunk: (delta) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, text: (m.text ?? '') + delta } : m))
          );
        },
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unable to reach live GovEase AI.';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botId
            ? { ...m, text: `AI connection error: ${errMsg}` }
            : m
        )
      );
    } finally {
      setTyping(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || typing) return;
    try {
      const prepared = await prepareFileForScan(file);
      await runPreparedDocumentScan(
        prepared,
        prepared.isPdf
          ? 'Sent PDF document for integrity + AI Vision OCR audit.'
          : 'Sent real photo for on-device optical + AI Vision OCR audit.'
      );
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Could not read document file.';
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          time: nowTime(),
          text: `Upload validation error: ${errMsg}`,
        },
      ]);
    }
  };

  return (
    <section className="w-full py-6 lg:py-10">
      <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin space-y-6">
        {/* Atmospheric Kitchen-Table Citizen Studio Banner */}
        <div className="relative rounded-3xl overflow-hidden shadow-2xl border border-white/15 bg-ashoka-navy">
          <img
            src={GENERATED_IMAGES.bgWhatsappHomeStudio}
            alt="Sunlit Indian home study desk prepared with citizen document folders and smartphone"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 civic-hero-scrim" />
          <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-active/25 border border-emerald-active/40 text-xs font-bold text-emerald-subtle uppercase tracking-wider">
                <span className="material-symbols-outlined text-[15px]">forum</span>
                <span>Meta-Verified WhatsApp Desk • 12 Indian Languages</span>
              </div>
              <h1 className="text-headline-md sm:text-headline-lg font-headline-lg text-white tracking-tight">
                Vernacular WhatsApp Self-Service Desk
              </h1>
              <p className="text-body-sm sm:text-body-md text-white/85">
                Pre-verify Aadhaar, Samagra, and signed self-declarations straight from your home table before travelling to the Tehsil. Active service:{' '}
                <strong className="text-marigold-gold">{cert.shortName}</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="px-4 py-2.5 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 text-white">
                <span className="block text-[10px] uppercase tracking-wider text-white/75 font-bold">
                  Official Helpline Bot
                </span>
                <strong className="text-sm font-mono font-extrabold tabular-nums">
                  +91 90131 51515
                </strong>
              </div>
              <button
                type="button"
                onClick={onOpenApplyModal}
                className="px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-active to-peacock-teal hover:brightness-105 text-white text-label-md font-bold flex items-center gap-2 shadow-lg transition-all whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">confirmation_number</span>
                <span>Convert Verified Scan to e-Token</span>
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Info & Mobile QR */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-surface-card p-6 rounded-2xl shadow-lg border border-border-subtle space-y-4">
              <div className="inline-flex items-center gap-2 text-label-sm text-emerald-active uppercase tracking-wider">
                <span className="material-symbols-outlined text-[18px]">forum</span>
                <span>Official Meta-Verified Bot</span>
              </div>
              <h2 className="text-headline-sm font-headline-sm text-primary">
                Vernacular WhatsApp Self-Service Desk
              </h2>
              <p className="text-body-sm text-on-surface-variant">
                No app install needed. Send &ldquo;Hi&rdquo; or &ldquo;नमस्ते&rdquo; to{' '}
                <strong className="text-primary tabular-nums">+91 90131 51515</strong> from any smartphone.
              </p>

              {/* Stylised QR SVG */}
              <div className="p-4 rounded-xl bg-surface-container-low flex flex-col items-center text-center">
                <svg viewBox="0 0 120 120" className="w-32 h-32 bg-white p-2 rounded-lg shadow-sm">
                  <rect x="8" y="8" width="28" height="28" fill="#0A2540" rx="3" />
                  <rect x="14" y="14" width="16" height="16" fill="#ffffff" />
                  <rect x="18" y="18" width="8" height="8" fill="#0A2540" />
                  <rect x="84" y="8" width="28" height="28" fill="#0A2540" rx="3" />
                  <rect x="90" y="14" width="16" height="16" fill="#ffffff" />
                  <rect x="94" y="18" width="8" height="8" fill="#0A2540" />
                  <rect x="8" y="84" width="28" height="28" fill="#0A2540" rx="3" />
                  <rect x="14" y="90" width="16" height="16" fill="#ffffff" />
                  <rect x="18" y="94" width="8" height="8" fill="#0A2540" />
                  <rect x="44" y="12" width="8" height="8" fill="#0A2540" />
                  <rect x="60" y="12" width="14" height="8" fill="#0A2540" />
                  <rect x="44" y="28" width="24" height="8" fill="#0A2540" />
                  <rect x="12" y="48" width="20" height="8" fill="#0A2540" />
                  <rect x="44" y="46" width="32" height="28" rx="6" fill="#059669" />
                  <text x="60" y="64" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="700" fontFamily="Outfit">
                    GE
                  </text>
                  <rect x="84" y="48" width="24" height="8" fill="#0A2540" />
                  <rect x="84" y="64" width="12" height="12" fill="#0A2540" />
                  <rect x="44" y="84" width="16" height="10" fill="#0A2540" />
                  <rect x="68" y="84" width="10" height="26" fill="#0A2540" />
                  <rect x="86" y="86" width="24" height="10" fill="#FF7A00" />
                  <rect x="44" y="102" width="16" height="10" fill="#0A2540" />
                  <rect x="90" y="102" width="20" height="10" fill="#0A2540" />
                </svg>
                <span className="mt-2 text-label-sm text-primary">
                  Scan QR at Gram Panchayat / Home
                </span>
                <span className="text-[11px] text-on-surface-variant">
                  256-bit TLS • Auto-deletes photo after OCR
                </span>
              </div>

              <button
                type="button"
                onClick={onOpenApplyModal}
                className="w-full py-3 rounded-xl bg-ashoka-navy hover:bg-primary text-on-primary text-label-md font-label-md transition-colors cursor-pointer"
              >
                Convert Verified Scan to e-Token
              </button>
            </div>
          </div>

          {/* Right Full Interactive Chat Console */}
          <div className="lg:col-span-8 bg-surface-card rounded-2xl shadow-xl overflow-hidden flex flex-col border border-border-subtle">
            {/* WhatsApp-styled header */}
            <div className="bg-ashoka-navy text-on-primary px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-active flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">smart_toy</span>
                </div>
                <div>
                  <div className="flex items-center gap-1.5 font-title-md text-on-primary">
                    <span>GovEase WhatsApp Assistant</span>
                    <span className="material-symbols-outlined text-[16px] text-tertiary-fixed">
                      verified
                    </span>
                  </div>
                  <span className="text-label-sm text-tertiary-fixed font-normal tabular-nums">
                    +91 90131 51515 • Online • {cert.shortName}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setMessages([
                    {
                      id: `reset-${Date.now()}`,
                      sender: 'bot',
                      text: `${t.botGreeting}\nSession cleared. Upload a photo or PDF, or ask about fees, documents, or today's officer desk.`,
                      time: nowTime(),
                    },
                  ])
                }
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-label-sm text-on-primary transition-colors cursor-pointer"
              >
                Reset Chat
              </button>
            </div>

            {/* Preset quick scan bar */}
            <div className="bg-surface-container-low px-4 py-2.5 flex flex-wrap items-center gap-2 border-b border-border-subtle">
              <span className="text-label-sm text-on-surface-variant">Quick Test Scans:</span>
              {QUICK_SCANS.map((scan) => (
                <button
                  key={scan.label}
                  type="button"
                  disabled={typing}
                  onClick={() => void sendScan(scan.fileName, scan.clarity)}
                  className="px-3 py-1 rounded-full bg-surface-card hover:bg-emerald-subtle text-primary hover:text-emerald-active text-label-sm shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {scan.label}
                </button>
              ))}
              <input
                ref={fileRef}
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => void handleFileChange(e)}
                className="sr-only"
                data-testid="whatsapp-scanner-file-input"
              />
              <button
                type="button"
                disabled={typing}
                onClick={() => fileRef.current?.click()}
                className="px-3 py-1 rounded-full bg-emerald-active text-on-primary text-label-sm flex items-center gap-1 ml-auto cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[14px]">upload</span>
                <span>Upload Photo / PDF</span>
              </button>
            </div>

            {/* Chat stream */}
            <div
              ref={chatStreamRef}
              className="p-5 space-y-4 min-h-[360px] max-h-[480px] overflow-y-auto bg-surface-container-low/50 scroll-smooth"
            >
              {messages.map((msg) =>
                msg.sender === 'bot' ? (
                  <div key={msg.id} className="flex items-start gap-2.5 max-w-[92%]">
                    <div className="w-7 h-7 rounded-full bg-emerald-active text-on-primary flex items-center justify-center shrink-0 text-[11px] font-bold">
                      AI
                    </div>
                    {msg.report ? (
                      <div
                        className="bg-surface-card p-4 rounded-2xl rounded-tl-none shadow-md w-full space-y-2.5 border border-border-subtle"
                        data-testid="whatsapp-scan-report"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded text-label-sm font-bold ${
                              msg.report.verdict === 'REJECT_RISK'
                                ? 'bg-error-container/50 text-error'
                                : msg.report.verdict === 'NEEDS_FIX'
                                  ? 'bg-saffron-subtle text-saffron-accent'
                                  : 'bg-emerald-subtle text-emerald-active'
                            }`}
                          >
                            {msg.report.verdict === 'REJECT_RISK'
                              ? '✕ HIGH REJECTION RISK'
                              : msg.report.verdict === 'NEEDS_FIX'
                                ? '⚠ NEEDS FIX BEFORE VISIT'
                                : '✓ PRE-FLIGHT AUDIT PASSED'}
                          </span>
                          <span className="text-label-sm text-on-surface-variant tabular-nums font-medium">
                            {msg.report.clarity}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-primary">
                          {msg.report.certName}
                        </div>
                        {msg.report.opticsSummary && (
                          <div className="text-[11px] font-mono text-on-surface-variant bg-surface-container-low px-2.5 py-1.5 rounded-lg">
                            {msg.report.opticsSummary}
                            {msg.report.wasmHex ? ` · WASM #${msg.report.wasmHex}` : ''}
                          </div>
                        )}
                        <ul className="space-y-1.5 text-body-sm text-primary">
                          {msg.report.points.map((p, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="material-symbols-outlined text-emerald-active text-[16px] mt-0.5 shrink-0">
                                check_circle
                              </span>
                              <span>{p}</span>
                            </li>
                          ))}
                        </ul>
                        {msg.report.issues && msg.report.issues.length > 0 && (
                          <ul className="space-y-1 text-xs text-saffron-accent bg-saffron-subtle/40 p-2.5 rounded-lg">
                            {msg.report.issues.map((issue, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span className="material-symbols-outlined text-[15px] mt-0.5 shrink-0">
                                  warning
                                </span>
                                <span>{issue}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {msg.report.aiStatusNote && (
                          <div className="p-2 rounded-lg bg-surface-container-low border border-border-subtle text-[11px] text-on-surface-variant flex items-start gap-1.5">
                            <span className="material-symbols-outlined text-[14px] text-saffron-accent mt-0.5 shrink-0">
                              info
                            </span>
                            <span>{msg.report.aiStatusNote}</span>
                          </div>
                        )}
                        <div className="p-2.5 rounded-lg bg-surface-container-low text-label-sm flex items-center justify-between gap-2">
                          <span className="font-normal">Generated File Dossier ID:</span>
                          <strong className="font-mono text-primary">
                            {msg.report.dossierId}
                          </strong>
                        </div>
                        <span className="text-[11px] text-on-surface-variant block text-right tabular-nums">
                          {msg.time}
                        </span>
                      </div>
                    ) : (
                      <div className="bg-surface-card p-3.5 rounded-2xl rounded-tl-none shadow-sm text-body-sm text-on-surface whitespace-pre-line">
                        {msg.text}
                        <span className="text-[11px] text-on-surface-variant block mt-1 text-right tabular-nums">
                          {msg.time}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div key={msg.id} className="flex justify-end">
                    <div className="bg-saffron-subtle p-3.5 rounded-2xl rounded-tr-none shadow-sm max-w-[82%] text-body-sm text-on-surface">
                      {msg.isPdf ? (
                        <div className="flex items-center gap-2.5 p-2.5 rounded-lg bg-surface-card border border-border-subtle mb-2">
                          <span className="material-symbols-outlined text-[24px] text-error">
                            picture_as_pdf
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-primary truncate max-w-[180px]">
                              {msg.fileName}
                            </div>
                            <div className="text-[10px] text-on-surface-variant">
                              Digital PDF verified for scanning
                            </div>
                          </div>
                        </div>
                      ) : (
                        msg.filePreviewUrl && (
                          <img
                            src={msg.filePreviewUrl}
                            alt="Uploaded scan"
                            className="w-48 h-28 object-cover rounded-lg mb-2 border border-border-subtle"
                          />
                        )
                      )}
                      {msg.fileName && !msg.isPdf && (
                        <div className="flex items-center gap-1.5 text-secondary font-semibold mb-1">
                          <span className="material-symbols-outlined text-[16px]">
                            image
                          </span>
                          <span className="truncate">{msg.fileName}</span>
                        </div>
                      )}
                      <p>{msg.text}</p>
                      <span className="text-[11px] text-on-surface-variant block mt-1 text-right tabular-nums">
                        {msg.time} ✓✓
                      </span>
                    </div>
                  </div>
                )
              )}
              {typing && (
                <div className="flex items-center gap-2 text-label-sm text-on-surface-variant">
                  <span className="w-2 h-2 rounded-full bg-emerald-active animate-bounce" />
                  <span>Inspecting optical clarity & running AI OCR...</span>
                </div>
              )}
            </div>

            {/* Message Input */}
            <form
              onSubmit={handleSendText}
              className="p-3.5 bg-surface-card border-t border-border-subtle flex items-center gap-2"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder='Ask "fee", "docs", "officer", or "room"...'
                className="flex-1 h-11 px-4 rounded-xl bg-surface-container-low text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-active/30"
              />
              <button
                type="submit"
                className="h-11 px-5 rounded-xl bg-emerald-active hover:bg-emerald-active/90 text-on-primary text-label-md font-label-md flex items-center gap-1.5 transition-colors"
              >
                <span>Send</span>
                <span className="material-symbols-outlined text-[18px]">send</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
};
