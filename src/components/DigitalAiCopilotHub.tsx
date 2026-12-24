import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CERT_LIST,
  CERTIFICATES,
  GENERATED_IMAGES,
  WELFARE_SCHEMES,
} from '../data/goveaseData';
import {
  AiAffidavitDraft,
  AiChatMessage,
  AiDocumentAuditResult,
  AiLifeEventPlan,
  CertId,
  LanguageCode,
  NavPath,
  VaultDocument,
} from '../types';
import {
  draftAffidavitWithAi,
  routeLifeEventWithAi,
  scanDocumentWithAi,
  streamCivicChat,
} from '../utils/aiClient';
import { CivicContextSnapshot } from '../utils/aiHelpers';
import {
  analyzeAndNormalizeImageDataUrl,
  type PreparedScanDocument,
  prepareFileForScan,
} from '../utils/documentScanner';
import { formatBytes } from '../utils/goveaseLogic';

interface DigitalAiCopilotHubProps {
  selectedCertId: CertId;
  checkedDocs: Record<string, boolean>;
  language: LanguageCode;
  applicationsCount: number;
  vaultDocsCount: number;
  activeOfficeName?: string;
  learnedProfileBrief?: string;
  onSelectCert: (certId: CertId) => void;
  onNavigate: (path: NavPath) => void;
  onSaveToVault: (doc: VaultDocument) => Promise<void>;
  onOpenApplyModal: () => void;
}

type AiWorkspaceTab = 'copilot' | 'vision-ocr' | 'case-planner' | 'affidavit';

const CASE_PRESETS = [
  'My daughter got admitted to an engineering college; our household income is ₹2.4 Lakh/yr and we need EWS fee waiver and scholarship certificates.',
  'My grandfather passed away and we need to transfer 3 acres of ancestral farmland (Khatauni) and apply for senior citizen pension for my grandmother.',
  'मेरी वार्षिक पारिवारिक आय ₹1.8 लाख है और मुझे ओबीसी नॉन-क्रीमी लेयर प्रमाण पत्र और आयुष्मान कार्ड बनवाना है।',
  'I recently got married in Bhopal and need to register our marriage, add my spouse to the family Ration Card, and update domicile proof.',
];

function nowShortTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Generates a realistic synthetic Self-Declaration PNG on an offscreen canvas so citizens
 * can test the live multimodal AI Vision OCR scanner in one click even without a local scan file.
 */
function generateSampleDeclarationPng(certName: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 520;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#0A2540';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 720, 480);

  ctx.fillStyle = '#0A2540';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('SELF-DECLARATION FOR LOK SEVA CERTIFICATE', 135, 68);

  ctx.fillStyle = '#1D4ED8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`Service: ${certName}  |  District: Bhopal Sadar, Madhya Pradesh`, 46, 102);

  ctx.fillStyle = '#1e293b';
  ctx.font = '15px sans-serif';
  const lines = [
    'I, Aarav Sharma, S/o Rajesh Sharma, resident of Ward 18, Arera Colony, Bhopal,',
    'Aadhaar (last 4 digits): XXXX-XXXX-8921, Samagra Family ID: SMG-1402-8841,',
    'solemnly declare that my annual household income from all sources for FY 2025-26',
    'is Rs. 2,40,000/- (Rupees Two Lakh Forty Thousand Only) and all details attached',
    'with this application are true and verified to the best of my knowledge.',
    '',
    'Attached Proofs: Aadhaar e-KYC Copy, Samagra Family Card, Electricity Bill (Nov 2026).',
    'Statutory Fee Paid: Rs. 30.00 (Official Lok Seva Guarantee Counter Receipt).',
  ];
  lines.forEach((line, idx) => {
    ctx.fillText(line, 46, 152 + idx * 30);
  });

  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 2;
  ctx.strokeRect(520, 390, 190, 78);
  ctx.fillStyle = '#059669';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('SELF-ATTESTED COPY', 540, 418);
  ctx.fillStyle = '#0A2540';
  ctx.font = 'italic 18px serif';
  ctx.fillText('Aarav Sharma', 552, 448);

  ctx.fillStyle = '#475569';
  ctx.font = '13px sans-serif';
  ctx.fillText('Date: 06 Dec 2026   |   Place: Bhopal Sadar Tehsil', 46, 448);

  return canvas.toDataURL('image/png');
}

