import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BHUBANESWAR_OFFICES } from '../data/bhubaneswarOffices';
import {
  CERT_LIST,
  CERTIFICATES,
  GENERATED_IMAGES,
  LIFE_EVENTS,
  OFFICERS,
  STITCH_ASSETS,
  TRANSLATIONS,
  WELFARE_SCHEMES,
} from '../data/goveaseData';
import {
  BadgeTone,
  BhubaneswarOffice,
  CertId,
  LanguageCode,
  LifeEventId,
  NavPath,
  TrackedApplication,
  UiLayoutMode,
  UiThemeLayer,
} from '../types';
import {
  filterCertificates,
  getOfficesForCertificate,
} from '../utils/goveaseLogic';
import {
  CitizenLearningProfile,
  InferredCitizenIntelligence,
} from '../utils/adaptiveLearning';
import {
  computeNextBestAction,
  detectCitizenIntent,
  getCompanionRecommendations,
  predictApprovalReadiness,
} from '../utils/civicIntelligence';
import {
  analyzeAndNormalizeImageDataUrl,
  prepareFileForScan,
  PreparedScanDocument,
} from '../utils/documentScanner';
import {
  AnimatedNumber,
  ConfettiBurst,
  HeroGuidingArrow,
  InteractiveTiltCard,
  ScrollReveal,
} from './MotionPrimitives';

interface CertificateHubProps {
  selectedCertId: CertId;
  onSelectCert: (certId: CertId) => void;
  checkedDocs: Record<string, boolean>;
  onToggleDoc: (docId: string) => void;
  language: LanguageCode;
  isArrived: boolean;
  onToggleArrived: () => void;
  themeLayer: UiThemeLayer;
  layoutMode: UiLayoutMode;
  onChangeTheme: (theme: UiThemeLayer) => void;
  onChangeLayout: (mode: UiLayoutMode) => void;
  vaultDocsCount: number;
  bookmarksCount: number;
  applicationsCount: number;
  applications: TrackedApplication[];
  activeOfficeId: string;
  onSelectActiveOffice: (officeId: string) => void;
  onLocateOfficeOnMap: (office: BhubaneswarOffice) => void;
  learningProfile: CitizenLearningProfile;
  citizenIntelligence: InferredCitizenIntelligence;
  onOpenCommandPalette: () => void;
  onOpenPitchModal: () => void;
  onOpenTourModal: () => void;
  onOpenApplyModal: () => void;
  onOpenVoiceSearch: () => void;
  onOpenShareModal: (shareText: string) => void;
  onOpenSos: () => void;
  onNavigate: (path: NavPath) => void;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  emerald: 'text-emerald-active bg-emerald-subtle',
  saffron: 'text-saffron-accent bg-saffron-subtle',
  neutral: 'text-on-surface-variant bg-surface',
  error: 'text-error bg-error-container/40',
  indigo: 'text-royal-indigo bg-royal-indigo/10',
  teal: 'text-peacock-teal bg-peacock-teal/10',
};

const POPULAR_CERT_IDS: CertId[] = [
  'caste',
  'income',
  'mutation',
  'domicile',
  'birth-death',
];