export const DigitalAiCopilotHub: React.FC<DigitalAiCopilotHubProps> = ({
  selectedCertId,
  checkedDocs,
  language,
  applicationsCount,
  vaultDocsCount,
  activeOfficeName,
  learnedProfileBrief,
  onSelectCert,
  onNavigate,
  onSaveToVault,
  onOpenApplyModal,
}) => {
  const cert = CERTIFICATES[selectedCertId];
  const [activeTab, setActiveTab] = useState<AiWorkspaceTab>('copilot');
  const [vaultToast, setVaultToast] = useState<string | null>(null);

  // Context snapshot grounded in current GovEase state + self-learning memory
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

  // --- TAB 1: Streaming Copilot Chat State ---
  const [chatMessages, setChatMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome-ai',
      role: 'model',
      text: `Namaste! I am your live GovEase Digital Civic AI. I can see you are preparing for ${cert.shortName} (Official Fee ₹${cert.statutoryFee}, ${cert.roomLabel}). Ask me anything about documents, counter rejection rules, fee shields, or welfare eligibility in English, Hindi, Tamil, Marathi, Bengali, Kannada, or Telugu.`,
      timestamp: nowShortTime(),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatStreaming, setChatStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const chatAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      chatAbortRef.current?.abort();
    };
  }, []);

  const scrollChatToBottom = () => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  };

  const handleStopStreaming = () => {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    setChatStreaming(false);
  };

  const sendChatMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || chatStreaming) return;
    setChatError(null);
    setLastFailedPrompt(null);

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: nowShortTime(),
    };
    const modelMsgId = `m-${Date.now() + 1}`;
    const placeholderModel: AiChatMessage = {
      id: modelMsgId,
      role: 'model',
      text: '',
      timestamp: nowShortTime(),
    };

    const nextHistory = [...chatMessages, userMsg];
    setChatMessages([...nextHistory, placeholderModel]);
    setChatInput('');
    setChatStreaming(true);
    window.setTimeout(scrollChatToBottom, 20);

    const controller = new AbortController();
    chatAbortRef.current = controller;

    try {
      // Exclude client-only welcome greeting so turns always start cleanly with user intent
      const apiMessages = nextHistory
        .filter((m) => m.id !== 'welcome-ai' && !m.id.startsWith('reset-'))
        .map((m) => ({ role: m.role, text: m.text }));

      await streamCivicChat({
        messages: apiMessages,
        context: contextSnapshot,
        signal: controller.signal,
        onChunk: (delta) => {
          setChatMessages((prev) =>
            prev.map((m) =>
              m.id === modelMsgId ? { ...m, text: m.text + delta } : m
            )
          );
          scrollChatToBottom();
        },
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setChatMessages((prev) =>
          prev.filter((m) => !(m.id === modelMsgId && !m.text.trim()))
        );
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to reach Digital AI.';
        setChatError(msg);
        setLastFailedPrompt(trimmed);
        setChatMessages((prev) => prev.filter((m) => m.id !== modelMsgId));
      }
    } finally {
      chatAbortRef.current = null;
      setChatStreaming(false);
      window.setTimeout(scrollChatToBottom, 40);
    }
  };

  // --- TAB 2: Multimodal Vision OCR & Optical Scanner State ---
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [scanCertId, setScanCertId] = useState<CertId>(selectedCertId);
  const [preparedScan, setPreparedScan] = useState<PreparedScanDocument | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<AiDocumentAuditResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const stopCameraStream = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((track) => track.stop());
        cameraStreamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (cameraOpen && cameraVideoRef.current && cameraStreamRef.current) {
      cameraVideoRef.current.srcObject = cameraStreamRef.current;
      void cameraVideoRef.current.play().catch(() => {
        // Autoplay fallback handled by playsInline muted attributes
      });
    }
  }, [cameraOpen]);

  const executePreparedVisionAudit = async (doc: PreparedScanDocument) => {
    setPreparedScan(doc);
    setScanning(true);
    setScanError(null);
    setScanResult(null);
    try {
      const audit = await scanDocumentWithAi({
        imageDataUrl: doc.dataUrl,
        fileName: doc.fileName,
        certId: scanCertId,
        language,
      });
      setScanResult(audit);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Vision OCR audit failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleScanFile = async (file: File) => {
    setScanError(null);
    setCameraError(null);
    try {
      const prepared = await prepareFileForScan(file);
      await executePreparedVisionAudit(prepared);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to process selected document.');
    }
  };

  const handleUploadForVision = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void handleScanFile(file);
  };

  const handleDropForVision = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    if (scanning) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleScanFile(file);
    }
  };

  const handleOpenCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      // Automatically fall back to native mobile camera picker on phones/WebViews
      mobileCameraInputRef.current?.click();
      setCameraError(
        'Opening native device camera picker. If nothing opened, tap "Phone Camera" or "Upload File" below.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setCameraOpen(true);
    } catch {
      setCameraError(
        'Live video camera permission was unavailable here. Tap "Phone Camera" to snap a photo natively, or "Upload File" to select from gallery.'
      );
    }
  };

  const handleCaptureCameraFrame = async () => {
    const video = cameraVideoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera is still warming up. Wait a moment and capture again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const snapshotUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCameraStream();
    try {
      const prepared = await analyzeAndNormalizeImageDataUrl(
        snapshotUrl,
        `Camera_Scan_${scanCertId.toUpperCase()}_${Date.now()}.jpg`
      );
      await executePreparedVisionAudit(prepared);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to analyze camera capture.');
    }
  };

  const handleSampleVisionScan = async () => {
    const sampleUrl = generateSampleDeclarationPng(CERTIFICATES[scanCertId].shortName);
    if (!sampleUrl) return;
    try {
      const prepared = await analyzeAndNormalizeImageDataUrl(
        sampleUrl,
        `Sample_${scanCertId.toUpperCase()}_Self_Declaration.png`
      );
      await executePreparedVisionAudit(prepared);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Unable to prepare sample document.');
    }
  };

  // --- TAB 3: AI Life-Event Case Planner State ---
  const [situationText, setSituationText] = useState(CASE_PRESETS[0]);
  const [planning, setPlanning] = useState(false);
  const [casePlan, setCasePlan] = useState<AiLifeEventPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);

  const handleRunCasePlanner = async (customText?: string) => {
    const textToUse = (customText ?? situationText).trim();
    if (!textToUse || planning) return;
    setPlanning(true);
    setPlanError(null);
    try {
      const plan = await routeLifeEventWithAi({ situation: textToUse, language });
      setCasePlan(plan);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Unable to generate case plan.');
    } finally {
      setPlanning(false);
    }
  };

  // --- TAB 4: AI Affidavit & Appeal Drafter State ---
  const [draftKind, setDraftKind] = useState<
    'self-declaration' | 'income-affidavit' | 'sla-appeal' | 'rti-status'
  >('self-declaration');
  const [draftCertId, setDraftCertId] = useState<CertId>(selectedCertId);

  useEffect(() => {
    setScanCertId(selectedCertId);
    setDraftCertId(selectedCertId);
  }, [selectedCertId]);
  const [applicantName, setApplicantName] = useState('Aarav Sharma');
  const [fatherName, setFatherName] = useState('Shri Rajesh Sharma');
  const [address, setAddress] = useState('Ward 18, Arera Colony, Bhopal Sadar, MP');
  const [extraDetails, setExtraDetails] = useState(
    'Annual family income ₹2.40 Lakh from salaried & small retail source. Applying for first-visit Lok Seva counter clearance.'
  );
  const [drafting, setDrafting] = useState(false);
  const [draftResult, setDraftResult] = useState<AiAffidavitDraft | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const handleGenerateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (drafting) return;
    setDrafting(true);
    setDraftError(null);
    try {
      const result = await draftAffidavitWithAi({
        draftKind,
        applicantName,
        fatherOrGuardianName: fatherName,
        address,
        certId: draftCertId,
        extraDetails,
        language,
      });
      setDraftResult(result);
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Unable to draft document.');
    } finally {
      setDrafting(false);
    }
  };

  const showVaultToast = (msg: string) => {
    setVaultToast(msg);
    window.setTimeout(() => setVaultToast(null), 4000);
  };

  const handleArchiveScanToVault = async () => {
    if (!scanResult && !preparedScan) return;
    const refId =
      scanResult?.dossierRef ||
      `${CERTIFICATES[scanCertId].dossierPrefix}-OPT-${preparedScan?.wasmHex.slice(0, 4).toUpperCase() || 'SCAN'}`;
    const docLabel = scanResult?.detectedDocumentType || preparedScan?.fileName || 'Scanned Document';
    const clarity = scanResult?.clarityScore ?? preparedScan?.optics.overallClarityScore ?? 0;
    const status = scanResult?.passStatus ?? preparedScan?.optics.verdict ?? 'NEEDS_FIX';
    await onSaveToVault({
      id: `vault-ai-scan-${Date.now()}`,
      title: `Pre-Flight Scan — ${docLabel}`,
      category: 'Receipt',
      certId: scanCertId,
      fileName: preparedScan?.fileName || `${refId}_Audit.txt`,
      mimeType: preparedScan?.mimeType || 'text/plain',
      sizeBytes: preparedScan?.preparedBytes || 2400,
      addedAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      verifiedSource: 'GovEase Receipt',
      notes: `Status: ${status} • Clarity ${clarity}%${preparedScan ? ` • WASM-32 ${preparedScan.wasmHex}` : ''}`,
      dataUrl: preparedScan?.dataUrl,
    });
    showVaultToast(`Archived ${refId} scanned document in your Citizen Vault.`);
  };

  const handleArchiveDraftToVault = async () => {
    if (!draftResult) return;
    await onSaveToVault({
      id: `vault-ai-draft-${Date.now()}`,
      title: draftResult.documentTitle,
      category: 'Income & Caste',
      certId: draftCertId,
      fileName: `GovEase_${draftKind}_${Date.now()}.txt`,
      mimeType: 'text/plain',
      sizeBytes: draftResult.bodyText.length * 2,
      addedAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      verifiedSource: 'GovEase Receipt',
      notes: `${draftResult.stampRequirementNote} • ${draftResult.statutoryAuthorityNote}`,
    });
    showVaultToast('Saved print-ready AI statutory draft into your Citizen Vault.');
  };

  const handleCopyDraft = async () => {
    if (!draftResult) return;
    try {
      await navigator.clipboard.writeText(draftResult.bodyText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = draftResult.bodyText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedDraft(true);
    window.setTimeout(() => setCopiedDraft(false), 2500);
  };

  const quickPrompts = [
    `What exact documents am I still missing for ${cert.shortName} and how do I get them fastest?`,
    `Someone outside Gate 2 asked for ₹800 for ${cert.shortName}. What is the legal fee and my exact right?`,
    `Explain ${cert.shortName} eligibility and step-by-step counter flow in simple Hindi.`,
    `Which Central & State schemes can my family unlock with ${cert.shortName}?`,
  ];

  return (
    <div className="flex flex-col w-full">
      {/* Full-Bleed Neural Civic Digital Command Hero */}
      <section className="relative overflow-hidden bg-ashoka-navy text-white">
        <img
          src={GENERATED_IMAGES.bgDigitalIndiaDesk}
          alt="Modern Digital India e-Governance civic intelligence command center"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
        />
        <div className="absolute inset-0 digital-ai-scrim pointer-events-none" />
        <div className="absolute inset-0 digital-neural-grid pointer-events-none opacity-80" />

        <div className="relative z-10 max-w-[1280px] mx-auto px-margin-mobile lg:px-margin py-7 lg:py-9 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-8 space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-400/15 border border-cyan-300/35 text-xs font-bold text-cyan-200 uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-cyan-300 animate-pulse" />
                <span>Integrated Digital Civic Intelligence • Server-Side Multimodal Engine</span>
              </div>
              <h1 className="text-headline-md sm:text-headline-lg font-headline-lg text-white leading-tight">
                GovEase Neural AI Civic Desk
              </h1>
              <p className="text-body-sm sm:text-body-md text-white/85 max-w-2xl leading-relaxed">
                Stream real-time vernacular guidance, audit uploaded document scans with AI Vision OCR before counter submission, plan complex multi-certificate family cases, and auto-draft ₹0 stamp self-declarations.
              </p>
            </div>

            {/* Live Grounded Context Card */}
            <div className="lg:col-span-4 bg-ashoka-navy/70 backdrop-blur-md rounded-2xl p-4 border border-cyan-300/30 shadow-2xl space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold uppercase tracking-wider text-cyan-200">
                  Live Citizen Context
                </span>
                <span className="px-2 py-0.5 rounded-full bg-cyan-400/20 border border-cyan-300/35 text-cyan-100 font-bold text-[11px]">
                  7 Languages
                </span>
              </div>
              <div className="text-sm font-bold text-white truncate">
                {cert.shortName} • Fee ₹{cert.statutoryFee}
              </div>
              <div className="flex items-center justify-between text-xs text-white/80 tabular-nums">
                <span>Dossier Readiness: {contextSnapshot.readinessPercent}%</span>
                <span>{cert.roomCode}</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-emerald-active rounded-full transition-all"
                  style={{ width: `${contextSnapshot.readinessPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* 4-Mode Digital AI Workspace Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'copilot', label: 'Live Streaming Copilot', icon: 'neurology' },
                { id: 'vision-ocr', label: 'AI Vision Document Scanner', icon: 'document_scanner' },
                { id: 'case-planner', label: 'AI Life-Event Case Planner', icon: 'route' },
                { id: 'affidavit', label: 'AI Affidavit & Appeal Drafter', icon: 'edit_document' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={
                    active
                      ? 'px-4 py-2.5 rounded-xl bg-white text-ashoka-navy text-xs sm:text-sm font-extrabold shadow-lg flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer'
                      : 'px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-white border border-white/20 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer'
                  }
                >
                  <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {vaultToast && (
        <div className="max-w-[1280px] w-full mx-auto px-margin-mobile lg:px-margin pt-4">
          <div className="rounded-xl bg-emerald-subtle border border-emerald-active/30 text-emerald-active px-4 py-3 text-sm font-semibold flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">verified</span>
              {vaultToast}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('citizen-vault')}
              className="underline font-bold whitespace-nowrap cursor-pointer"
            >
              Open Citizen Vault →
            </button>
          </div>
        </div>
      )}

      {/* Workspace Content Container */}
      <section className="max-w-[1280px] w-full mx-auto px-margin-mobile lg:px-margin py-7 lg:py-9">
        {/* TAB 1: LIVE STREAMING COPILOT */}
        {activeTab === 'copilot' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Grounded Context & Quick Prompts */}
            <div className="lg:col-span-4 space-y-4">
              <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle shadow-md space-y-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-royal-indigo">
                    Grounded Service Focus
                  </span>
                  <h2 className="text-title-md font-title-md text-primary mt-0.5">
                    Switch Active Certificate Context
                  </h2>
                </div>
                <select
                  aria-label="Active Certificate for AI Context"
                  value={selectedCertId}
                  onChange={(e) => onSelectCert(e.target.value as CertId)}
                  className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-sm font-semibold text-primary focus:outline-none focus:ring-2 focus:ring-royal-indigo/30"
                >
                  {CERT_LIST.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortName} (Fee ₹{c.statutoryFee})
                    </option>
                  ))}
                </select>

                <div className="space-y-2">
                  <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                    One-Tap Digital Prompts
                  </span>
                  {quickPrompts.map((p, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={chatStreaming}
                      onClick={() => void sendChatMessage(p)}
                      className="w-full text-left p-3 rounded-xl bg-surface-container-low hover:bg-royal-indigo/10 border border-border-subtle/70 text-xs font-medium text-primary transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {p}
                    </button>
                  ))}
                </div>

                <div className="pt-2 border-t border-border-subtle grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('smart-document-checklist')}
                    className="py-2 px-3 rounded-xl bg-surface-container-low hover:bg-surface-container text-xs font-bold text-primary cursor-pointer"
                  >
                    Open Checklist
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('welfare-eligibility')}
                    className="py-2 px-3 rounded-xl bg-saffron-subtle hover:bg-secondary-fixed text-xs font-bold text-secondary cursor-pointer"
                  >
                    Welfare Schemes
                  </button>
                </div>
              </div>
            </div>

            {/* Right Live Streaming Chat Console */}
            <div className="lg:col-span-8 bg-surface-card rounded-2xl border border-border-subtle shadow-xl overflow-hidden flex flex-col">
              <div className="bg-gradient-to-r from-ashoka-navy via-royal-indigo to-peacock-teal text-white px-5 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
                    <span className="material-symbols-outlined text-cyan-200 text-[22px]">
                      neurology
                    </span>
                  </div>
                  <div>
                    <div className="font-bold text-sm sm:text-base">
                      GovEase Digital Civic Copilot
                    </div>
                    <div className="text-xs text-cyan-100">
                      Real-time streaming • Context synced with {cert.shortName}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setChatError(null);
                    setChatMessages([
                      {
                        id: `reset-${Date.now()}`,
                        role: 'model',
                        text: `Fresh session ready for ${cert.shortName}. Ask about eligibility, missing documents, officer counters, or statutory fees.`,
                        timestamp: nowShortTime(),
                      },
                    ]);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold text-white cursor-pointer"
                >
                  New Session
                </button>
              </div>

              <div
                ref={chatScrollRef}
                className="p-5 space-y-4 min-h-[380px] max-h-[500px] overflow-y-auto bg-surface-container-low/40"
              >
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl p-4 text-sm leading-relaxed whitespace-pre-line shadow-sm ${
                        msg.role === 'user'
                          ? 'bg-ashoka-navy text-white rounded-tr-none'
                          : 'bg-surface-card text-on-surface border border-border-subtle rounded-tl-none'
                      }`}
                    >
                      {msg.text || (
                        <span className="inline-flex items-center gap-2 text-on-surface-variant">
                          <span className="w-2 h-2 rounded-full bg-cyan-500 animate-ping" />
                          Streaming digital civic analysis...
                        </span>
                      )}
                      <span
                        className={`block text-[10px] mt-2 text-right tabular-nums ${
                          msg.role === 'user' ? 'text-white/70' : 'text-on-surface-variant'
                        }`}
                      >
                        {msg.timestamp}
                      </span>
                    </div>
                  </div>
                ))}
                {chatError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-error-container/60 border border-error/30 text-error text-xs font-semibold flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                      <span className="break-words">{chatError}</span>
                    </div>
                    {lastFailedPrompt && (
                      <button
                        type="button"
                        onClick={() => void sendChatMessage(lastFailedPrompt)}
                        className="px-3 py-1.5 rounded-lg bg-error text-white text-xs font-bold shrink-0 hover:opacity-90 cursor-pointer"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendChatMessage(chatInput);
                }}
                className="p-4 bg-surface-card border-t border-border-subtle flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask in English, Hindi, Tamil, or Marathi (e.g., 'What if officer rejects my self-declaration?')"
                  className="flex-1 h-12 px-4 rounded-xl bg-surface-container-low text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-royal-indigo/30"
                />
                {chatStreaming ? (
                  <button
                    type="button"
                    onClick={handleStopStreaming}
                    className="h-12 px-5 rounded-xl bg-error hover:opacity-90 text-white text-sm font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">stop_circle</span>
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!chatInput.trim()}
                    className="h-12 px-5 rounded-xl bg-gradient-to-r from-ashoka-navy to-royal-indigo hover:brightness-110 disabled:opacity-50 text-white text-sm font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <span>Ask AI</span>
                    <span className="material-symbols-outlined text-[18px]">send</span>
                  </button>
                )}
              </form>
            </div>
          </div>
        )}

        {/* TAB 2: AI VISION & OPTICAL DOCUMENT SCANNER */}
        {activeTab === 'vision-ocr' && (
          <div
            data-testid="vision-document-scanner"
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
          >
            <div className="lg:col-span-5 bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-sm space-y-4">
              <div>
                <span className="text-xs font-mono font-medium text-secondary">
                  On-Device Optical Inspection + Gemini Multimodal Vision OCR
                </span>
                <h2 className="font-editorial text-headline-sm font-semibold text-primary mt-0.5">
                  Scan or Upload Document for Pre-Flight Audit
                </h2>
                <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                  Measures focus sharpness, exposure, ink contrast, resolution, and WASM-32 file
                  integrity instantaneously on your device, then inspects statutory fields via
                  multimodal Vision OCR.
                </p>
              </div>

              <div>
                <label
                  htmlFor="vision-scan-cert-select"
                  className="block text-xs font-semibold text-primary mb-1.5"
                >
                  Target Certificate Service
                </label>
                <select
                  id="vision-scan-cert-select"
                  value={scanCertId}
                  onChange={(e) => setScanCertId(e.target.value as CertId)}
                  className="w-full h-11 px-3 rounded-lg bg-surface border border-border-subtle text-sm font-medium text-primary"
                >
                  {CERT_LIST.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortName} (SLA {c.slaDays})
                    </option>
                  ))}
                </select>
              </div>

              <input
                ref={fileInputRef}
                data-testid="vision-scanner-file-input"
                type="file"
                accept="image/*,application/pdf"
                onChange={handleUploadForVision}
                className="sr-only"
              />
              <input
                ref={mobileCameraInputRef}
                data-testid="vision-scanner-mobile-camera-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleUploadForVision}
                className="sr-only"
              />

              {/* Interactive Drag-and-Drop + Camera + Sample Zone */}
              <div
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingFile(true);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingFile(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingFile(false);
                }}
                onDrop={handleDropForVision}
                className={`rounded-2xl border-2 border-dashed p-5 text-center space-y-3 transition-colors ${
                  isDraggingFile
                    ? 'border-secondary bg-saffron-subtle/60'
                    : 'border-border-subtle bg-surface hover:border-ashoka-navy/35'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-ashoka-navy text-marigold-gold mx-auto flex items-center justify-center">
                  <span className="material-symbols-outlined text-[24px]">
                    document_scanner
                  </span>
                </div>
                <div className="text-sm font-semibold text-primary">
                  {isDraggingFile
                    ? 'Release file to start instant optical & OCR scan'
                    : 'Drag & drop a photo or PDF here (JPG, PNG, WebP, PDF)'}
                </div>
                <p className="text-[11px] text-on-surface-variant">
                  Large phone photos are automatically optimized for crisp, fast OCR scanning.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-lg bg-ashoka-navy hover:bg-primary text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">upload_file</span>
                    <span>Upload File</span>
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() => mobileCameraInputRef.current?.click()}
                    className="sm:hidden px-3.5 py-2 rounded-lg bg-surface-card hover:bg-surface-container text-primary border border-border-subtle text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">add_a_photo</span>
                    <span>Phone Camera</span>
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    onClick={() => (cameraOpen ? stopCameraStream() : void handleOpenCamera())}
                    className="px-3.5 py-2 rounded-lg bg-surface-card hover:bg-surface-container text-primary border border-border-subtle text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                    <span>{cameraOpen ? 'Close Camera' : 'Live Camera'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={scanning}
                    data-testid="run-sample-vision-scan-btn"
                    onClick={() => void handleSampleVisionScan()}
                    className="px-3.5 py-2 rounded-lg bg-saffron-subtle hover:bg-secondary-fixed text-secondary text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">auto_fix_high</span>
                    <span>Scan Sample Form</span>
                  </button>
                </div>
              </div>

              {cameraError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-saffron-subtle/70 border border-secondary/30 text-xs text-primary flex flex-wrap items-center justify-between gap-2"
                >
                  <span>{cameraError}</span>
                  <button
                    type="button"
                    onClick={() => mobileCameraInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-ashoka-navy text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Open Phone Camera
                  </button>
                </div>
              )}

              {cameraOpen && (
                <div className="rounded-xl overflow-hidden border border-ashoka-navy bg-ashoka-navy text-white space-y-2 p-3">
                  <video
                    ref={cameraVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full max-h-56 object-cover rounded-lg bg-black"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-white/75">
                      Align all 4 corners in bright light
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={stopCameraStream}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCaptureCameraFrame()}
                        className="px-3.5 py-1.5 rounded-lg bg-secondary hover:opacity-95 text-white text-xs font-semibold cursor-pointer"
                      >
                        Capture &amp; Scan
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {preparedScan && (
                <div className="space-y-2 pt-1">
                  <div className="text-xs font-semibold text-on-surface-variant flex items-center justify-between gap-2">
                    <span className="truncate text-primary">{preparedScan.fileName}</span>
                    <span className="font-mono text-[11px] text-emerald-active shrink-0">
                      {formatBytes(preparedScan.preparedBytes)}
                      {preparedScan.wasCompressed ? ' · Optimized' : ''}
                    </span>
                  </div>
                  {preparedScan.isPdf ? (
                    <div
                      data-testid="pdf-scan-preview"
                      className="rounded-xl border border-border-subtle bg-surface p-4 flex items-center gap-3"
                    >
                      <div className="w-11 h-11 rounded-lg bg-error-container/60 text-error flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[24px]">
                          picture_as_pdf
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-primary truncate">
                          {preparedScan.fileName}
                        </div>
                        <div className="text-[11px] font-mono text-on-surface-variant">
                          PDF Document · WASM-32: {preparedScan.wasmHex}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <img
                      src={preparedScan.dataUrl}
                      alt="Document uploaded for optical and AI Vision OCR pre-flight audit"
                      className="w-full max-h-56 object-contain rounded-xl border border-border-subtle bg-white p-1"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-sm min-h-[380px] space-y-5">
              {!preparedScan && !scanning && !scanError && (
                <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center space-y-3 text-on-surface-variant">
                  <span className="material-symbols-outlined text-[44px] text-ashoka-navy/35">
                    verified_user
                  </span>
                  <div className="font-editorial text-title-lg font-semibold text-primary">
                    Ready for Instant Document Diagnostics &amp; OCR
                  </div>
                  <p className="text-xs max-w-md leading-relaxed">
                    Drag and drop a photo or PDF, open your device camera, or click{' '}
                    <strong>Scan Sample Form</strong> to run real focus, lighting, contrast,
                    WASM-32 integrity, and Gemini Vision OCR checks.
                  </p>
                </div>
              )}

              {/* Layer 1: Immediate Real On-Device Optical & Integrity Pre-Check */}
              {preparedScan && (
                <div
                  data-testid="local-optical-audit"
                  className="rounded-xl bg-surface border border-border-subtle p-4 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border-subtle">
                    <div>
                      <span className="text-[11px] font-mono text-secondary font-medium block">
                        Layer 1 · On-Device Optical &amp; Integrity Pre-Check
                      </span>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className={`text-xs font-bold ${
                            preparedScan.optics.verdict === 'PASS'
                              ? 'text-emerald-active'
                              : preparedScan.optics.verdict === 'REJECT_RISK'
                                ? 'text-error'
                                : 'text-secondary'
                          }`}
                        >
                          {preparedScan.optics.verdict === 'PASS'
                            ? '✓ Optical Quality Passed'
                            : preparedScan.optics.verdict === 'REJECT_RISK'
                              ? '⚠ Optical Rejection Risk'
                              : 'Needs Lighting / Focus Adjustment'}
                        </span>
                        <span className="text-[11px] font-mono text-on-surface-variant tabular-nums">
                          WASM-32: {preparedScan.wasmHex}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="font-mono text-xl font-bold text-primary tabular-nums">
                        {preparedScan.optics.overallClarityScore}%
                      </span>
                      <span className="block text-[10px] text-on-surface-variant">
                        Optical Clarity
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="p-2.5 rounded-lg bg-surface-card border border-border-subtle">
                      <span className="block font-mono text-sm font-bold text-primary tabular-nums">
                        {preparedScan.optics.sharpnessScore}%
                      </span>
                      <span className="text-[10px] text-on-surface-variant">Focus Sharpness</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-surface-card border border-border-subtle">
                      <span className="block font-mono text-sm font-bold text-primary tabular-nums">
                        {preparedScan.optics.brightnessScore}%
                      </span>
                      <span className="text-[10px] text-on-surface-variant">Lighting</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-surface-card border border-border-subtle">
                      <span className="block font-mono text-sm font-bold text-primary tabular-nums">
                        {preparedScan.optics.contrastScore}%
                      </span>
                      <span className="text-[10px] text-on-surface-variant">Ink Contrast</span>
                    </div>
                  </div>

                  <p className="text-xs text-primary leading-relaxed">
                    {preparedScan.optics.summary}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {preparedScan.optics.passedChecks.length > 0 && (
                      <ul className="space-y-1 text-on-surface">
                        {preparedScan.optics.passedChecks.map((pt, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="material-symbols-outlined text-emerald-active text-[15px] shrink-0 mt-0.5">
                              check_circle
                            </span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {preparedScan.optics.issues.length > 0 && (
                      <ul className="space-y-1 text-on-surface">
                        {preparedScan.optics.issues.map((pt, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="material-symbols-outlined text-secondary text-[15px] shrink-0 mt-0.5">
                              warning
                            </span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* Layer 2: Gemini Vision OCR Statutory Extraction */}
              {scanning && (
                <div className="rounded-xl bg-surface border border-border-subtle p-6 flex items-center gap-3.5">
                  <span className="material-symbols-outlined text-secondary text-[32px] animate-spin shrink-0">
                    progress_activity
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-primary">
                      Running Layer 2: Multimodal AI OCR &amp; Statutory Field Audit...
                    </div>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Reading fields, signature zones, and {CERTIFICATES[scanCertId].shortName}{' '}
                      counter compliance rules.
                    </p>
                  </div>
                </div>
              )}

              {!scanning && scanError && (
                <div
                  role="alert"
                  data-testid="vision-ocr-error-banner"
                  className="p-4 rounded-xl bg-error-container/45 border border-error/25 text-xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2 text-error">
                      <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                      <div>
                        <div className="font-bold">AI Vision OCR Unavailable</div>
                        <p className="text-primary mt-0.5 leading-relaxed">{scanError}</p>
                      </div>
                    </div>
                    {preparedScan && (
                      <button
                        type="button"
                        onClick={() => void executePreparedVisionAudit(preparedScan)}
                        className="px-3 py-1.5 rounded-lg bg-ashoka-navy text-white text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        Retry AI OCR
                      </button>
                    )}
                  </div>
                </div>
              )}

              {!scanning && scanResult && (
                <div
                  data-testid="vision-ocr-ai-result"
                  className="space-y-4 pt-1 border-t border-border-subtle"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pt-3">
                    <div>
                      <span className="text-[11px] font-mono text-secondary font-medium block">
                        Layer 2 · AI Multimodal Vision OCR Audit · Ref {scanResult.dossierRef}
                      </span>
                      <div className="flex items-center gap-2 mt-1">
                        <span
                          className={`text-xs font-bold ${
                            scanResult.passStatus === 'PASS'
                              ? 'text-emerald-active'
                              : scanResult.passStatus === 'REJECT_RISK'
                                ? 'text-error'
                                : 'text-secondary'
                          }`}
                        >
                          {scanResult.passStatus === 'PASS'
                            ? '✓ Counter-Ready Pass'
                            : scanResult.passStatus === 'REJECT_RISK'
                              ? '⚠ High Rejection Risk'
                              : 'Needs Minor Fix'}
                        </span>
                        <span className="text-border-subtle">·</span>
                        <h3 className="font-editorial text-title-md font-semibold text-primary">
                          {scanResult.detectedDocumentType}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="px-3 py-1.5 rounded-lg bg-surface border border-border-subtle text-center">
                        <span className="block font-mono text-base font-bold text-primary tabular-nums">
                          {scanResult.clarityScore}%
                        </span>
                        <span className="text-[10px] text-on-surface-variant">AI Clarity</span>
                      </div>
                      <div className="px-3 py-1.5 rounded-lg bg-emerald-subtle/70 text-center">
                        <span className="block font-mono text-base font-bold text-emerald-active tabular-nums">
                          {scanResult.approvalProbability}%
                        </span>
                        <span className="text-[10px] text-emerald-active font-semibold">
                          1st-Trip Odds
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-primary bg-surface p-3.5 rounded-xl border border-border-subtle leading-relaxed">
                    {scanResult.officerReadySummary}
                  </p>

                  {scanResult.extractedFields.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-primary mb-2">
                        Extracted Structured Fields
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {scanResult.extractedFields.map((f, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-lg bg-surface border border-border-subtle"
                          >
                            <span className="block text-[10px] text-on-surface-variant">
                              {f.label}
                            </span>
                            <span className="text-xs font-semibold text-primary break-words">
                              {f.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-semibold text-emerald-active">Checks Passed</h4>
                      <ul className="space-y-1 text-xs text-on-surface">
                        {scanResult.checksPassed.map((pt, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="material-symbols-outlined text-emerald-active text-[15px] shrink-0 mt-0.5">
                              check_circle
                            </span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-1.5">
                      <h4 className="text-xs font-semibold text-secondary">
                        Rejection Pitfalls &amp; Fixes
                      </h4>
                      <ul className="space-y-1 text-xs text-on-surface">
                        {scanResult.rejectionRisks.length === 0 ? (
                          <li className="text-emerald-active font-semibold">
                            No critical counter rejection issues detected.
                          </li>
                        ) : (
                          scanResult.rejectionRisks.map((pt, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="material-symbols-outlined text-secondary text-[15px] shrink-0 mt-0.5">
                                warning
                              </span>
                              <span>{pt}</span>
                            </li>
                          ))
                        )}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {(preparedScan || scanResult) && !scanning && (
                <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-border-subtle">
                  <button
                    type="button"
                    onClick={() => void handleArchiveScanToVault()}
                    className="px-4 py-2.5 rounded-lg bg-ashoka-navy hover:bg-primary text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">folder_managed</span>
                    <span>Save Scanned Doc to Citizen Vault</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenApplyModal}
                    className="px-4 py-2.5 rounded-lg bg-emerald-active hover:opacity-95 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      confirmation_number
                    </span>
                    <span>Proceed to ₹{CERTIFICATES[scanCertId].statutoryFee} e-Token</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: AI LIFE-EVENT CASE PLANNER */}
        {activeTab === 'case-planner' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-md space-y-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-royal-indigo">
                  Natural-Language Case Router
                </span>
                <h2 className="text-title-lg font-title-lg text-primary mt-0.5">
                  Describe Your Family&apos;s Situation
                </h2>
                <p className="text-xs text-on-surface-variant mt-1">
                  Tell GovEase AI what happened in plain English or Hindi. We map it to exact Tehsil certificates, welfare benefits, and total statutory fees.
                </p>
              </div>

              <textarea
                rows={4}
                value={situationText}
                onChange={(e) => setSituationText(e.target.value)}
                placeholder="Describe your family or student situation..."
                className="w-full p-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-royal-indigo/30"
              />

              <button
                type="button"
                disabled={planning || situationText.trim().length < 6}
                onClick={() => void handleRunCasePlanner()}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-ashoka-navy to-royal-indigo hover:brightness-110 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {planning ? 'progress_activity' : 'route'}
                </span>
                <span>{planning ? 'Building Civic Execution Plan...' : 'Generate Digital Action Plan'}</span>
              </button>

              <div className="space-y-2 pt-2 border-t border-border-subtle">
                <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  Sample Real-Life Citizen Cases
                </span>
                {CASE_PRESETS.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSituationText(preset);
                      void handleRunCasePlanner(preset);
                    }}
                    className="w-full text-left p-2.5 rounded-xl bg-surface-container-low hover:bg-royal-indigo/10 text-xs text-primary transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-lg min-h-[380px]">
              {planning && (
                <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center space-y-3">
                  <span className="material-symbols-outlined text-royal-indigo text-[42px] animate-spin">
                    progress_activity
                  </span>
                  <div className="text-title-md font-bold text-primary">
                    Mapping Certificates, Schemes &amp; Fee Caps...
                  </div>
                </div>
              )}

              {!planning && planError && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-error-container/60 border border-error/30 text-error text-sm font-semibold"
                >
                  {planError}
                </div>
              )}

              {!planning && !planError && !casePlan && (
                <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center space-y-2 text-on-surface-variant">
                  <span className="material-symbols-outlined text-[46px] text-royal-indigo/40">
                    hub
                  </span>
                  <div className="text-title-md font-bold text-primary">
                    Multi-Certificate &amp; Welfare Roadmap
                  </div>
                  <p className="text-xs max-w-md">
                    Click &ldquo;Generate Digital Action Plan&rdquo; or pick any sample life event on the left to get an instant unified certificate + scheme execution path.
                  </p>
                </div>
              )}

              {!planning && casePlan && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-border-subtle">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-active">
                        AI Verified Civic Roadmap
                      </span>
                      <h3 className="text-title-lg font-title-lg text-primary mt-0.5">
                        {casePlan.caseHeadline}
                      </h3>
                    </div>
                    <div className="px-4 py-2 rounded-xl bg-emerald-subtle text-right">
                      <span className="block text-[10px] font-bold uppercase text-emerald-active">
                        Total Statutory Fee
                      </span>
                      <strong className="text-xl font-extrabold text-emerald-active tabular-nums">
                        ₹{casePlan.estimatedTotalStatutoryFeeInr} ONLY
                      </strong>
                    </div>
                  </div>

                  <p className="text-sm text-on-surface leading-relaxed">
                    {casePlan.summaryAdvice}
                  </p>

                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-royal-indigo mb-2">
                      Recommended Certificates (Click to Open Immediately)
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {casePlan.recommendedCertIds.map((cid) => {
                        const c = CERTIFICATES[cid];
                        return (
                          <button
                            key={cid}
                            type="button"
                            onClick={() => {
                              onSelectCert(cid);
                              onNavigate('find-certificates');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-surface-container-low hover:bg-ashoka-navy hover:text-white border border-border-subtle text-xs font-bold text-primary flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              {c.icon}
                            </span>
                            <span>{c.shortName}</span>
                            <span className="opacity-75 tabular-nums">₹{c.statutoryFee}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {casePlan.recommendedSchemeIds.length > 0 && (
                    <div>
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-secondary mb-2">
                        Matched Welfare Schemes Unlocked
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {casePlan.recommendedSchemeIds.map((sid) => {
                          const scheme = WELFARE_SCHEMES.find((s) => s.id === sid);
                          if (!scheme) return null;
                          return (
                            <button
                              key={sid}
                              type="button"
                              onClick={() => onNavigate('welfare-eligibility')}
                              className="text-left p-3 rounded-xl bg-saffron-subtle/70 hover:bg-saffron-subtle border border-marigold-gold/30 transition-colors cursor-pointer"
                            >
                              <div className="text-xs font-extrabold text-primary">
                                {scheme.name}
                              </div>
                              <div className="text-[11px] font-semibold text-secondary mt-0.5">
                                {scheme.benefitHeadline}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {casePlan.stepByStepPlan.length > 0 && (
                    <div>
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary mb-2">
                        Recommended One-Trip Sequence
                      </h4>
                      <ol className="space-y-2 text-xs text-on-surface">
                        {casePlan.stepByStepPlan.map((step, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <span className="w-5 h-5 rounded-full bg-ashoka-navy text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                              {i + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  <div className="p-3.5 rounded-xl bg-emerald-subtle/60 border border-emerald-active/25 text-xs text-primary flex items-start gap-2">
                    <span className="material-symbols-outlined text-emerald-active text-[18px] shrink-0">
                      shield
                    </span>
                    <span>
                      <strong>Zero-Tout Shield:</strong> {casePlan.antiBriberyTip}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: AI AFFIDAVIT & STATUTORY DRAFTING */}
        {activeTab === 'affidavit' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleGenerateDraft}
              className="lg:col-span-5 bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-md space-y-4"
            >
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                  ₹0 Notary Fee Reform Generator
                </span>
                <h2 className="text-title-lg font-title-lg text-primary mt-0.5">
                  AI Self-Declaration &amp; Appeal Drafter
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'self-declaration', label: 'Self-Declaration' },
                    { id: 'income-affidavit', label: 'Income Affidavit' },
                    { id: 'sla-appeal', label: 'SLA Delay Notice' },
                    { id: 'rti-status', label: 'RTI Status Query' },
                  ] as const
                ).map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setDraftKind(k.id)}
                    className={
                      draftKind === k.id
                        ? 'py-2 px-3 rounded-xl bg-ashoka-navy text-white text-xs font-bold cursor-pointer'
                        : 'py-2 px-3 rounded-xl bg-surface-container-low hover:bg-surface-container text-primary text-xs font-semibold cursor-pointer'
                    }
                  >
                    {k.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-primary mb-1">
                  Certificate Service
                </label>
                <select
                  value={draftCertId}
                  onChange={(e) => setDraftCertId(e.target.value as CertId)}
                  className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold text-primary"
                >
                  {CERT_LIST.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-primary mb-1">
                    Applicant Name
                  </label>
                  <input
                    type="text"
                    required
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-primary mb-1">
                    Father / Guardian
                  </label>
                  <input
                    type="text"
                    required
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-primary mb-1">
                  Residential Address &amp; Tehsil
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-primary mb-1">
                  Facts / Income / Delay Details
                </label>
                <textarea
                  rows={3}
                  value={extraDetails}
                  onChange={(e) => setExtraDetails(e.target.value)}
                  className="w-full p-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface"
                />
              </div>

              <button
                type="submit"
                disabled={drafting}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-saffron-accent to-marigold-gold hover:brightness-105 disabled:opacity-50 text-ashoka-navy text-sm font-extrabold flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {drafting ? 'progress_activity' : 'edit_document'}
                </span>
                <span>{drafting ? 'Drafting Statutory Document...' : 'Generate Official Draft'}</span>
              </button>
            </form>

            <div className="lg:col-span-7 bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-lg min-h-[420px]">
              {drafting && (
                <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center space-y-3">
                  <span className="material-symbols-outlined text-saffron-accent text-[42px] animate-spin">
                    progress_activity
                  </span>
                  <div className="text-title-md font-bold text-primary">
                    Composing Print-Ready Indian Statutory Format...
                  </div>
                </div>
              )}

              {!drafting && draftError && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-error-container/60 border border-error/30 text-error text-sm font-semibold"
                >
                  {draftError}
                </div>
              )}

              {!drafting && !draftError && !draftResult && (
                <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center space-y-2 text-on-surface-variant">
                  <span className="material-symbols-outlined text-[46px] text-saffron-accent/50">
                    description
                  </span>
                  <div className="text-title-md font-bold text-primary">
                    Print-Ready Statutory Document Preview
                  </div>
                  <p className="text-xs max-w-md">
                    Fill the fields on the left and click &ldquo;Generate Official Draft&rdquo; to produce a counter-compliant Self-Declaration, Income Affidavit, SLA Delay Appeal, or RTI query.
                  </p>
                </div>
              )}

              {!drafting && draftResult && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-border-subtle">
                    <div>
                      <span className="text-[11px] font-bold text-emerald-active uppercase tracking-wider">
                        {draftResult.stampRequirementNote}
                      </span>
                      <h3 className="text-title-md font-bold text-primary mt-0.5">
                        {draftResult.documentTitle}
                      </h3>
                      <p className="text-xs text-on-surface-variant">
                        {draftResult.statutoryAuthorityNote}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyDraft()}
                        className="px-3 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-xs font-bold text-primary flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">
                          {copiedDraft ? 'done' : 'content_copy'}
                        </span>
                        <span>{copiedDraft ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleArchiveDraftToVault()}
                        className="px-3 py-2 rounded-xl bg-royal-indigo hover:bg-ashoka-navy text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">
                          folder_managed
                        </span>
                        <span>Archive in Vault</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-3 py-2 rounded-xl bg-ashoka-navy text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">print</span>
                        <span>Print A4</span>
                      </button>
                    </div>
                  </div>

                  <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm leading-relaxed text-on-surface bg-surface-container-low/70 p-5 rounded-xl border border-border-subtle max-h-[380px] overflow-y-auto">
                    {draftResult.bodyText}
                  </pre>

                  {draftResult.submissionChecklist.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-emerald-subtle/50 border border-emerald-active/20 space-y-1.5">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-active">
                        Pre-Submission Checklist
                      </div>
                      <ul className="space-y-1 text-xs text-primary">
                        {draftResult.submissionChecklist.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <span className="material-symbols-outlined text-emerald-active text-[15px] shrink-0 mt-0.5">
                              check_circle
                            </span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