export const CertificateHub: React.FC<CertificateHubProps> = ({
  selectedCertId,
  onSelectCert,
  checkedDocs,
  onToggleDoc,
  language,
  isArrived,
  onToggleArrived,
  themeLayer,
  layoutMode,
  onChangeTheme,
  onChangeLayout,
  vaultDocsCount,
  bookmarksCount,
  applicationsCount,
  applications,
  activeOfficeId,
  onSelectActiveOffice,
  onLocateOfficeOnMap,
  learningProfile,
  citizenIntelligence,
  onOpenCommandPalette,
  onOpenPitchModal,
  onOpenTourModal,
  onOpenApplyModal,
  onOpenVoiceSearch,
  onOpenShareModal,
  onOpenSos,
  onNavigate,
}) => {
  const cert = CERTIFICATES[selectedCertId];
  const officer = OFFICERS.find((o) => o.id === cert.officerId) ?? OFFICERS[0];
  const t = TRANSLATIONS[language];
  const linkedBbsrOffices = useMemo(
    () => getOfficesForCertificate(BHUBANESWAR_OFFICES, selectedCertId),
    [selectedCertId]
  );

  const [searchInput, setSearchInput] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeLifeEvent, setActiveLifeEvent] = useState<LifeEventId>('all');

  // Live officer sync state
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'synced'>('idle');
  const [lastSyncTime, setLastSyncTime] = useState<string>('');

  // Schematic map quick highlight
  const [hoveredRoom, setHoveredRoom] = useState<string | null>(null);

  // WhatsApp direct scanner state (real pixel-level optical + WASM-32 integrity analysis)
  const [simStep, setSimStep] = useState<'idle' | 'uploading' | 'done' | 'error'>('idle');
  const [uploadedFileName, setUploadedFileName] = useState('Document_Aadhaar_Scan.jpg');
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [preparedScan, setPreparedScan] = useState<PreparedScanDocument | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Photo fallback
  const [photoError, setPhotoError] = useState(false);

  // Copy toast state
  const [copied, setCopied] = useState(false);

  const displayedSearch = searchInput !== null ? searchInput : '';

  const filteredCerts = useMemo(
    () => filterCertificates(CERT_LIST, 'all', searchInput ?? ''),
    [searchInput]
  );

  const visibleEventCerts = useMemo(
    () => filterCertificates(CERT_LIST, activeLifeEvent, ''),
    [activeLifeEvent]
  );

  const popularCerts = useMemo(() => {
    const ids =
      citizenIntelligence.personalizedQuickStartIds.length > 0
        ? citizenIntelligence.personalizedQuickStartIds
        : POPULAR_CERT_IDS;
    return ids.map((id) => CERTIFICATES[id]).filter(Boolean);
  }, [citizenIntelligence.personalizedQuickStartIds]);

  const smartIntents = useMemo(
    () => detectCitizenIntent(searchInput ?? '', CERT_LIST, WELFARE_SCHEMES),
    [searchInput]
  );

  const approvalPrediction = useMemo(
    () => predictApprovalReadiness({ cert, checkedDocs, officer }),
    [cert, checkedDocs, officer]
  );

  const nextBestAction = useMemo(
    () =>
      computeNextBestAction({
        cert,
        checkedDocs,
        officer,
        isArrived,
        applications,
      }),
    [cert, checkedDocs, officer, isArrived, applications]
  );

  const companionRecs = useMemo(
    () =>
      getCompanionRecommendations({
        selectedCert: cert,
        allCerts: CERT_LIST,
        allSchemes: WELFARE_SCHEMES,
      }),
    [cert]
  );

  // Readiness progress calculation
  const totalDocs = cert.documents.length;
  const checkedCount = cert.documents.filter((d) => checkedDocs[d.id]).length;
  const percent = totalDocs > 0 ? Math.round((checkedCount / totalDocs) * 100) : 0;
  const circumference = 2 * Math.PI * 20; // 125.66
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  // Trigger a tasteful tricolor celebratory burst when reaching 100% readiness
  const [confettiKey, setConfettiKey] = useState(0);
  const prevPercentRef = useRef(percent);
  const prevCertRef = useRef(selectedCertId);
  useEffect(() => {
    const sameCert = prevCertRef.current === selectedCertId;
    if (sameCert && prevPercentRef.current < 100 && percent === 100) {
      setConfettiKey((k) => k + 1);
    }
    prevPercentRef.current = percent;
    prevCertRef.current = selectedCertId;
  }, [percent, selectedCertId]);

  const savingsAmount = cert.typicalToutFee - cert.statutoryFee;
  const shareMessage = `📢 "Hey! Saved ₹${savingsAmount} at Bhopal Sadar Tehsil today using GovEase. Got my ${cert.shortName} in 1 trip without any middleman or bribe. Official fee is only ₹${cert.statutoryFee}! Check the room map and documents checklist here before you go: ${cert.shareLink}"`;

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectCertificate = (id: CertId) => {
    onSelectCert(id);
    setSearchInput(null);
    setDropdownOpen(false);
    setSyncState('idle');
  };

  const handleRefreshDesk = () => {
    setSyncState('syncing');
    window.setTimeout(() => {
      const now = new Date();
      setLastSyncTime(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
      setSyncState('synced');
    }, 700);
  };

  const buildSampleDocumentDataUrl = (): string => {
    const canvas = document.createElement('canvas');
    canvas.width = 860;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#fffdf9';
    ctx.fillRect(0, 0, 860, 540);
    ctx.strokeStyle = '#0C1424';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 820, 500);
    ctx.fillStyle = '#0C1424';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`SELF-DECLARATION · ${cert.shortName.toUpperCase()}`, 44, 78);
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('GovEase Citizen Pre-Flight Sample · e-District Ready', 44, 112);
    ctx.strokeStyle = '#E7E1D6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(44, 134);
    ctx.lineTo(816, 134);
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.font = '18px sans-serif';
    ctx.fillText('Applicant: Sunita Meena   |   Ward 14, Bhubaneswar (Khordha)', 44, 180);
    ctx.fillText('Aadhaar Reference: XXXX-XXXX-4912   |   Mobile OTP Linked', 44, 222);
    ctx.fillText(`Statutory Counter Fee: Rs. ${cert.statutoryFee}   |   SLA: ${cert.slaDays}`, 44, 264);
    ctx.fillText('Declaration: All particulars furnished above are true and self-attested.', 44, 306);
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(580, 396, 220, 82);
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('SELF-ATTESTED', 622, 424);
    ctx.fillStyle = '#0C1424';
    ctx.font = 'italic 20px serif';
    ctx.fillText('Sunita Meena', 622, 456);
    return canvas.toDataURL('image/jpeg', 0.92);
  };

  const triggerScanSimulation = async (fileName?: string, previewUrl?: string | null) => {
    const targetName = fileName || `${cert.dossierPrefix}_Sample_Declaration.jpg`;
    setUploadedFileName(targetName);
    setScanError(null);
    setSimStep('uploading');
    try {
      const sourceDataUrl = previewUrl || buildSampleDocumentDataUrl();
      const prepared = await analyzeAndNormalizeImageDataUrl(sourceDataUrl, targetName);
      setPreparedScan(prepared);
      setUploadedPreview(prepared.isPdf ? null : prepared.dataUrl);
      setSimStep('done');
    } catch (err) {
      setPreparedScan(null);
      setScanError(
        err instanceof Error ? err.message : 'Unable to inspect this document scan.'
      );
      setSimStep('error');
    }
  };

  const handleLocalFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadedFileName(file.name);
    setScanError(null);
    setSimStep('uploading');
    try {
      const prepared = await prepareFileForScan(file);
      setPreparedScan(prepared);
      setUploadedPreview(prepared.isPdf ? null : prepared.dataUrl);
      setSimStep('done');
    } catch (err) {
      setPreparedScan(null);
      setUploadedPreview(null);
      setScanError(err instanceof Error ? err.message : 'Could not analyze uploaded document.');
      setSimStep('error');
    }
  };

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareMessage);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = shareMessage;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 3000);
  };

  const mapPathByRoom: Record<string, { path: string; pinX: number; pinY: number; tip: string }> = {
    'room-04': {
      path: 'M 50 65 L 50 110 L 155 110 L 155 88',
      pinX: 155,
      pinY: 85,
      tip: 'Gate 2 → Main Corridor → Room 04 SDM Court (~40s walk)',
    },
    'room-07': {
      path: 'M 50 65 L 50 110 L 260 110 L 260 88',
      pinX: 260,
      pinY: 85,
      tip: 'Gate 2 → Past Helpdesk → Room 07 Revenue Court (~55s walk)',
    },
    'room-09': {
      path: 'M 50 65 L 50 110 L 105 110',
      pinX: 105,
      pinY: 110,
      tip: 'Gate 2 → South Corridor → Room 09 Bhu-Abhilekh (~20s walk)',
    },
    helpdesk: {
      path: 'M 50 65 L 50 82 L 150 82 L 150 67',
      pinX: 150,
      pinY: 65,
      tip: 'Gate 2 → Central Atrium → Jan Seva Helpdesk & Lift (~30s walk)',
    },
  };

  const activeMapRoute =
    mapPathByRoom[hoveredRoom ?? cert.wayfinderHighlight] ?? mapPathByRoom['room-04'];

  return (
    <div className="flex flex-col w-full">
      {/* =====================================================================
          SECTION 1: SOVEREIGN EDITORIAL HERO SPLIT
      ====================================================================== */}
      <section
        id="hero-search-section"
        className="relative w-full overflow-hidden py-14 lg:py-20 bg-[#0C1424]"
      >
        {/* Full-bleed golden-hour Indian sandstone colonnade backdrop with restrained drift */}
        <img
          src={GENERATED_IMAGES.bgParliamentGolden}
          alt="Golden-hour Indian sandstone civic colonnades with tranquil reflecting pool"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-40 animate-ken-burns"
        />
        <div className="absolute inset-0 civic-hero-scrim" />

        <div className="relative z-10 max-w-[1280px] mx-auto px-margin-mobile lg:px-margin">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* LEFT 7 COLS: Sovereign Editorial Headline + Tactile Search + Unboxed Quick-Start Strip */}
            <div className="lg:col-span-7 space-y-7 animate-hero-enter">
              {/* Quiet unboxed metadata line */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-medium text-[#D4913B]">
                <span>Official Citizen Service Portal</span>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className="text-[#FAF8F4]/80">Bhubaneswar Prototype</span>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className="text-[#A7F3D0] font-mono text-xs tabular-nums">
                  Statutory Fee ₹{cert.statutoryFee}
                </span>
              </div>

              {/* Commanding Fraunces display serif headline */}
              <div className="space-y-4">
                <h1 className="font-editorial text-[36px] sm:text-[48px] lg:text-[56px] leading-[1.06] tracking-[-0.028em] font-semibold text-[#FAF8F4] text-balance max-w-2xl">
                  {t.heroTitle}
                </h1>
                <p className="text-[16px] sm:text-[17px] text-[#C8D1DF] max-w-xl leading-[1.65]">
                  {t.heroSubtitle}
                </p>
              </div>

              {/* Architectural Porcelain Command Search Bar */}
              <div className="bg-white p-1.5 rounded-2xl shadow-[0_24px_56px_-18px_rgba(4,9,20,0.6)] border border-white/80 max-w-2xl">
                <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
                  <div className="relative flex-1">
                    <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[#525866] text-[20px]">
                      search
                    </span>
                    <input
                      value={displayedSearch}
                      onFocus={() => setDropdownOpen(true)}
                      onBlur={() => {
                        window.setTimeout(() => setDropdownOpen(false), 180);
                      }}
                      onChange={(e) => {
                        setSearchInput(e.target.value);
                        setDropdownOpen(true);
                      }}
                      className="w-full h-12 pl-11 pr-14 sm:pr-32 rounded-xl bg-transparent text-[#0C1424] text-[15px] placeholder:text-[#6B7280] focus:outline-none transition-colors"
                      placeholder="Search certificate or office..."
                      aria-label="Search government certificates or describe your need"
                      type="text"
                    />
                    <button
                      onClick={onOpenVoiceSearch}
                      aria-label="Voice search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg bg-[#FAF8F4] hover:bg-[#F4F0E8] border border-[#E7E1D6] text-[#9A5518] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      type="button"
                    >
                      <span className="material-symbols-outlined text-[16px]">mic</span>
                      <span className="hidden sm:inline">{t.voiceLabel}</span>
                    </button>

                    {dropdownOpen && (
                      <div className="absolute left-0 top-[54px] w-full bg-white rounded-2xl shadow-2xl border border-[#E7E1D6] z-40 max-h-80 overflow-y-auto">
                        {smartIntents.length > 0 && (
                          <div className="border-b border-[#E7E1D6] bg-[#FAF8F4]">
                            <div className="px-4 py-2 text-xs font-semibold text-[#0F766E] flex items-center justify-between">
                              <span>Smart Citizen Intent Match</span>
                              <span className="text-[11px] text-[#525866] font-normal">
                                English &amp; Hinglish understood
                              </span>
                            </div>
                            {smartIntents.map((intent, idx) => (
                              <button
                                key={`${intent.kind}-${intent.certId ?? intent.targetPath ?? idx}`}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setSearchInput(null);
                                  setDropdownOpen(false);
                                  if (intent.openSos) {
                                    onOpenSos();
                                  } else if (intent.certId) {
                                    handleSelectCertificate(intent.certId);
                                  } else if (intent.targetPath) {
                                    onNavigate(intent.targetPath);
                                  }
                                }}
                                className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-white transition-colors border-t border-[#E7E1D6]/70 cursor-pointer"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="material-symbols-outlined text-[18px] text-[#0C1424] shrink-0">
                                    {intent.icon}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-[#0C1424] truncate">
                                      {intent.title}
                                    </div>
                                    <div className="text-[11px] text-[#525866] truncate">
                                      {intent.reason}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-[11px] font-medium text-[#9A5518] shrink-0">
                                  {intent.badge}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {filteredCerts.length === 0 && smartIntents.length === 0 ? (
                          <div className="p-4 text-sm text-[#525866]">
                            No certificate matched &ldquo;{searchInput}&rdquo;. Try typing &ldquo;college scholarship&rdquo;, &ldquo;zameen namantaran&rdquo;, &ldquo;shadi&rdquo;, or &ldquo;Caste&rdquo;.
                          </div>
                        ) : (
                          filteredCerts.map((item) => {
                            const active = item.id === selectedCertId;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handleSelectCertificate(item.id);
                                }}
                                className={`w-full px-4 py-3 flex items-center justify-between text-left transition-colors border-b border-[#E7E1D6]/60 last:border-b-0 cursor-pointer ${
                                  active
                                    ? 'bg-[#FAF8F4]'
                                    : 'hover:bg-[#FAF8F4]/70'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="material-symbols-outlined text-[#0C1424] text-[19px] shrink-0">
                                    {item.icon}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-sm font-semibold text-[#0C1424] truncate">
                                      {item.searchTitle}
                                    </div>
                                    <div className="text-xs text-[#525866] font-mono tabular-nums">
                                      {item.roomLabel} · {item.slaDays} · ₹{item.statutoryFee}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-xs font-semibold text-[#047857] shrink-0 ml-3">
                                  {active ? 'Selected' : 'Select'}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={onOpenApplyModal}
                    className="btn-sheen h-12 px-6 rounded-xl bg-[#C26D1F] hover:bg-[#A65A16] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all shrink-0 whitespace-nowrap group cursor-pointer"
                    type="button"
                  >
                    <span>{t.applyNow}</span>
                    <span className="material-symbols-outlined text-[18px] transition-transform duration-200 group-hover:translate-x-0.5">
                      arrow_forward
                    </span>
                  </button>
                </div>
              </div>

              {/* Clean Segmented Quick-Start Service Selector */}
              <div className="space-y-2.5 max-w-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A8B3C5]">
                  <span>
                    {citizenIntelligence.learningStage === 'New Visitor'
                      ? 'Frequently requested certificates'
                      : `Adapted for ${citizenIntelligence.personaLabel}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => scrollToSection('service-directory-section')}
                    className="text-[#D4913B] hover:text-white font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>All 12 certificates</span>
                    <span className="material-symbols-outlined text-[15px]">
                      arrow_downward
                    </span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {popularCerts.map((item) => {
                    const active = item.id === selectedCertId;
                    const compactLabel = item.shortName.replace(/\s+Certificate$/i, '');
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectCertificate(item.id)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#FAF8F4] text-[#0C1424] shadow-sm'
                            : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#E2E8F0] border border-white/12'
                        }`}
                      >
                        {compactLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quiet Unboxed Institutional Trust Line */}
              <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-[#A8B3C5] max-w-2xl">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="text-[#A7F3D0] font-medium">UIDAI e-KYC</span>
                  <span className="text-white/25" aria-hidden="true">·</span>
                  <span>DigiLocker Ready</span>
                  <span className="text-white/25" aria-hidden="true">·</span>
                  <span>AES-256 Zero-Knowledge Vault</span>
                </div>
                <div className="flex items-center gap-5 text-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={onOpenTourModal}
                    className="hover:text-[#D4913B] font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Guided Tour
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPitchModal}
                    className="hover:text-[#D4913B] font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Architecture Brief
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT 5 COLS: Sovereign Ivory Civic Dossier Folio */}
            <div
              className="lg:col-span-5 animate-hero-enter"
              style={{ animationDelay: '70ms' }}
            >
              <InteractiveTiltCard
                maxDeg={2.5}
                glowColor="rgba(212, 145, 59, 0.12)"
                className="bg-white rounded-2xl overflow-hidden shadow-[0_32px_68px_-22px_rgba(4,9,20,0.65)] border border-white/25"
              >
                <div key={cert.id} className="animate-card-swap">
                  {/* Editorial Photo Header */}
                  <div className="relative h-40 bg-[#0C1424] overflow-hidden">
                    <img
                      src={GENERATED_IMAGES.officerDeskService}
                      alt="Indian public service desk assisting citizens"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0C1424] via-[#0C1424]/45 to-transparent" />
                    <div className="absolute inset-x-6 bottom-4 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-xs font-medium text-[#D4913B] block mb-0.5">
                          Active Dossier Preview
                        </span>
                        <h2 className="font-editorial text-2xl font-semibold text-white truncate leading-tight">
                          {cert.shortName}
                        </h2>
                      </div>
                      <span className="font-mono text-xs font-medium text-[#FAF8F4]/90 shrink-0 tabular-nums">
                        {cert.slaDays}
                      </span>
                    </div>
                  </div>

                  {/* Folio Body */}
                  <div className="p-6 space-y-5">
                    {/* Hairline 3-Column Tabular Metrics */}
                    <div className="grid grid-cols-3 divide-x divide-[#E7E1D6] pb-5 border-b border-[#E7E1D6]">
                      <div className="pr-3">
                        <span className="text-xs text-[#525866] block mb-1">
                          Official Fee
                        </span>
                        <span className="font-mono text-2xl font-semibold text-[#047857] tabular-nums block">
                          <AnimatedNumber value={cert.statutoryFee} prefix="₹" />
                        </span>
                        <span className="block text-[11px] text-[#525866] tabular-nums mt-0.5">
                          Save <AnimatedNumber value={savingsAmount} prefix="₹" />
                        </span>
                      </div>
                      <div className="px-3">
                        <span className="text-xs text-[#525866] block mb-1">
                          Counter Time
                        </span>
                        <span className="font-mono text-2xl font-semibold text-[#0C1424] tabular-nums block">
                          {cert.avgCounterTime.replace(/\s*Mins?/i, 'm')}
                        </span>
                        <span className="block text-[11px] text-[#525866] font-mono mt-0.5">
                          {cert.roomCode}
                        </span>
                      </div>
                      <div className="pl-3">
                        <span className="text-xs text-[#525866] block mb-1">
                          Approval Odds
                        </span>
                        <span
                          className={`font-mono text-2xl font-semibold tabular-nums block ${
                            approvalPrediction.tone === 'emerald'
                              ? 'text-[#047857]'
                              : approvalPrediction.tone === 'saffron'
                                ? 'text-[#9A5518]'
                                : 'text-[#B91C1C]'
                          }`}
                        >
                          <AnimatedNumber value={approvalPrediction.score} suffix="%" />
                        </span>
                        <span className="block text-[11px] text-[#525866] truncate mt-0.5">
                          {approvalPrediction.label}
                        </span>
                      </div>
                    </div>

                    {/* Officer Biometric Presence Row */}
                    <div className="bg-[#FAF8F4] border border-[#E7E1D6] p-3.5 rounded-xl space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-[#0C1424] text-[#D4913B] flex items-center justify-center font-semibold text-xs shrink-0">
                            {officer.initials}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#0C1424] truncate">
                              {officer.name}
                            </div>
                            <div className="text-xs text-[#525866] truncate">
                              {cert.roomLabel} · {cert.deskLabel}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            officer.status === 'PRESENT'
                              ? 'text-[#047857]'
                              : officer.status === 'IN HEARING'
                                ? 'text-[#9A5518]'
                                : 'text-[#B91C1C]'
                          }`}
                        >
                          {officer.status === 'PRESENT'
                            ? 'Present'
                            : officer.status === 'IN HEARING'
                              ? 'In Hearing'
                              : 'On Leave'}
                        </span>
                      </div>
                      <p className="text-xs text-[#525866] leading-relaxed border-t border-[#E7E1D6] pt-2">
                        {approvalPrediction.officerAdvisory}
                      </p>
                    </div>

                    {/* Home Readiness Hairline Progress */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#0C1424]">
                          Home Document Checklist
                        </span>
                        <span className="font-mono font-semibold text-[#047857] tabular-nums">
                          {checkedCount}/{totalDocs} ready (<AnimatedNumber value={percent} suffix="%" />)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#EFEAE0] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#047857] transition-all duration-500 ease-out"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>

                    {/* Dominant Primary + Restrained Secondary CTA */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => scrollToSection('clear-path-section')}
                        className="h-11 px-4 rounded-xl bg-[#0C1424] hover:bg-[#19253C] active:scale-[0.99] text-[#FAF8F4] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
                      >
                        <span>Start 3-Step Guide</span>
                        <span className="material-symbols-outlined text-[16px]">
                          arrow_downward
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('ai-civic-copilot')}
                        className="h-11 px-4 rounded-xl bg-[#FAF8F4] hover:bg-[#F4F0E8] text-[#0C1424] border border-[#E7E1D6] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
                      >
                        <span>Ask AI Copilot</span>
                        <span className="material-symbols-outlined text-[15px] text-[#C26D1F]">
                          arrow_forward
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </InteractiveTiltCard>
            </div>
          </div>

          <HeroGuidingArrow
            label="Explore the 3-step clearance process"
            onClick={() => scrollToSection('walkthrough-section')}
          />
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: ARCHITECTURAL 3-STEP CLEARANCE LEDGER
      ====================================================================== */}
      <section
        id="walkthrough-section"
        className="w-full bg-white border-b border-[#E7E1D6] py-14 lg:py-16 scroll-mt-[84px]"
      >
        <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin space-y-10">
          {/* Calm Editorial Next-Best-Action & Adaptive Signal Bar */}
          <div
            data-testid="home-adaptive-bar"
            className="rounded-2xl bg-[#FAF8F4] border border-[#E7E1D6] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
          >
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#525866]">
                <span className="font-semibold text-[#9A5518]">
                  Live Dossier Advisor
                </span>
                <span aria-hidden="true">·</span>
                <span>{citizenIntelligence.personaLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {citizenIntelligence.signalsObserved} learned signals
                </span>
                {learningProfile.learnedLocation && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#047857] font-medium font-mono">
                      PIN {learningProfile.learnedLocation.pinCode}
                    </span>
                  </>
                )}
              </div>
              <p className="font-editorial text-xl font-semibold text-[#0C1424]">
                {nextBestAction.headline}
              </p>
              <p className="text-sm text-[#525866] leading-relaxed max-w-3xl">
                {nextBestAction.detail}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('civic-intelligence-hub')}
                className="text-xs font-semibold text-[#525866] hover:text-[#0C1424] transition-colors whitespace-nowrap cursor-pointer"
              >
                Public APIs &amp; Learning
              </button>
              <button
                type="button"
                onClick={() => {
                  if (nextBestAction.ctaType === 'open-apply') {
                    onOpenApplyModal();
                  } else if (nextBestAction.ctaType === 'navigate' && nextBestAction.targetPath) {
                    onNavigate(nextBestAction.targetPath);
                  } else {
                    scrollToSection(nextBestAction.targetSectionId ?? 'clear-path-section');
                  }
                }}
                className="h-10 px-4 rounded-lg bg-[#0C1424] hover:bg-[#19253C] text-[#FAF8F4] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{nextBestAction.ctaLabel}</span>
                <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
              </button>
            </div>
          </div>

          {/* Section Heading + Quiet Unboxed Activity Counters */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[#9A5518] block">
                Citizen Clearance Architecture
              </span>
              <h2 className="font-editorial text-3xl sm:text-[34px] font-semibold text-[#0C1424] tracking-[-0.02em] text-balance">
                How GovEase gets your certificate approved in one trip
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#525866]">
              <button
                type="button"
                onClick={() => onNavigate('my-application-tracker')}
                className="hover:text-[#0C1424] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span className="font-mono font-semibold text-[#0C1424] tabular-nums mr-1.5">
                  {applicationsCount}
                </span>
                Active Applications
              </button>
              <span className="text-[#D8D1C4]" aria-hidden="true">/</span>
              <button
                type="button"
                onClick={() => onNavigate('citizen-vault')}
                className="hover:text-[#0C1424] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span className="font-mono font-semibold text-[#0C1424] tabular-nums mr-1.5">
                  {vaultDocsCount}
                </span>
                Vault Docs
              </button>
              <span className="text-[#D8D1C4]" aria-hidden="true">/</span>
              <button
                type="button"
                onClick={() => onNavigate('live-maps-scanner')}
                className="hover:text-[#0C1424] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span className="font-mono font-semibold text-[#0C1424] tabular-nums mr-1.5">
                  {bookmarksCount}
                </span>
                Saved Offices
              </button>
            </div>
          </div>

          {/* Hairline-Divided 3-Column Editorial Process Ledger (No Cartoon Arrows) */}
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#E7E1D6] border-y border-[#E7E1D6]">
            <ScrollReveal delayMs={0} className="py-7 md:pr-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <span className="font-editorial text-3xl font-semibold text-[#C26D1F] tabular-nums block">
                  01.
                </span>
                <h3 className="font-editorial text-xl font-semibold text-[#0C1424]">
                  Verify your papers at home
                </h3>
                <p className="text-sm text-[#525866] leading-relaxed">
                  Review statutory requirements, fetch official copies from DigiLocker, or run an AI photo clarity scan so counters never turn you away.
                </p>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('clear-path-section')}
                className="text-xs font-semibold text-[#0C1424] hover:text-[#9A5518] inline-flex items-center gap-1.5 self-start transition-colors cursor-pointer"
              >
                <span>Open document checklist</span>
                <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
              </button>
            </ScrollReveal>

            <ScrollReveal delayMs={70} className="py-7 md:px-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <span className="font-editorial text-3xl font-semibold text-[#047857] tabular-nums block">
                  02.
                </span>
                <h3 className="font-editorial text-xl font-semibold text-[#0C1424]">
                  Confirm officer desk &amp; nearest office
                </h3>
                <p className="text-sm text-[#525866] leading-relaxed">
                  Verify whether the signing SDM or Tehsildar is seated today via biometric attendance and locate the closest Bhubaneswar office on Google Maps.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('live-maps-scanner')}
                className="text-xs font-semibold text-[#0C1424] hover:text-[#047857] inline-flex items-center gap-1.5 self-start transition-colors cursor-pointer"
              >
                <span>Locate nearby office</span>
                <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
              </button>
            </ScrollReveal>

            <ScrollReveal delayMs={140} className="py-7 md:pl-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <span className="font-editorial text-3xl font-semibold text-[#0C1424] tabular-nums block">
                  03.
                </span>
                <h3 className="font-editorial text-xl font-semibold text-[#0C1424]">
                  Walk straight to {cert.roomCode} &amp; pay ₹{cert.statutoryFee}
                </h3>
                <p className="text-sm text-[#525866] leading-relaxed">
                  Follow the indoor floor blueprint past unofficial middlemen, activate your priority gate token, and monitor digital approval in real time.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('my-application-tracker')}
                className="text-xs font-semibold text-[#0C1424] hover:text-[#9A5518] inline-flex items-center gap-1.5 self-start transition-colors cursor-pointer"
              >
                <span>Track application status</span>
                <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
              </button>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: ASYMMETRIC EDITORIAL BENTO WORKSPACES
      ====================================================================== */}
      <section
        id="citizen-gateways-section"
        className="w-full py-14 lg:py-16 bg-[#FAF8F4] scroll-mt-[84px]"
      >
        <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[#9A5518] block">
                Integrated Digital Governance Suite
              </span>
              <h2 className="font-editorial text-3xl sm:text-[34px] font-semibold text-[#0C1424] tracking-[-0.02em]">
                Essential workspaces built for zero friction
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('smart-document-checklist')}
              className="text-xs font-semibold text-[#0C1424] hover:text-[#9A5518] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto transition-colors cursor-pointer"
            >
              <span>Open DigiLocker Checklist</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>

          {/* Asymmetric 12-Column Bento Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Marquee Feature (7 cols): AI Civic Desk & Vision OCR */}
            <ScrollReveal delayMs={0} className="lg:col-span-7">
              <button
                type="button"
                onClick={() => onNavigate('ai-civic-copilot')}
                className="w-full h-full group text-left bg-[#0C1424] text-[#FAF8F4] rounded-2xl overflow-hidden border border-[#1E2B42] grid grid-cols-1 sm:grid-cols-12 transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="sm:col-span-5 relative min-h-[210px] sm:min-h-full overflow-hidden">
                  <img
                    src={GENERATED_IMAGES.bgDigitalIndiaDesk}
                    alt="Modern digital citizen assistance desk with AI document scanning"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-[#0C1424]/70 via-transparent to-transparent" />
                </div>
                <div className="sm:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5">
                  <div className="space-y-2.5">
                    <div className="text-xs font-medium text-[#D4913B]">
                      7 Indian Languages · Vision OCR · Affidavit Drafter
                    </div>
                    <h3 className="font-editorial text-2xl font-semibold text-white leading-snug">
                      AI Civic Desk &amp; Document Scanner
                    </h3>
                    <p className="text-sm text-[#C8D1DF] leading-relaxed">
                      Ask eligibility questions in your language, inspect phone photos of Aadhaar or Ration cards for blur before visiting the counter, or draft court-ready affidavits.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#FAF8F4] group-hover:text-[#D4913B] inline-flex items-center gap-1.5 transition-colors">
                    <span>Open AI Civic Desk</span>
                    <span className="material-symbols-outlined text-[15px] transition-transform group-hover:translate-x-0.5">
                      arrow_forward
                    </span>
                  </span>
                </div>
              </button>
            </ScrollReveal>

            {/* Secondary Hero Feature (5 cols): Welfare & Benefits Finder */}
            <ScrollReveal delayMs={60} className="lg:col-span-5">
              <button
                type="button"
                onClick={() => onNavigate('welfare-eligibility')}
                className="w-full h-full group text-left bg-white rounded-2xl overflow-hidden border border-[#E7E1D6] hover:border-[#0C1424]/30 flex flex-col transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="h-44 relative overflow-hidden bg-[#0C1424] w-full">
                  <img
                    src={GENERATED_IMAGES.bgSchemeWelfareBanner}
                    alt="Indian family benefiting from government welfare schemes and scholarships"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0C1424]/75 via-transparent to-transparent" />
                  <span className="absolute bottom-3 left-5 text-xs font-medium text-[#FAF8F4]">
                    myScheme Matcher · Offline QR Gate Pass
                  </span>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <h3 className="font-editorial text-xl font-semibold text-[#0C1424]">
                      Welfare &amp; Benefits Finder
                    </h3>
                    <p className="text-sm text-[#525866] leading-relaxed">
                      Match 8+ Central and State scholarships or pensions by household profile and generate an offline QR Gate Pass.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#0C1424] group-hover:text-[#9A5518] inline-flex items-center gap-1.5 transition-colors">
                    <span>Check eligibility</span>
                    <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                  </span>
                </div>
              </button>
            </ScrollReveal>

            {/* Bottom Row (3 balanced 4-col editorial modules) */}
            <ScrollReveal delayMs={100} className="lg:col-span-4">
              <button
                type="button"
                onClick={() => onNavigate('live-maps-scanner')}
                className="w-full h-full group text-left bg-white rounded-2xl overflow-hidden border border-[#E7E1D6] hover:border-[#0C1424]/30 flex flex-col transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="h-40 relative overflow-hidden bg-[#0C1424] w-full">
                  <img
                    src={GENERATED_IMAGES.civicMapAerial}
                    alt="Aerial view of Indian district Tehsil and Jan Seva offices"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0C1424]/75 via-transparent to-transparent" />
                  <span className="absolute bottom-3 left-5 text-xs font-medium text-[#FAF8F4]">
                    Live Google Maps Radar
                  </span>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="font-editorial text-lg font-semibold text-[#0C1424]">
                      Nearby Tehsil &amp; CSC Radar
                    </h3>
                    <p className="text-sm text-[#525866] leading-relaxed">
                      Locate verified Bhubaneswar Tehsil, BMC, and RTO counters with live hours and directions.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#0C1424] group-hover:text-[#9A5518] inline-flex items-center gap-1.5">
                    <span>Scan live map</span>
                    <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                  </span>
                </div>
              </button>
            </ScrollReveal>

            <ScrollReveal delayMs={140} className="lg:col-span-4">
              <button
                type="button"
                onClick={() => onNavigate('citizen-vault')}
                className="w-full h-full group text-left bg-white rounded-2xl overflow-hidden border border-[#E7E1D6] hover:border-[#0C1424]/30 flex flex-col transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="h-40 relative overflow-hidden bg-[#0C1424] w-full">
                  <img
                    src={GENERATED_IMAGES.digilockerVaultHome}
                    alt="Organised family civic document vault stored securely offline"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0C1424]/75 via-transparent to-transparent" />
                  <span className="absolute bottom-3 left-5 font-mono text-xs text-[#FAF8F4] tabular-nums">
                    {vaultDocsCount} Docs · {bookmarksCount} Saved Offices
                  </span>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="font-editorial text-lg font-semibold text-[#0C1424]">
                      Encrypted Citizen Vault
                    </h3>
                    <p className="text-sm text-[#525866] leading-relaxed">
                      Store family certificates offline with browser AES-256-GCM encryption and WASM-32 file integrity checksums.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#0C1424] group-hover:text-[#047857] inline-flex items-center gap-1.5">
                    <span>Open storage vault</span>
                    <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                  </span>
                </div>
              </button>
            </ScrollReveal>

            {/* 5th Bento Card: Polyglot Security & Data Protection Architecture */}
            <ScrollReveal delayMs={180} className="lg:col-span-4">
              <button
                type="button"
                onClick={() => onNavigate('security-shield')}
                className="w-full h-full group text-left bg-[#F4F0E8] rounded-2xl border border-[#E7E1D6] hover:border-[#0C1424]/35 p-6 flex flex-col justify-between gap-5 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#9A5518]">
                      Polyglot Defense Architecture
                    </span>
                    <span className="material-symbols-outlined text-[20px] text-[#0C1424]">
                      shield_lock
                    </span>
                  </div>
                  <h3 className="font-editorial text-xl font-semibold text-[#0C1424] leading-snug">
                    5-Runtime Cybersecurity &amp; Data Privacy Hub
                  </h3>
                  <p className="text-sm text-[#525866] leading-relaxed">
                    Powered by compiled <strong className="text-[#0C1424]">C++17</strong> native scoring, <strong className="text-[#0C1424]">Python 3.11</strong> Aadhaar Verhoeff PII redaction, <strong className="text-[#0C1424]">WebAssembly</strong> checksums, <strong className="text-[#0C1424]">Node.js</strong> HMAC seals, and <strong className="text-[#0C1424]">AES-256-GCM</strong> encryption.
                  </p>
                </div>
                <div className="pt-3 border-t border-[#E7E1D6] flex items-center justify-between text-xs font-semibold text-[#0C1424] group-hover:text-[#9A5518]">
                  <span>Inspect live security engines</span>
                  <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                </div>
              </button>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: FULL 12-SERVICE INTERACTIVE DIRECTORY & LEGAL GUIDE
      ====================================================================== */}
      <section
        id="service-directory-section"
        className="w-full py-14 lg:py-16 bg-white border-y border-[#E7E1D6] scroll-mt-[84px]"
      >
        <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin space-y-7">
          {/* Directory Heading + Clean Display/Accessibility Toolbar */}
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-5">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[#9A5518] block">
                Complete Statutory Catalog
              </span>
              <h2 className="font-editorial text-3xl sm:text-[34px] font-semibold text-[#0C1424] tracking-[-0.02em]">
                All 12 verified certificates &amp; official requirements
              </h2>
              <p className="text-sm text-[#525866]">
                Filter by life event and select any service to load its document checklist, signing officer, statutory act, and room blueprint.
              </p>
            </div>

            {/* Quiet Reading & Palette Controls */}
            <div className="flex flex-wrap items-center gap-3 bg-[#FAF8F4] px-3.5 py-2 rounded-xl border border-[#E7E1D6]">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'tricolor', label: 'Alabaster' },
                    { id: 'vivid', label: 'Porcelain' },
                    { id: 'high-contrast', label: 'High Contrast' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeTheme(opt.id)}
                    className={
                      themeLayer === opt.id
                        ? 'px-2.5 py-1 rounded-md bg-[#0C1424] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer'
                        : 'px-2.5 py-1 rounded-md hover:bg-white text-[#525866] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer'
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <span className="h-4 w-px bg-[#E7E1D6] hidden sm:block" aria-hidden="true" />

              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'guided', label: 'Standard' },
                    { id: 'bento', label: 'Compact' },
                    { id: 'senior', label: 'Large Text' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeLayout(opt.id)}
                    className={
                      layoutMode === opt.id
                        ? 'px-2.5 py-1 rounded-md bg-[#C26D1F] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer'
                        : 'px-2.5 py-1 rounded-md hover:bg-white text-[#525866] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer'
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Segmented Life-Event Filter Strip */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E7E1D6] pb-4">
            {LIFE_EVENTS.map((ev) => {
              const active = activeLifeEvent === ev.id;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setActiveLifeEvent(ev.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#0C1424] text-[#FAF8F4]'
                      : 'bg-[#FAF8F4] hover:bg-[#EFEAE0] text-[#525866] hover:text-[#0C1424]'
                  }`}
                >
                  {ev.label}
                </button>
              );
            })}
          </div>

          {/* Architectural Hairline Service Index Grid */}
          <div
            className={
              layoutMode === 'bento'
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5'
                : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
            }
          >
            {visibleEventCerts.map((item) => {
              const active = item.id === selectedCertId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectCertificate(item.id)}
                  className={`text-left rounded-xl p-5 border flex flex-col justify-between gap-4 transition-all duration-150 cursor-pointer ${
                    active
                      ? 'bg-[#0C1424] text-[#FAF8F4] border-[#0C1424] shadow-[0_18px_36px_-18px_rgba(12,20,36,0.55)]'
                      : 'bg-[#FAF8F4]/70 hover:bg-white border-[#E7E1D6] hover:border-[#0C1424]/30 text-[#0C1424]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-editorial text-lg font-semibold leading-snug truncate">
                        {item.shortName}
                      </div>
                      <div
                        className={`text-xs font-mono mt-0.5 truncate ${
                          active ? 'text-[#A8B3C5]' : 'text-[#525866]'
                        }`}
                      >
                        {item.roomCode} · {item.slaDays}
                      </div>
                    </div>
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                        active ? 'text-[#D4913B]' : 'text-[#047857]'
                      }`}
                    >
                      ₹{item.statutoryFee}
                    </span>
                  </div>

                  {layoutMode !== 'bento' && (
                    <p
                      className={`text-xs leading-relaxed line-clamp-2 ${
                        active ? 'text-[#C8D1DF]' : 'text-[#525866]'
                      }`}
                    >
                      {item.eligibilitySummary}
                    </p>
                  )}

                  <div
                    className={`flex items-center justify-between pt-3 border-t text-xs font-medium ${
                      active ? 'border-white/10' : 'border-[#E7E1D6]'
                    }`}
                  >
                    <span className={active ? 'text-[#D4913B]' : 'text-[#525866]'}>
                      {active ? 'Active guide loaded below' : `1st-visit approval ${item.firstVisitApproval}`}
                    </span>
                    <span className={active ? 'text-white font-semibold' : 'text-[#0C1424] font-semibold'}>
                      {active ? 'Selected' : 'Select →'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Statutory Authority & Counter Rejection Pitfalls Panel (Clean Editorial Box) */}
          <div className="rounded-2xl bg-surface border border-border-subtle p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-royal-indigo">
                <span className="material-symbols-outlined text-[16px]">gavel</span>
                <span>Statutory Authority &amp; Eligibility</span>
              </div>
              <h3 className="text-title-lg font-title-lg text-primary">
                {cert.shortName} — Legal Basis
              </h3>
              <p className="text-xs font-semibold text-royal-indigo">
                {cert.statutoryAct}
              </p>
              <p className="text-body-sm text-on-surface-variant leading-relaxed">
                {cert.eligibilitySummary}
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3 text-xs font-semibold text-primary">
                <span className="tabular-nums">Official Fee: ₹{cert.statutoryFee}</span>
                <span className="text-border-subtle" aria-hidden="true">·</span>
                <span className="tabular-nums">Statutory SLA: {cert.slaDays}</span>
                <span className="text-border-subtle" aria-hidden="true">·</span>
                <span>{cert.roomLabel}</span>
              </div>
            </div>

            <div className="lg:col-span-7 bg-sandstone-warm rounded-xl p-4 sm:p-5 border border-marigold-gold/25 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-secondary flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[17px] text-saffron-accent">
                    warning
                  </span>
                  <span>Avoid These Common Counter Rejections for {cert.shortName}</span>
                </span>
              </div>
              <ul className="space-y-2 text-body-sm text-on-surface">
                {cert.rejectionPitfalls.map((pitfall, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-saffron-accent text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{pitfall}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Smart Companion Bundle & Unlocked Welfare Schemes */}
          {(companionRecs.unlockedSchemes.length > 0 ||
            companionRecs.companionCerts.length > 0) && (
            <div className="rounded-2xl bg-gradient-to-br from-ashoka-navy/[0.03] to-peacock-subtle/35 border border-border-subtle p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-peacock-teal">
                    <span className="material-symbols-outlined text-[17px]">
                      volunteer_activism
                    </span>
                    <span>Welfare Schemes Unlocked by {cert.shortName}</span>
                  </div>
                  {companionRecs.estimatedBenefitInr > 0 && (
                    <span className="text-xs font-bold text-emerald-active bg-emerald-subtle px-2.5 py-1 rounded-lg tabular-nums">
                      Up to{' '}
                      <AnimatedNumber
                        value={companionRecs.estimatedBenefitInr}
                        prefix="₹"
                        formatLocale
                      />
                      /yr value
                    </span>
                  )}
                </div>

                {companionRecs.unlockedSchemes.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {companionRecs.unlockedSchemes.map((scheme) => (
                      <button
                        key={scheme.id}
                        type="button"
                        onClick={() => onNavigate('welfare-eligibility')}
                        className="civic-card-hover text-left p-3.5 rounded-xl bg-surface-card border border-border-subtle hover:border-peacock-teal/45 hover:shadow-md flex flex-col justify-between gap-2 group"
                      >
                        <div>
                          <div className="text-label-md font-bold text-primary leading-snug">
                            {scheme.name}
                          </div>
                          <div className="text-xs font-semibold text-emerald-active mt-0.5">
                            {scheme.benefitHeadline}
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-peacock-teal inline-flex items-center gap-1">
                          Check eligibility
                          <span className="material-symbols-outlined text-[14px]">
                            arrow_forward
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-body-sm text-on-surface-variant leading-relaxed">
                    Use our Welfare Scheme Eligibility Finder to check 8+ Central and State scholarships, pensions, and health cover linked to your family dossier.
                  </p>
                )}
              </div>

              <div className="lg:col-span-5 space-y-3 lg:border-l lg:border-border-subtle lg:pl-6">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-royal-indigo">
                  <span className="material-symbols-outlined text-[17px]">
                    layers
                  </span>
                  <span>Bundle in One Tehsil Trip</span>
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Citizens applying for {cert.shortName} commonly apply for these related certificates on the same visit to avoid a second trip:
                </p>
                <div className="flex flex-wrap gap-2">
                  {companionRecs.companionCerts.map((comp) => (
                    <button
                      key={comp.id}
                      type="button"
                      onClick={() => handleSelectCertificate(comp.id)}
                      className="px-3 py-2 rounded-xl bg-surface-card hover:bg-ashoka-navy hover:text-white border border-border-subtle text-xs font-semibold text-primary inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {comp.icon}
                      </span>
                      <span>{comp.shortName}</span>
                      <span className="opacity-70 tabular-nums">· ₹{comp.statutoryFee}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Linked Bhubaneswar Government Offices & Official Portals for Selected Certificate */}
          {linkedBbsrOffices.length > 0 && (
            <div className="mt-5 rounded-2xl bg-surface-card border border-emerald-active/25 shadow-xs p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-active">
                    <span className="material-symbols-outlined text-[16px]">
                      account_balance
                    </span>
                    <span>Bhubaneswar Prototype · Linked Issuing Offices</span>
                  </div>
                  <h3 className="text-title-md font-title-lg text-primary mt-0.5">
                    Where to submit {cert.shortName} in Bhubaneswar
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('bhubaneswar-offices')}
                  className="text-xs font-bold text-royal-indigo hover:text-ashoka-navy inline-flex items-center gap-1 self-start sm:self-auto cursor-pointer"
                >
                  <span>Browse all 14 Bhubaneswar offices</span>
                  <span className="material-symbols-outlined text-[15px]">
                    arrow_forward
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {linkedBbsrOffices.slice(0, 3).map((office) => {
                  const isActiveOffice = office.id === activeOfficeId;
                  return (
                    <div
                      key={office.id}
                      className={`rounded-xl p-3.5 border transition-colors flex flex-col justify-between gap-3 ${
                        isActiveOffice
                          ? 'bg-emerald-subtle/40 border-emerald-active/45'
                          : 'bg-surface/75 border-border-subtle hover:border-royal-indigo/35'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-primary leading-snug">
                            {office.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => onSelectActiveOffice(office.id)}
                            className="text-[10px] font-bold text-emerald-active hover:underline shrink-0 cursor-pointer"
                          >
                            {isActiveOffice ? 'Active ✓' : 'Link'}
                          </button>
                        </div>
                        <p className="text-[11px] text-on-surface-variant">
                          {office.zone}
                        </p>
                        <div className="text-[11px] text-on-surface-variant">
                          Helpline: <strong className="text-primary tabular-nums">{office.helpline}</strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle/70">
                        <a
                          href={office.portalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-ashoka-navy hover:bg-royal-indigo text-white text-[11px] font-bold transition-colors"
                        >
                          <span>{office.portalName}</span>
                          <span className="material-symbols-outlined text-[13px]">
                            open_in_new
                          </span>
                        </a>
                        <button
                          type="button"
                          onClick={() => onLocateOfficeOnMap(office)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-saffron-subtle hover:bg-saffron-accent hover:text-white text-secondary text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[13px]">
                            radar
                          </span>
                          <span>Live Map</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          SECTION 5: 3-STEP INTERACTIVE CLEAR-PATH PROTOCOL
      ====================================================================== */}
      <section
        id="clear-path-section"
        className="w-full py-14 lg:py-16 bg-[#FAF8F4] scroll-mt-[84px]"
      >
        <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin">
          {/* Section Title & Master Readiness Ring */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-secondary block mb-1">
                Interactive Pre-Visit Preparation · {cert.shortName}
              </span>
              <h2 className="text-headline-md font-headline-md text-primary">
                {t.protocolHeading}
              </h2>
              <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">
                {t.protocolSubtitle}
              </p>
            </div>

            {/* Master Readiness Bar with Celebratory 100% Burst */}
            <div
              className={`relative bg-surface-card p-4 rounded-2xl border shadow-sm flex items-center gap-4 shrink-0 transition-all duration-300 ${
                percent === 100
                  ? 'border-emerald-active/45 ring-2 ring-emerald-active/15'
                  : 'border-border-subtle'
              }`}
            >
              <ConfettiBurst triggerKey={confettiKey} />
              <div className="relative w-14 h-14 flex items-center justify-center">
                <svg className="w-14 h-14 -rotate-90" viewBox="0 0 48 48">
                  <circle
                    className="text-surface-container-high"
                    cx="24"
                    cy="24"
                    fill="none"
                    r="20"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <circle
                    className={
                      percent >= 60
                        ? 'text-emerald-active transition-all duration-500 ease-out'
                        : 'text-status-queued transition-all duration-500 ease-out'
                    }
                    cx="24"
                    cy="24"
                    fill="none"
                    r="20"
                    stroke="currentColor"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    strokeWidth="4"
                  />
                </svg>
                <span className="absolute font-title-lg text-[14px] font-bold text-primary tabular-nums">
                  <AnimatedNumber value={percent} suffix="%" />
                </span>
              </div>
              <div>
                <span className="block font-label-md text-label-md text-primary">
                  Dossier Readiness
                </span>
                <span
                  className={
                    percent === 100
                      ? 'text-label-sm font-label-sm text-emerald-active font-bold'
                      : percent >= 60
                        ? 'text-label-sm font-label-sm text-emerald-active font-semibold'
                        : 'text-label-sm font-label-sm text-status-queued font-semibold'
                  }
                >
                  {percent === 100
                    ? '100% Ready for 1-Trip Clearance'
                    : `${checkedCount} of ${totalDocs} Documents Ready`}
                </span>
              </div>
            </div>
          </div>

          {/* 3 Interactive Columns */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* STEP 1: SMART PRE-ARRIVAL DOSSIER */}
            <div className="bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-sm flex flex-col justify-between civic-card-hover hover:shadow-lg relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-saffron-accent to-secondary" />
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-saffron-subtle text-secondary font-headline-sm text-headline-sm tabular-nums">
                    1
                  </span>
                  <span className="text-label-sm font-label-sm text-secondary uppercase tracking-wider">
                    Pre-Arrival Dossier
                  </span>
                </div>
                <h3 className="text-title-lg font-title-lg text-primary mb-1">
                  Required Documents Matrix
                </h3>
                <p className="text-body-sm font-body-sm text-on-surface-variant mb-4">
                  Tick each item as you place the copy in your folder at home:
                </p>

                {/* Checklist Items */}
                <div className="space-y-3 mb-6">
                  {cert.documents.map((doc) => {
                    const isChecked = !!checkedDocs[doc.id];
                    return (
                      <label
                        key={doc.id}
                        className={`flex items-start gap-3 p-3 rounded-xl border transition-all duration-200 cursor-pointer group ${
                          isChecked
                            ? 'bg-emerald-subtle/45 border-emerald-active/25'
                            : 'bg-surface-container-low/60 border-transparent hover:bg-surface-container-low hover:border-border-subtle'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => onToggleDoc(doc.id)}
                          className={`w-5 h-5 rounded accent-emerald-active focus:ring-0 mt-0.5 cursor-pointer shrink-0 transition-transform ${
                            isChecked ? 'animate-check-pop' : ''
                          }`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`font-label-md text-label-md font-semibold transition-colors ${
                                isChecked ? 'text-emerald-active' : 'text-primary'
                              }`}
                            >
                              {doc.title}
                            </span>
                            <span
                              className={`text-label-sm font-label-sm px-1.5 py-0.5 rounded shrink-0 ${TONE_CLASSES[doc.tagTone]}`}
                            >
                              {doc.tag}
                            </span>
                          </div>
                          <p className="text-body-sm text-on-surface-variant mt-0.5">
                            {doc.description}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Xerox Counter Alert Card */}
              <div className="space-y-2">
                <div className="bg-saffron-subtle p-3.5 rounded-xl flex items-center gap-3">
                  <span className="material-symbols-outlined text-saffron-accent text-[24px] shrink-0">
                    savings
                  </span>
                  <div className="text-body-sm font-body-sm">
                    <span className="font-semibold text-secondary">
                      Avoid Tout Overcharging:
                    </span>
                    <p className="text-on-surface-variant text-label-sm font-label-sm font-normal">
                      Total {cert.photocopyCount} photocopies needed. Max fair cost ₹
                      {cert.fairXeroxCost}. Official fee is strictly ₹{cert.statutoryFee}.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('smart-document-checklist')}
                  className="w-full text-center text-label-sm text-secondary hover:text-primary font-semibold py-1 transition-colors"
                >
                  Open DigiLocker Fetch &amp; Cost Calculator →
                </button>
              </div>
            </div>

            {/* STEP 2: LIVE OFFICER ROSTER & DESK TRACKER */}
            <div className="bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-sm flex flex-col justify-between transition-all hover:shadow-lg relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-active to-tertiary-fixed-dim" />
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-emerald-subtle text-emerald-active font-headline-sm text-headline-sm tabular-nums">
                    2
                  </span>
                  <span className="text-label-sm font-label-sm text-emerald-active uppercase tracking-wider">
                    Live Biometric Roster
                  </span>
                </div>
                <h3 className="text-title-lg font-title-lg text-primary mb-1">
                  SDM &amp; Tehsildar Court Roster
                </h3>
                <p className="text-body-sm font-body-sm text-on-surface-variant mb-4">
                  Attendance verified via Aadhaar Biometric Attendance System (BAS):
                </p>

                {/* Officer Profile Card */}
                <div className="bg-surface-container-low rounded-xl p-4 mb-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-full bg-ashoka-navy text-on-primary flex items-center justify-center font-title-lg text-title-lg shrink-0">
                        {officer.initials}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-title-md text-title-md text-primary truncate">
                          {officer.name}
                        </h4>
                        <span className="text-label-sm font-label-sm text-on-surface-variant font-normal block">
                          {officer.designation}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-semibold shrink-0 ${
                        officer.status === 'PRESENT'
                          ? 'bg-emerald-subtle text-emerald-active'
                          : officer.status === 'IN HEARING'
                            ? 'bg-saffron-subtle text-secondary'
                            : 'bg-error-container text-error'
                      }`}
                    >
                      {officer.status}
                    </span>
                  </div>

                  {/* Court Timings & Real-time queue */}
                  <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-border-subtle/80 text-label-sm font-label-sm">
                    <div>
                      <span className="text-on-surface-variant block font-normal">
                        Court Hours:
                      </span>
                      <strong className="text-primary tabular-nums">
                        {officer.courtHours}
                      </strong>
                    </div>
                    <div>
                      <span className="text-on-surface-variant block font-normal">
                        Current Queue:
                      </span>
                      <strong className="text-secondary tabular-nums">
                        {Math.max(1, officer.queueCount - (isArrived ? 1 : 0))} Citizens Waiting
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Live Status & Substitute contingency */}
                <div className="space-y-3 mb-6">
                  <div className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="material-symbols-outlined text-primary text-[20px] shrink-0">
                        door_front
                      </span>
                      <span className="text-body-sm font-body-sm font-semibold text-primary truncate">
                        {cert.roomLabel}
                      </span>
                    </div>
                    <span className="text-label-sm font-label-sm text-on-surface-variant shrink-0">
                      {cert.deskLabel}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="material-symbols-outlined text-tertiary-container text-[20px] shrink-0">
                        person_check
                      </span>
                      <span className="text-body-sm font-body-sm text-on-surface truncate">
                        Designated Substitute Officer:
                      </span>
                    </div>
                    <span className="text-label-sm font-label-sm font-semibold text-primary shrink-0">
                      {officer.substitute}
                    </span>
                  </div>
                  <div className="px-3 py-2 rounded-lg bg-emerald-subtle/60 text-label-sm text-on-tertiary-fixed-variant flex items-center justify-between">
                    <span className="font-normal">Biometric Check-in:</span>
                    <span className="tabular-nums font-semibold">{officer.basPunchIn}</span>
                  </div>
                </div>
              </div>

              {/* Action Toggle Button */}
              <div className="pt-2 space-y-2">
                <button
                  onClick={handleRefreshDesk}
                  disabled={syncState === 'syncing'}
                  className={`w-full py-3 px-4 rounded-xl text-on-primary font-label-md text-label-md flex items-center justify-center gap-2 shadow-sm transition-all ${
                    syncState === 'synced'
                      ? 'bg-emerald-active hover:bg-emerald-active/90'
                      : 'bg-ashoka-navy hover:bg-primary'
                  }`}
                  type="button"
                >
                  <span
                    className={`material-symbols-outlined text-[18px] ${
                      syncState === 'syncing' ? 'animate-spin' : ''
                    }`}
                  >
                    {syncState === 'synced' ? 'check_circle' : 'update'}
                  </span>
                  <span className="truncate">
                    {syncState === 'syncing'
                      ? 'Syncing Biometric Gate Logs...'
                      : syncState === 'synced'
                        ? `Verified: Active in ${cert.roomCode} (${lastSyncTime || 'Just Now'})`
                        : 'Refresh Live Biometric Desk Status'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('live-officer-tracker')}
                  className="w-full text-center text-label-sm text-ashoka-navy hover:text-secondary font-semibold py-1 transition-colors"
                >
                  View All 8 Tehsil Officers Roster →
                </button>
              </div>
            </div>

            {/* STEP 3: INTERACTIVE INDOOR MAP & E-TOKEN */}
            <div className="bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-sm flex flex-col justify-between transition-all hover:shadow-lg relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-ashoka-navy to-secondary" />
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-surface-container-high text-primary font-headline-sm text-headline-sm tabular-nums">
                    3
                  </span>
                  <span className="text-label-sm font-label-sm text-primary uppercase tracking-wider">
                    Wayfinding &amp; Token
                  </span>
                </div>
                <h3 className="text-title-lg font-title-lg text-primary mb-1">
                  Virtual Wayfinder &amp; E-Token
                </h3>
                <p className="text-body-sm font-body-sm text-on-surface-variant mb-4">
                  Follow the verified indoor corridor directly to{' '}
                  <strong className="text-primary">{cert.roomCode}</strong>:
                </p>

                {/* Interactive Blueprint Map graphic */}
                <div className="relative bg-surface-container-low rounded-xl p-3 mb-4 overflow-hidden">
                  <div className="flex items-center justify-between text-label-sm font-label-sm text-on-surface-variant mb-2">
                    <span>District Tehsil Ground Floor</span>
                    <span className="text-emerald-active font-semibold">
                      Indoor Guide
                    </span>
                  </div>

                  {/* Schematic SVG Map */}
                  <svg
                    className="w-full h-36 bg-surface-card rounded-lg shadow-inner"
                    viewBox="0 0 320 160"
                    role="img"
                    aria-label="Schematic ground floor map of District Tehsil Complex"
                  >
                    <rect
                      fill="#f8fafc"
                      height="150"
                      rx="8"
                      stroke="#e2e8f0"
                      strokeDasharray="2 2"
                      strokeWidth="1.5"
                      width="310"
                      x="5"
                      y="5"
                    />
                    <g
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredRoom('room-09')}
                      onMouseLeave={() => setHoveredRoom(null)}
                      onClick={() => onNavigate('tehsil-desk-navigation')}
                    >
                      <rect fill="#ebf5ff" height="45" rx="4" width="70" x="15" y="20" />
                      <text
                        fill="#001e30"
                        fontFamily="Inter"
                        fontSize="9"
                        fontWeight="600"
                        textAnchor="middle"
                        x="50"
                        y="46"
                      >
                        Gate 2 Entry
                      </text>
                    </g>

                    <g
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredRoom('helpdesk')}
                      onMouseLeave={() => setHoveredRoom(null)}
                      onClick={() => onNavigate('tehsil-desk-navigation')}
                    >
                      <rect
                        fill={
                          cert.wayfinderHighlight === 'helpdesk' ? '#0A2540' : '#ebf5ff'
                        }
                        height="45"
                        rx="4"
                        width="90"
                        x="105"
                        y="20"
                      />
                      <text
                        fill={
                          cert.wayfinderHighlight === 'helpdesk' ? '#ffffff' : '#001e30'
                        }
                        fontFamily="Inter"
                        fontSize="9"
                        fontWeight="600"
                        textAnchor="middle"
                        x="150"
                        y="46"
                      >
                        Jan Seva Helpdesk
                      </text>
                    </g>

                    <g
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredRoom('room-07')}
                      onMouseLeave={() => setHoveredRoom(null)}
                      onClick={() => onNavigate('tehsil-desk-navigation')}
                    >
                      <rect fill="#ebf5ff" height="45" rx="4" width="90" x="215" y="20" />
                      <text
                        fill="#001e30"
                        fontFamily="Inter"
                        fontSize="9"
                        fontWeight="600"
                        textAnchor="middle"
                        x="260"
                        y="46"
                      >
                        Notary &amp; Stamps
                      </text>
                    </g>

                    <path
                      id="active-corridor-guide-path"
                      className="animate-route-dash"
                      d={activeMapRoute.path}
                      fill="none"
                      stroke="#FF7A00"
                      strokeDasharray="6 4"
                      strokeLinecap="round"
                      strokeWidth="3"
                    />

                    {/* Animated Guiding Arrowhead gliding along the indoor corridor path */}
                    <polygon points="-6.5,-5 7.5,0 -6.5,5 -3,0" fill="#FF7A00" stroke="#0A2540" strokeWidth="1.15">
                      <animateMotion
                        dur="2.4s"
                        repeatCount="indefinite"
                        rotate="auto"
                        path={activeMapRoute.path}
                      />
                    </polygon>

                    <g
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredRoom('room-04')}
                      onMouseLeave={() => setHoveredRoom(null)}
                      onClick={() => onNavigate('tehsil-desk-navigation')}
                    >
                      <rect
                        fill="#0A2540"
                        height="55"
                        rx="6"
                        width="100"
                        x="105"
                        y="90"
                      />
                      <text
                        fill="#ffffff"
                        fontFamily="Outfit"
                        fontSize="11"
                        fontWeight="700"
                        textAnchor="middle"
                        x="155"
                        y="115"
                      >
                        {cert.roomCode}
                      </text>
                      <text
                        fill="#b0c8eb"
                        fontFamily="Inter"
                        fontSize="8"
                        textAnchor="middle"
                        x="155"
                        y="130"
                      >
                        {cert.deskLabel} · Priority
                      </text>
                    </g>

                    <circle
                      className="animate-pin-ripple"
                      cx={activeMapRoute.pinX}
                      cy={activeMapRoute.pinY}
                      fill="none"
                      stroke="#059669"
                      strokeWidth="2"
                      r="7"
                    />
                    <circle
                      cx={activeMapRoute.pinX}
                      cy={activeMapRoute.pinY}
                      fill="#059669"
                      r="5"
                    />
                  </svg>
                  <p className="mt-1.5 text-[11px] text-on-surface-variant truncate">
                    {activeMapRoute.tip}
                  </p>
                </div>

                {/* Digital E-Token Generator Box */}
                <div
                  className={`bg-gradient-to-r from-saffron-subtle via-surface-card to-emerald-subtle p-3.5 rounded-xl border border-border-subtle/70 transition-all ${
                    isArrived ? 'ring-2 ring-emerald-active' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-label-sm font-label-sm text-secondary uppercase tracking-wider block">
                        Official Queue E-Token
                      </span>
                      <div className="text-headline-md font-headline-md text-primary tabular-nums">
                        {cert.defaultToken}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-label-sm font-label-sm text-on-surface-variant block">
                        Est. Window Time
                      </span>
                      <span className="text-title-md font-title-md text-emerald-active tabular-nums">
                        {isArrived ? 'PRIORITY (~6 mins)' : `~${cert.estWaitMins} mins`}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Arrive Check-in Toggle */}
              <div className="pt-3 space-y-2">
                <button
                  onClick={onToggleArrived}
                  className={`w-full py-3 px-4 rounded-xl text-on-primary font-label-md text-label-md flex items-center justify-center gap-2 shadow-sm transition-all ${
                    isArrived
                      ? 'bg-emerald-active hover:bg-emerald-active/90'
                      : 'bg-saffron-accent hover:bg-secondary'
                  }`}
                  type="button"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {isArrived ? 'verified' : 'pin_drop'}
                  </span>
                  <span className="truncate">
                    {isArrived
                      ? 'Check-In Confirmed · Priority Counter Alerted'
                      : 'Tap When at Tehsil Gate (I Have Arrived)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('tehsil-desk-navigation')}
                  className="w-full text-center text-label-sm text-ashoka-navy hover:text-secondary font-semibold py-1 transition-colors"
                >
                  Open Full 2-Floor Interactive Blueprint →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 6: KITCHEN-TABLE WHATSAPP SELF-SERVICE & PEER SHARE HUB
      ====================================================================== */}
      <section
        id="whatsapp-hub-section"
        className="relative w-full overflow-hidden py-14 lg:py-18 bg-[#0C1424] scroll-mt-[84px]"
      >
        <img
          src={GENERATED_IMAGES.bgWhatsappHomeStudio}
          alt="Warm sunlit Indian home study desk with document folders and smartphone"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
        />
        <div className="absolute inset-0 civic-warm-scrim pointer-events-none" />
        <div className="relative z-10 max-w-[1280px] mx-auto px-margin-mobile lg:px-margin">
          {/* High-Contrast Section Header over Warm Scrim */}
          <div className="max-w-3xl mb-10">
            <span className="text-xs font-bold uppercase tracking-[0.12em] text-tertiary-fixed block mb-2">
              Vernacular WhatsApp Self-Service · No Laptop Needed
            </span>
            <h2 className="text-headline-lg-mobile lg:text-headline-lg font-headline-lg text-white tracking-tight text-balance">
              {t.whatsappHeading}
            </h2>
            <p className="text-body-md font-body-md text-white/85 mt-2.5 leading-relaxed">
              Take a regular phone photo of your documents. Our GovEase WhatsApp AI checks clarity, extracts OCR details, and confirms validity before you step outside.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Visual Side: Citizen In Action */}
            <div className="lg:col-span-5 space-y-4">
              <div className="relative rounded-2xl overflow-hidden shadow-xl bg-ashoka-navy aspect-[4/3] border border-white/20">
                {!photoError ? (
                  <img
                    alt="Indian citizen home desk verifying documents via smartphone"
                    referrerPolicy="no-referrer"
                    onError={() => setPhotoError(true)}
                    className="w-full h-full object-cover"
                    src={GENERATED_IMAGES.bgWhatsappHomeStudio}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-ashoka-navy via-primary-container to-emerald-active/80 flex flex-col items-center justify-center p-8 text-on-primary text-center">
                    <span className="material-symbols-outlined text-[56px] text-tertiary-fixed mb-3">
                      smartphone
                    </span>
                    <span className="font-headline-sm text-headline-sm">
                      Verified Citizen WhatsApp Scan
                    </span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-primary/90 via-primary/25 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-on-primary">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-tertiary-fixed block mb-1">
                    Verified Citizen Experience
                  </span>
                  <p className="font-title-md text-title-md">
                    &ldquo;Scanned on WhatsApp at 8:00 AM, certificate approved by 1:30 PM.&rdquo;
                  </p>
                  <span className="text-label-sm font-label-sm text-surface-container-high font-normal">
                    — Sunita Meena, Bhopal
                  </span>
                </div>
              </div>

              {/* Quick trust metrics */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-surface-card shadow-sm flex items-center gap-3">
                  <span className="material-symbols-outlined text-emerald-active text-[26px] shrink-0">
                    lock
                  </span>
                  <div className="min-w-0">
                    <span className="block font-label-md text-label-md text-primary">
                      End-to-End Encrypted
                    </span>
                    <span className="text-label-sm font-label-sm text-on-surface-variant font-normal">
                      DigiLocker Ready
                    </span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-surface-card shadow-sm flex items-center gap-3">
                  <span className="material-symbols-outlined text-secondary text-[26px] shrink-0">
                    language
                  </span>
                  <div className="min-w-0">
                    <span className="block font-label-md text-label-md text-primary">
                      7+ Indian Languages
                    </span>
                    <span className="text-label-sm font-label-sm text-on-surface-variant font-normal">
                      Hindi, Tamil, Marathi +
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Side: Interactive WhatsApp Simulation + P2P Sharing Tool */}
            <div className="lg:col-span-7 space-y-6">
              {/* Interactive WhatsApp AI Document Upload Simulator */}
              <div className="bg-surface-card p-6 rounded-2xl shadow-xl relative overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border-subtle">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-emerald-active text-on-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[22px]">
                        smart_toy
                      </span>
                    </div>
                    <div>
                      <h3 className="font-title-md text-title-md text-primary">
                        GovEase WhatsApp Assistant
                      </h3>
                      <span className="text-label-sm font-label-sm text-emerald-active tabular-nums">
                        Official Bot · +91 90131 51515
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => void handleLocalFileUpload(e)}
                      className="sr-only"
                      data-testid="hub-whatsapp-file-input"
                    />
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-primary font-label-sm text-label-sm flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
                      type="button"
                      aria-label="Upload photo or PDF for instant optical scan"
                      title="Upload a photo or PDF from your device for instant optical pre-check"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        photo_camera
                      </span>
                      <span>Photo / PDF</span>
                    </button>
                    <button
                      onClick={() => void triggerScanSimulation()}
                      className="px-4 py-2 rounded-xl bg-emerald-active hover:bg-emerald-active/90 text-on-primary font-label-md text-label-md flex items-center gap-2 shadow-sm transition-all whitespace-nowrap cursor-pointer"
                      type="button"
                      data-testid="hub-whatsapp-demo-scan-btn"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        upload_file
                      </span>
                      <span>
                        {simStep === 'done' ? 'Re-Run Scan' : 'Try Demo Scan'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* WhatsApp Chat-style Preview area */}
                <div className="mt-4 p-4 rounded-xl bg-surface-container-low/80 space-y-3 font-body-sm text-body-sm">
                  <div className="flex items-start gap-2.5 max-w-[85%]">
                    <div className="w-7 h-7 rounded-full bg-emerald-active text-on-primary flex items-center justify-center shrink-0 text-[12px] font-bold">
                      AI
                    </div>
                    <div className="bg-surface-card p-3 rounded-2xl rounded-tl-none shadow-sm text-on-surface">
                      <p className="font-semibold text-primary mb-1">
                        {t.botGreeting}
                      </p>
                      <p>
                        Send a clear photo or PDF of your{' '}
                        <strong>Aadhaar Card</strong>, <strong>Ration Card</strong>, or{' '}
                        <strong>Self-Declaration</strong> to run instant on-device optical inspection for{' '}
                        <strong>{cert.shortName}</strong>.
                      </p>
                      <span className="text-[11px] text-on-surface-variant block mt-1 text-right tabular-nums">
                        08:14 AM
                      </span>
                    </div>
                  </div>

                  {(simStep === 'uploading' || simStep === 'done' || simStep === 'error') && (
                    <div className="flex items-end justify-end gap-2.5">
                      <div className="bg-saffron-subtle p-3 rounded-2xl rounded-tr-none shadow-sm text-on-surface max-w-[85%]">
                        {preparedScan?.isPdf ? (
                          <div className="flex items-center gap-2.5 p-2 rounded-lg bg-surface-card border border-border-subtle mb-2">
                            <span className="material-symbols-outlined text-[22px] text-error">
                              picture_as_pdf
                            </span>
                            <span className="text-xs font-bold text-primary truncate max-w-[180px]">
                              {uploadedFileName}
                            </span>
                          </div>
                        ) : (
                          uploadedPreview && (
                            <img
                              src={uploadedPreview}
                              alt="Uploaded document preview"
                              className="w-40 h-24 object-cover rounded-lg mb-2 border border-border-subtle"
                            />
                          )
                        )}
                        <div className="flex items-center gap-2 mb-1 text-secondary font-semibold">
                          <span className="material-symbols-outlined text-[16px]">
                            {preparedScan?.isPdf ? 'description' : 'image'}
                          </span>
                          <span className="truncate max-w-[200px]">
                            {uploadedFileName}
                          </span>
                        </div>
                        <p className="text-label-sm font-label-sm text-on-surface-variant font-normal">
                          {simStep === 'uploading'
                            ? 'Running Laplacian sharpness, lighting & WASM-32 integrity check...'
                            : simStep === 'error'
                              ? 'Scan validation failed'
                              : 'Inspected on-device · Private (never leaves browser)'}
                        </p>
                        <span className="text-[11px] text-on-surface-variant block mt-1 text-right tabular-nums">
                          08:15 AM ✓✓
                        </span>
                      </div>
                    </div>
                  )}

                  {simStep === 'error' && scanError && (
                    <div className="flex items-start gap-2.5 max-w-[92%]">
                      <div className="w-7 h-7 rounded-full bg-error text-white flex items-center justify-center shrink-0 text-[12px] font-bold">
                        !
                      </div>
                      <div className="bg-error-container/30 border border-error/30 p-3.5 rounded-2xl rounded-tl-none text-error text-xs font-medium w-full">
                        {scanError}
                      </div>
                    </div>
                  )}

                  {simStep === 'done' && preparedScan && (
                    <div
                      className="flex items-start gap-2.5 max-w-[92%]"
                      data-testid="hub-whatsapp-scan-result"
                    >
                      <div className="w-7 h-7 rounded-full bg-emerald-active text-on-primary flex items-center justify-center shrink-0 text-[12px] font-bold">
                        AI
                      </div>
                      <div className="bg-surface-card p-4 rounded-2xl rounded-tl-none shadow-md text-on-surface w-full border border-border-subtle">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <span
                            className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-bold ${
                              preparedScan.optics.verdict === 'REJECT_RISK'
                                ? 'bg-error-container/50 text-error'
                                : preparedScan.optics.verdict === 'NEEDS_FIX'
                                  ? 'bg-saffron-subtle text-saffron-accent'
                                  : 'bg-emerald-subtle text-emerald-active'
                            }`}
                          >
                            {preparedScan.optics.verdict === 'REJECT_RISK'
                              ? '✕ HIGH REJECTION RISK'
                              : preparedScan.optics.verdict === 'NEEDS_FIX'
                                ? '⚠ NEEDS FIX BEFORE VISIT'
                                : '✓ OPTICAL PRE-CHECK PASSED'}
                          </span>
                          <span className="text-label-sm font-label-sm text-primary font-semibold tabular-nums">
                            Clarity: {preparedScan.optics.overallClarityScore}%
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 mb-3 text-[11px] font-mono">
                          <div className="p-2 rounded-lg bg-surface-container-low text-center">
                            <span className="block text-on-surface-variant">Focus</span>
                            <strong className="text-primary">{preparedScan.optics.sharpnessScore}%</strong>
                          </div>
                          <div className="p-2 rounded-lg bg-surface-container-low text-center">
                            <span className="block text-on-surface-variant">Lighting</span>
                            <strong className="text-primary">{preparedScan.optics.brightnessScore}%</strong>
                          </div>
                          <div className="p-2 rounded-lg bg-surface-container-low text-center">
                            <span className="block text-on-surface-variant">Contrast</span>
                            <strong className="text-primary">{preparedScan.optics.contrastScore}%</strong>
                          </div>
                        </div>
                        <ul className="text-label-sm font-label-sm space-y-1.5 text-on-surface-variant mb-3 font-normal">
                          {preparedScan.optics.passedChecks.map((pt, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-1.5 text-primary"
                            >
                              <span className="material-symbols-outlined text-emerald-active text-[16px] shrink-0 mt-0.5">
                                check_circle
                              </span>
                              <span>{pt}</span>
                            </li>
                          ))}
                          {preparedScan.optics.issues.map((issue, idx) => (
                            <li
                              key={`issue-${idx}`}
                              className="flex items-start gap-1.5 text-saffron-accent"
                            >
                              <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">
                                warning
                              </span>
                              <span>{issue}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="p-2.5 rounded-lg bg-surface-container-low text-label-sm font-label-sm flex flex-wrap items-center justify-between gap-2">
                          <span className="font-normal">WASM-32 Integrity Dossier:</span>
                          <strong className="text-primary font-mono font-semibold">
                            {cert.dossierPrefix}-{preparedScan.wasmHex.slice(0, 6).toUpperCase()}
                          </strong>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between text-label-sm">
                  <span className="text-on-surface-variant font-normal">
                    Need live AI replies or multi-document OCR?
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('whatsapp-bot')}
                    className="text-emerald-active hover:underline font-semibold"
                  >
                    Open Full WhatsApp Desk →
                  </button>
                </div>
              </div>

              {/* Peer-to-Peer WhatsApp Anti-Bribery Share Tool */}
              <div className="bg-surface-card p-6 rounded-2xl shadow-xl relative">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-saffron-accent text-[22px]">
                      share_reviews
                    </span>
                    <h3 className="font-title-md text-title-md text-primary">
                      Help Neighbors Avoid Agent Fees
                    </h3>
                  </div>
                  <span className="text-label-sm font-label-sm text-emerald-active font-bold">
                    Community Share
                  </span>
                </div>
                <p className="text-body-sm font-body-sm text-on-surface-variant mb-4">
                  Share your official ₹{cert.statutoryFee} experience on your WhatsApp Status or family group:
                </p>

                {/* Live Preview Share Card */}
                <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle relative mb-4">
                  <p className="text-body-sm font-body-sm text-primary leading-relaxed">
                    {shareMessage}
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={handleCopyShare}
                    className="flex-1 min-w-[160px] py-3 px-4 rounded-xl bg-surface-container-high hover:bg-surface-container text-primary font-label-md text-label-md flex items-center justify-center gap-2 transition-all whitespace-nowrap"
                    type="button"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {copied ? 'done' : 'content_copy'}
                    </span>
                    <span>{copied ? 'Copied!' : 'Copy Message'}</span>
                  </button>
                  <button
                    onClick={() => onOpenShareModal(shareMessage)}
                    className="flex-1 min-w-[200px] py-3 px-4 rounded-xl bg-emerald-active hover:bg-emerald-active/90 text-on-primary font-label-md text-label-md flex items-center justify-center gap-2 shadow-sm transition-all whitespace-nowrap"
                    type="button"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      share
                    </span>
                    <span>Share to WhatsApp Status</span>
                  </button>
                </div>

                {copied && (
                  <div className="mt-3 bg-primary text-on-primary px-4 py-2 rounded-lg text-label-sm font-label-sm shadow-xl flex items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[16px] text-tertiary-fixed">
                      done
                    </span>
                    <span>Message copied to clipboard! Ready to paste.</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
