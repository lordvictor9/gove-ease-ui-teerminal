import React, { useMemo, useRef, useState } from 'react';
import {
  CERT_LIST,
  CERTIFICATES,
  GENERATED_IMAGES,
  LIFE_EVENTS,
  OFFICERS,
  STITCH_ASSETS,
  TRANSLATIONS,
} from '../data/goveaseData';
import {
  BadgeTone,
  CertId,
  LanguageCode,
  LifeEventId,
  NavPath,
  UiLayoutMode,
  UiThemeLayer,
} from '../types';
import { filterCertificates } from '../utils/goveaseLogic';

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
  onOpenCommandPalette: () => void;
  onOpenPitchModal: () => void;
  onOpenTourModal: () => void;
  onOpenApplyModal: () => void;
  onOpenVoiceSearch: () => void;
  onOpenShareModal: (shareText: string) => void;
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
  onOpenCommandPalette,
  onOpenPitchModal,
  onOpenTourModal,
  onOpenApplyModal,
  onOpenVoiceSearch,
  onOpenShareModal,
  onNavigate,
}) => {
  const cert = CERTIFICATES[selectedCertId];
  const officer = OFFICERS.find((o) => o.id === cert.officerId) ?? OFFICERS[0];
  const t = TRANSLATIONS[language];

  const [searchInput, setSearchInput] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeLifeEvent, setActiveLifeEvent] = useState<LifeEventId>('all');

  // Live officer sync state
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'synced'>('idle');
  const [lastSyncTime, setLastSyncTime] = useState<string>('');

  // Schematic map quick highlight
  const [hoveredRoom, setHoveredRoom] = useState<string | null>(null);

  // WhatsApp direct simulator state
  const [simStep, setSimStep] = useState<'idle' | 'uploading' | 'done'>('idle');
  const [uploadedFileName, setUploadedFileName] = useState('Document_Aadhaar_Scan.jpg');
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Photo fallback
  const [photoError, setPhotoError] = useState(false);

  // Copy toast state
  const [copied, setCopied] = useState(false);

  const displayedSearch = searchInput !== null ? searchInput : cert.searchTitle;

  const filteredCerts = useMemo(
    () => filterCertificates(CERT_LIST, 'all', searchInput ?? ''),
    [searchInput]
  );

  const visibleEventCerts = useMemo(
    () => filterCertificates(CERT_LIST, activeLifeEvent, ''),
    [activeLifeEvent]
  );

  // Readiness progress calculation
  const totalDocs = cert.documents.length;
  const checkedCount = cert.documents.filter((d) => checkedDocs[d.id]).length;
  const percent = totalDocs > 0 ? Math.round((checkedCount / totalDocs) * 100) : 0;
  const circumference = 2 * Math.PI * 20; // 125.66
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  const savingsAmount = cert.typicalToutFee - cert.statutoryFee;
  const shareMessage = `📢 "Hey! Saved ₹${savingsAmount} at Bhopal Sadar Tehsil today using GovEase. Got my ${cert.shortName} in 1 trip without any middleman or bribe. Official fee is only ₹${cert.statutoryFee}! Check the room map and documents checklist here before you go: ${cert.shareLink}"`;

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

  const triggerScanSimulation = (fileName?: string, previewUrl?: string | null) => {
    if (fileName) setUploadedFileName(fileName);
    else setUploadedFileName('Document_Aadhaar_Scan.jpg');
    setUploadedPreview(previewUrl ?? null);
    setSimStep('uploading');
    window.setTimeout(() => {
      setSimStep('done');
    }, 850);
  };

  const handleLocalFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      triggerScanSimulation(
        file.name,
        typeof reader.result === 'string' ? reader.result : null
      );
    };
    reader.readAsDataURL(file);
  };

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareMessage);
    } catch {
      // Fallback for restricted iframe clipboard permissions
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
      {/* Pitch Demonstration Floating Bar */}
      <aside className="w-full bg-gradient-to-r from-primary via-ashoka-navy to-primary text-on-primary shadow-xl">
        <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-2.5 w-2.5 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-saffron-accent opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-saffron-accent" />
            </span>
            <span className="px-2 py-0.5 rounded bg-saffron-accent/20 text-saffron-accent font-label-sm text-label-sm uppercase tracking-wider shrink-0">
              Enterprise Demo
            </span>
            <p className="font-body-sm text-body-sm text-surface-container-high truncate">
              <span className="font-semibold text-on-primary">
                Mission Antyodaya AI Roster
              </span>{' '}
              • State IT Dept &amp; e-Governance Ready
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:flex items-center gap-3 text-label-sm font-label-sm text-surface-container-high mr-1 whitespace-nowrap">
              <span>
                ⚡ <strong className="text-tertiary-fixed tabular-nums">4.2h Saved</strong> / Citizen
              </span>
              <span className="text-surface-container-high/40">|</span>
              <span>
                🛡️ <strong className="text-tertiary-fixed">Zero Bribe</strong> Audit Trail
              </span>
            </div>
            <button
              onClick={onOpenTourModal}
              className="px-3 py-1 rounded-lg bg-surface-card/10 hover:bg-surface-card/20 text-on-primary text-label-sm font-label-sm flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer"
              type="button"
            >
              <span className="material-symbols-outlined text-[15px]">
                play_circle
              </span>
              <span>Interactive Tour</span>
            </button>
            <button
              onClick={onOpenPitchModal}
              className="px-3 py-1 rounded-lg bg-saffron-accent hover:bg-secondary text-on-primary text-label-sm font-label-sm flex items-center gap-1.5 shadow-md transition-all whitespace-nowrap cursor-pointer"
              type="button"
            >
              <span className="material-symbols-outlined text-[15px]">
                download
              </span>
              <span>GovTech Deck</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Interactive Search & Hero Header Module with Full-Bleed Architectural Backdrop */}
      <section
        id="hero-search-section"
        className="relative w-full overflow-hidden py-5 lg:py-7 bg-ashoka-navy"
      >
        {/* Full-bleed twilight civic sandstone colonnade backdrop */}
        <img
          src={GENERATED_IMAGES.bgParliamentGolden}
          alt="Twilight golden-hour Indian sandstone civic colonnades with reflecting pool"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 civic-hero-scrim" />

        <div className="relative z-10 max-w-[1280px] mx-auto px-margin-mobile lg:px-margin">
          {/* Top Statutory Fee Guarantee Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-emerald-active/25 backdrop-blur-md border border-emerald-active/45 text-white shadow-md">
              <span className="material-symbols-outlined text-[18px] text-emerald-subtle">
                verified_user
              </span>
              <span className="font-label-md text-label-md">
                Statutory Fee Guarantee:{' '}
                <strong className="tabular-nums text-marigold-gold">
                  Official Fee ₹{cert.statutoryFee} ONLY
                </strong>{' '}
                • No Middlemen • No Bribery
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-label-sm font-label-sm text-white/90">
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-sm border border-white/15">
                <span className="w-2 h-2 rounded-full bg-emerald-active" /> UIDAI e-KYC
              </span>
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-sm border border-white/15">
                <span className="w-2 h-2 rounded-full bg-saffron-accent" /> DigiLocker v2.4
              </span>
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-sm border border-white/15">
                <span className="w-2 h-2 rounded-full bg-marigold-gold" /> NIC State Cloud
              </span>
            </div>
          </div>

          {/* Main Frosted Luminous Search Card */}
          <div className="civic-glass-card p-4 sm:p-5 rounded-3xl shadow-2xl space-y-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-saffron-accent font-label-sm text-label-sm uppercase tracking-wider mb-1">
                  <span className="material-symbols-outlined text-[16px]">
                    auto_awesome
                  </span>
                  <span>
                    Intelligent Citizen Services Navigator • नागरिक सेवा मार्गदर्शिका
                  </span>
                </div>
                <h1 className="text-headline-lg-mobile sm:text-headline-lg font-headline-lg text-primary tracking-tight">
                  {t.heroTitle}
                </h1>
                <p className="text-body-sm font-body-sm text-on-surface-variant mt-0.5">
                  {t.heroSubtitle}
                </p>
              </div>

              {/* Quick stats badges */}
              <div className="flex items-center gap-3 shrink-0">
                <div className="bg-surface-container-low px-3.5 py-2 rounded-xl text-center">
                  <span className="block text-title-lg font-title-lg text-primary tabular-nums">
                    {cert.avgCounterTime}
                  </span>
                  <span className="text-label-sm font-label-sm text-on-surface-variant">
                    Avg. Counter Time
                  </span>
                </div>
                <div className="bg-surface-container-low px-3.5 py-2 rounded-xl text-center">
                  <span className="block text-title-lg font-title-lg text-emerald-active tabular-nums">
                    {cert.firstVisitApproval}
                  </span>
                  <span className="text-label-sm font-label-sm text-on-surface-variant">
                    1st Visit Approval
                  </span>
                </div>
              </div>
            </div>

            {/* Live Search Bar */}
            <div className="relative flex flex-col sm:flex-row items-center gap-2">
              <div className="relative w-full">
                <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant text-[24px]">
                  search
                </span>
                <input
                  value={displayedSearch}
                  onFocus={() => {
                    setDropdownOpen(true);
                  }}
                  onBlur={() => {
                    window.setTimeout(() => setDropdownOpen(false), 180);
                  }}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setDropdownOpen(true);
                  }}
                  className="w-full h-14 pl-12 pr-28 sm:pr-36 rounded-xl bg-surface-container-low text-on-surface text-body-md font-body-md focus:outline-none focus:bg-surface-card focus:ring-2 focus:ring-ashoka-navy/20 shadow-inner transition-colors"
                  placeholder="Search certificate e.g., Caste, Income, Land Mutation, Domicile..."
                  type="text"
                />
                <button
                  onClick={onOpenVoiceSearch}
                  className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-saffron-subtle text-secondary font-label-sm text-label-sm flex items-center gap-1.5 hover:bg-secondary-fixed transition-colors whitespace-nowrap"
                  type="button"
                >
                  <span className="material-symbols-outlined text-[18px]">mic</span>
                  <span className="hidden sm:inline">{t.voiceLabel}</span>
                </button>

                {dropdownOpen && searchInput !== null && (
                  <div className="absolute left-0 top-15 w-full bg-surface-card rounded-xl shadow-2xl border border-border-subtle z-30 overflow-hidden">
                    {filteredCerts.length === 0 ? (
                      <div className="p-3.5 text-body-sm text-on-surface-variant">
                        No certificate matched &ldquo;{searchInput}&rdquo;. Pick one of the popular certificates below.
                      </div>
                    ) : (
                      filteredCerts.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectCertificate(item.id);
                          }}
                          className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-surface-container-low text-left transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="material-symbols-outlined text-ashoka-navy text-[20px]">
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="text-label-md text-primary truncate">
                                {item.searchTitle}
                              </div>
                              <div className="text-label-sm text-on-surface-variant font-normal">
                                {item.roomLabel} • SLA: {item.slaDays} • Fee ₹{item.statutoryFee}
                              </div>
                            </div>
                          </div>
                          <span className="text-label-sm text-emerald-active shrink-0">
                            Select
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <button
                onClick={onOpenApplyModal}
                className="w-full sm:w-auto h-14 px-6 rounded-xl bg-ashoka-navy hover:bg-primary text-on-primary font-label-lg text-label-lg flex items-center justify-center gap-2 shadow-md transition-all shrink-0 whitespace-nowrap"
                type="button"
              >
                <span>{t.applyNow}</span>
                <span className="material-symbols-outlined text-[20px]">
                  arrow_forward
                </span>
              </button>
            </div>

            {/* Life-Event Category Switcher + 12 Services Directory */}
            <div className="pt-3 border-t border-border-subtle space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider">
                  Browse by Life Event • 12 Verified Civic Services:
                </span>
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  className="text-xs font-bold text-royal-indigo hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">keyboard_command_key</span>
                  Universal Search (⌘K)
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {LIFE_EVENTS.map((ev) => {
                  const active = activeLifeEvent === ev.id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setActiveLifeEvent(ev.id)}
                      className={
                        active
                          ? `px-3.5 py-2 rounded-xl bg-gradient-to-r ${ev.colorClass} text-white text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer`
                          : 'px-3.5 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer'
                      }
                    >
                      <span className="material-symbols-outlined text-[16px]">{ev.icon}</span>
                      <span>{ev.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Layout-aware Certificate Selector: Bento Power Grid vs Guided Colorful Pills */}
              {layoutMode === 'bento' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  {visibleEventCerts.map((item) => {
                    const active = item.id === selectedCertId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectCertificate(item.id)}
                        className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer ${
                          active
                            ? `bg-gradient-to-br ${item.accentGradient} text-white border-transparent shadow-lg scale-[1.01]`
                            : 'bg-surface-container-low/70 hover:bg-surface-card border-border-subtle text-on-surface hover:shadow-md'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span
                            className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                              active
                                ? 'bg-white/20 text-white'
                                : 'bg-surface-card text-ashoka-navy shadow-xs'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[18px]">
                              {item.icon}
                            </span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              active
                                ? 'bg-white/20 text-white'
                                : item.accentBadgeClass
                            }`}
                          >
                            Fee ₹{item.statutoryFee}
                          </span>
                        </div>
                        <div className="text-label-md font-bold leading-snug">
                          {item.shortName}
                        </div>
                        <div
                          className={`text-[11px] mt-1 ${
                            active ? 'text-white/85' : 'text-on-surface-variant'
                          }`}
                        >
                          {item.roomCode} • SLA {item.slaDays}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {visibleEventCerts.map((item) => {
                    const active = item.id === selectedCertId;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleSelectCertificate(item.id)}
                        className={
                          active
                            ? `px-3.5 py-2 rounded-full text-label-sm font-bold bg-gradient-to-r ${item.accentGradient} text-white shadow-md flex items-center gap-1.5 transition-all cursor-pointer`
                            : 'px-3.5 py-2 rounded-full text-label-sm font-label-sm bg-surface-container-low text-on-surface hover:bg-surface-container-high border border-border-subtle/70 transition-all flex items-center gap-1.5 cursor-pointer'
                        }
                        type="button"
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          {item.icon}
                        </span>
                        <span>{item.pillLabel}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Proactive Citizen Command Strip (Service NSW / DubaiNow / myScheme Inspired) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mt-5">
            <button
              type="button"
              onClick={() => onNavigate('my-application-tracker')}
              className="text-left p-4 rounded-2xl bg-white/12 hover:bg-white/18 backdrop-blur-md border border-white/20 text-white transition-all flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <span className="text-[11px] uppercase tracking-wider font-bold text-white/75 block">
                  Active Applications
                </span>
                <div className="text-xl font-extrabold tabular-nums mt-0.5">
                  {applicationsCount} Files Tracked
                </div>
                <span className="text-xs text-marigold-gold font-semibold">
                  Inspect live signatures →
                </span>
              </div>
              <span className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-marigold-gold text-[22px]">
                  track_changes
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('smart-document-checklist')}
              className="text-left p-4 rounded-2xl bg-white/12 hover:bg-white/18 backdrop-blur-md border border-white/20 text-white transition-all flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <span className="text-[11px] uppercase tracking-wider font-bold text-white/75 block">
                  Dossier Readiness
                </span>
                <div className="text-xl font-extrabold tabular-nums mt-0.5">
                  {checkedCount}/{totalDocs} Ready ({percent}%)
                </div>
                <span className="text-xs text-emerald-subtle font-semibold">
                  Fetch via DigiLocker →
                </span>
              </div>
              <span className="w-11 h-11 rounded-2xl bg-emerald-active/25 border border-emerald-active/40 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-emerald-subtle text-[22px]">
                  fact_check
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('citizen-vault')}
              className="text-left p-4 rounded-2xl bg-white/12 hover:bg-white/18 backdrop-blur-md border border-white/20 text-white transition-all flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <span className="text-[11px] uppercase tracking-wider font-bold text-white/75 block">
                  Offline Vault Storage
                </span>
                <div className="text-xl font-extrabold tabular-nums mt-0.5">
                  {vaultDocsCount} Docs • {bookmarksCount} Pins
                </div>
                <span className="text-xs text-white/85 font-semibold">
                  IndexedDB + Backup →
                </span>
              </div>
              <span className="w-11 h-11 rounded-2xl bg-peacock-teal/30 border border-peacock-teal/40 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-white text-[22px]">
                  folder_managed
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('welfare-eligibility')}
              className="text-left p-4 rounded-2xl bg-gradient-to-br from-saffron-accent via-marigold-gold to-saffron-accent text-ashoka-navy shadow-xl hover:brightness-105 transition-all flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-wider font-extrabold text-ashoka-navy/80 block">
                  Flagship myScheme Hub
                </span>
                <div className="text-lg font-extrabold leading-tight mt-0.5">
                  Eligibility &amp; Schemes
                </div>
                <span className="text-xs font-bold text-ashoka-navy/90">
                  QR Gate Pass &amp; 3-Tier Appeal →
                </span>
              </div>
              <span className="w-11 h-11 rounded-2xl bg-ashoka-navy text-marigold-gold flex items-center justify-center shrink-0 shadow-md">
                <span className="material-symbols-outlined text-[22px]">
                  volunteer_activism
                </span>
              </span>
            </button>
          </div>

          {/* Multi-Layer Workspace Bar (Theme Layers + UI Modes) & Premium Feature Launchers */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mt-5">
            {/* Architectural Visual Card + Theme/Layout Switcher */}
            <div className="lg:col-span-6 bg-surface-card rounded-2xl overflow-hidden border border-white/25 shadow-xl grid grid-cols-1 sm:grid-cols-12">
              <div className="sm:col-span-5 relative min-h-[160px] bg-ashoka-navy">
                <img
                  src={GENERATED_IMAGES.heroCivicComplex}
                  alt="Modern Indian District e-Governance & Tehsil Bhawan architectural complex"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ashoka-navy/90 to-transparent p-3 text-white">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-marigold-gold">
                    Adaptive Civic UI Layers
                  </div>
                  <div className="text-xs font-semibold">
                    Switch color depth &amp; layout density live
                  </div>
                </div>
              </div>
              <div className="sm:col-span-7 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-royal-indigo mb-1.5">
                    Color Palette Layer
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'tricolor', label: 'Tricolor' },
                        { id: 'vivid', label: 'Royal Vivid' },
                        { id: 'high-contrast', label: 'High Contrast' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeTheme(opt.id)}
                        className={
                          themeLayer === opt.id
                            ? 'px-2.5 py-1.5 rounded-lg bg-ashoka-navy text-white text-xs font-bold shadow-xs cursor-pointer'
                            : 'px-2.5 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold cursor-pointer'
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-peacock-teal mb-1.5">
                    Interface View Mode
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'guided', label: 'Guided Hub' },
                        { id: 'bento', label: 'Bento Grid' },
                        { id: 'senior', label: 'Senior Easy-Read' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeLayout(opt.id)}
                        className={
                          layoutMode === opt.id
                            ? 'px-2.5 py-1.5 rounded-lg bg-peacock-teal text-white text-xs font-bold shadow-xs cursor-pointer'
                            : 'px-2.5 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold cursor-pointer'
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Real-Time Google Maps Radar Launcher Card */}
            <button
              type="button"
              onClick={() => onNavigate('live-maps-scanner')}
              className="lg:col-span-3 group text-left bg-surface-card rounded-2xl overflow-hidden border border-border-subtle shadow-md hover:shadow-xl transition-all flex flex-col cursor-pointer"
            >
              <div className="h-24 relative overflow-hidden bg-ashoka-navy">
                <img
                  src={GENERATED_IMAGES.civicMapAerial}
                  alt="Aerial map of Indian Tehsil and civic offices"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-saffron-accent text-white text-[10px] font-bold uppercase tracking-wider shadow">
                  Live Google Maps
                </span>
              </div>
              <div className="p-3.5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-label-md font-bold text-primary flex items-center gap-1">
                    <span className="material-symbols-outlined text-[17px] text-saffron-accent">
                      radar
                    </span>
                    Point &amp; Click Radar
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Click anywhere in India to scan real Tehsils, CSCs &amp; live routes.
                  </p>
                </div>
                <span className="text-xs font-bold text-royal-indigo mt-2 inline-flex items-center gap-1">
                  Launch Maps Scanner →
                </span>
              </div>
            </button>

            {/* High-Capacity Citizen Vault Launcher Card */}
            <button
              type="button"
              onClick={() => onNavigate('citizen-vault')}
              className="lg:col-span-3 group text-left bg-surface-card rounded-2xl overflow-hidden border border-border-subtle shadow-md hover:shadow-xl transition-all flex flex-col cursor-pointer"
            >
              <div className="h-24 relative overflow-hidden bg-peacock-teal">
                <img
                  src={GENERATED_IMAGES.digilockerVaultHome}
                  alt="Citizen document vault storage"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-peacock-teal text-white text-[10px] font-bold uppercase tracking-wider shadow">
                  IndexedDB Vault
                </span>
              </div>
              <div className="p-3.5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-label-md font-bold text-primary flex items-center gap-1">
                    <span className="material-symbols-outlined text-[17px] text-peacock-teal">
                      folder_managed
                    </span>
                    Citizen Vault
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    {vaultDocsCount} docs &amp; {bookmarksCount} map bookmarks stored offline with JSON backup.
                  </p>
                </div>
                <span className="text-xs font-bold text-peacock-teal mt-2 inline-flex items-center gap-1">
                  Open Storage Hub →
                </span>
              </div>
            </button>
          </div>

          {/* Authoritative Statutory Act, Eligibility & Common Rejection Pitfalls Panel */}
          <div className="mt-5 bg-surface-card rounded-2xl p-5 border border-border-subtle shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 space-y-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-royal-indigo/10 text-royal-indigo">
                <span className="material-symbols-outlined text-[14px]">gavel</span>
                Statutory Authority &amp; Eligibility
              </div>
              <h3 className="text-title-md font-title-md text-primary">
                {cert.shortName} — Legal Basis
              </h3>
              <p className="text-xs font-semibold text-royal-indigo">
                {cert.statutoryAct}
              </p>
              <p className="text-body-sm text-on-surface-variant leading-relaxed">
                {cert.eligibilitySummary}
              </p>
            </div>
            <div className="lg:col-span-7 bg-sandstone-warm/60 rounded-xl p-4 border border-marigold-gold/25 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-saffron-accent flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]">warning</span>
                  Top Reasons Counters Reject {cert.shortName} Files (Avoid These!)
                </span>
                <span className="text-[11px] font-bold text-emerald-active bg-emerald-subtle px-2 py-0.5 rounded-full">
                  SLA: {cert.slaDays}
                </span>
              </div>
              <ul className="space-y-1.5 text-body-sm text-on-surface">
                {cert.rejectionPitfalls.map((pitfall, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-saffron-accent text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{pitfall}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Interactive Navigator Grid */}
      <section id="clear-path-section" className="w-full py-8 lg:py-12">
        <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin">
          {/* Section Title & Journey Indicator */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <div className="inline-flex items-center gap-2 text-label-sm font-label-sm text-secondary uppercase tracking-widest mb-1">
                <span className="w-2 h-2 rounded-full bg-saffron-accent" />
                Zero-Friction Citizen Flow
              </div>
              <h2 className="text-headline-md font-headline-md text-primary">
                {t.protocolHeading}
              </h2>
              <p className="text-body-sm font-body-sm text-on-surface-variant">
                {t.protocolSubtitle}
              </p>
            </div>

            {/* Master Readiness Bar */}
            <div className="bg-surface-card p-4 rounded-xl shadow-md flex items-center gap-4 shrink-0">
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
                      percent === 100
                        ? 'text-emerald-active transition-all duration-500'
                        : percent >= 60
                          ? 'text-emerald-active transition-all duration-500'
                          : 'text-status-queued transition-all duration-500'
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
                  {percent}%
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
                    ? '100% Ready! Guaranteed 1-Trip Clearance'
                    : `${checkedCount} of ${totalDocs} Documents Ready`}
                </span>
              </div>
            </div>
          </div>

          {/* 3 Columns Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* STEP 1: SMART PRE-ARRIVAL DOSSIER */}
            <div className="bg-surface-card rounded-2xl p-6 shadow-md flex flex-col justify-between transition-all hover:shadow-xl relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-saffron-accent to-secondary" />
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-saffron-subtle text-secondary font-headline-sm text-headline-sm tabular-nums">
                    1
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-saffron-subtle text-secondary text-label-sm font-label-sm">
                    Pre-Arrival Dossier
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h3 className="text-title-lg font-title-lg text-primary">
                    Required Documents Matrix
                  </h3>
                </div>
                <p className="text-body-sm font-body-sm text-on-surface-variant mb-4">
                  Click checkboxes as you verify each physical copy at home:
                </p>

                {/* Checklist Items */}
                <div className="space-y-3 mb-6">
                  {cert.documents.map((doc) => {
                    const isChecked = !!checkedDocs[doc.id];
                    return (
                      <label
                        key={doc.id}
                        className="flex items-start gap-3 p-3 rounded-xl bg-surface-container-low/60 hover:bg-surface-container-low transition-colors cursor-pointer group"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => onToggleDoc(doc.id)}
                          className="w-5 h-5 rounded accent-emerald-active focus:ring-0 mt-0.5 cursor-pointer shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`font-label-md text-label-md font-semibold ${
                                isChecked ? 'text-primary' : 'text-primary'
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
                      Avoid Tout Extortion:
                    </span>
                    <p className="text-on-surface-variant text-label-sm font-label-sm font-normal">
                      Total {cert.photocopyCount} photocopies needed. Max fair cost ₹
                      {cert.fairXeroxCost}. Refuse any demands above ₹{cert.statutoryFee}{' '}
                      official fee.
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
            <div className="bg-surface-card rounded-2xl p-6 shadow-md flex flex-col justify-between transition-all hover:shadow-xl relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-active to-tertiary-fixed-dim" />
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-emerald-subtle text-emerald-active font-headline-sm text-headline-sm tabular-nums">
                    2
                  </span>
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-subtle text-emerald-active text-label-sm font-label-sm">
                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-active animate-pulse" />
                    <span>Active Tehsil Roster</span>
                  </div>
                </div>
                <h3 className="text-title-lg font-title-lg text-primary mb-1">
                  SDM &amp; Tehsildar Court Roster
                </h3>
                <p className="text-body-sm font-body-sm text-on-surface-variant mb-4">
                  Real-time attendance confirmed via Aadhaar Biometric Attendance System (BAS):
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
            <div className="bg-surface-card rounded-2xl p-6 shadow-md flex flex-col justify-between transition-all hover:shadow-xl relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-ashoka-navy to-secondary" />
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-surface-container-high text-primary font-headline-sm text-headline-sm tabular-nums">
                    3
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-surface-container-high text-primary text-label-sm font-label-sm">
                    Tehsil Wayfinding &amp; Token
                  </span>
                </div>
                <h3 className="text-title-lg font-title-lg text-primary mb-1">
                  Virtual Wayfinder &amp; E-Token
                </h3>
                <p className="text-body-sm font-body-sm text-on-surface-variant mb-4">
                  Follow the verified walkpath to bypass middleman desks directly to{' '}
                  <strong className="text-primary">{cert.roomCode}</strong>:
                </p>

                {/* Interactive Blueprint Map graphic */}
                <div className="relative bg-surface-container-low rounded-xl p-3 mb-4 overflow-hidden">
                  <div className="flex items-center justify-between text-label-sm font-label-sm text-on-surface-variant mb-2">
                    <span>District Tehsil Complex Ground Floor</span>
                    <span className="text-emerald-active font-semibold">
                      GPS Active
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
                    {/* Gate 2 Entry */}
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

                    {/* Jan Seva Helpdesk */}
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

                    {/* Notary & Stamps */}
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

                    {/* Corridor Walkpath */}
                    <path
                      d={activeMapRoute.path}
                      fill="none"
                      stroke="#FF7A00"
                      strokeDasharray="4 3"
                      strokeWidth="3"
                    />

                    {/* Room 04 Destination */}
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
                        {cert.deskLabel} • Priority
                      </text>
                    </g>

                    {/* Animated Destination Pin */}
                    <circle
                      className="animate-ping opacity-75"
                      cx={activeMapRoute.pinX}
                      cy={activeMapRoute.pinY}
                      fill="#059669"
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
                  className={`bg-gradient-to-r from-saffron-subtle via-surface-card to-emerald-subtle p-3.5 rounded-xl shadow-sm transition-all ${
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
                  className={`w-full py-3 px-4 rounded-xl text-on-primary font-label-md text-label-md flex items-center justify-center gap-2 shadow-md transition-all ${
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
                      ? '✓ Check-In Confirmed! Priority Counter Alerted'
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

      {/* Digital WhatsApp Direct Upload & Peer-to-Peer Hub with Atmospheric Home Studio Backdrop */}
      <section
        id="whatsapp-hub-section"
        className="relative w-full overflow-hidden py-10 lg:py-16 bg-surface-container-low"
      >
        <img
          src={GENERATED_IMAGES.bgWhatsappHomeStudio}
          alt="Warm sunlit Indian home study desk with document folders and smartphone"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
        />
        <div className="absolute inset-0 civic-warm-scrim pointer-events-none" />
        <div className="relative z-10 max-w-[1280px] mx-auto px-margin-mobile lg:px-margin">
          {/* Section Header */}
          <div className="max-w-3xl mb-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-subtle text-label-sm font-label-sm text-emerald-active uppercase tracking-wider mb-2.5 shadow-xs">
              <span className="material-symbols-outlined text-[18px]">forum</span>
              <span>Vernacular WhatsApp Self-Service Gateway</span>
            </div>
            <h2 className="text-display-lg-mobile lg:text-headline-lg font-headline-lg text-primary tracking-tight">
              {t.whatsappHeading}
            </h2>
            <p className="text-body-md font-body-md text-on-surface-variant mt-2">
              Take a regular phone photo of your documents. Our GovEase WhatsApp AI instantly checks clarity, extracts OCR details, and confirms validity before you leave home.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Visual Side: Citizen In Action */}
            <div className="lg:col-span-5 space-y-4">
              <div className="relative rounded-2xl overflow-hidden shadow-xl bg-ashoka-navy aspect-[4/3]">
                {!photoError ? (
                  <img
                    alt="Indian citizen woman smiling at home table verifying documents via smartphone"
                    referrerPolicy="no-referrer"
                    onError={() => setPhotoError(true)}
                    className="w-full h-full object-cover"
                    src={STITCH_ASSETS.citizenWomanUrl}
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
                <div className="absolute inset-0 bg-gradient-to-t from-primary/85 via-primary/20 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-on-primary">
                  <span className="px-2.5 py-1 rounded bg-emerald-active text-on-primary font-label-sm text-label-sm uppercase tracking-wide inline-block mb-1">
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
                  <span className="material-symbols-outlined text-emerald-active text-[28px] shrink-0">
                    lock
                  </span>
                  <div className="min-w-0">
                    <span className="block font-label-md text-label-md text-primary">
                      End-to-End Encrypted
                    </span>
                    <span className="text-label-sm font-label-sm text-on-surface-variant font-normal">
                      DigiLocker Certified API
                    </span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-surface-card shadow-sm flex items-center gap-3">
                  <span className="material-symbols-outlined text-secondary text-[28px] shrink-0">
                    language
                  </span>
                  <div className="min-w-0">
                    <span className="block font-label-md text-label-md text-primary">
                      12 Indian Languages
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
              <div className="bg-surface-card p-6 rounded-2xl shadow-lg relative overflow-hidden">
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
                      <span className="text-label-sm font-label-sm text-emerald-active flex items-center gap-1 tabular-nums">
                        <span className="w-2 h-2 rounded-full bg-emerald-active" /> Official Bot: +91 90131 51515
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLocalFileUpload}
                      className="hidden"
                    />
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-primary font-label-sm text-label-sm flex items-center gap-1.5 transition-all"
                      type="button"
                      title="Upload an actual photo from your device to test OCR preview"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        photo_camera
                      </span>
                      <span className="hidden sm:inline">Upload Photo</span>
                    </button>
                    <button
                      onClick={() => triggerScanSimulation()}
                      className="px-4 py-2 rounded-xl bg-emerald-active hover:bg-emerald-active/90 text-on-primary font-label-md text-label-md flex items-center gap-2 shadow-sm transition-all whitespace-nowrap"
                      type="button"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        upload_file
                      </span>
                      <span>
                        {simStep === 'done' ? 'Re-Run Scan' : 'Simulate Phone Scan'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* WhatsApp Chat-style Preview area */}
                <div className="mt-4 p-4 rounded-xl bg-surface-container-low/80 space-y-3 font-body-sm text-body-sm">
                  {/* Initial Bot Greeting */}
                  <div className="flex items-start gap-2.5 max-w-[85%]">
                    <div className="w-7 h-7 rounded-full bg-emerald-active text-on-primary flex items-center justify-center shrink-0 text-[12px] font-bold">
                      AI
                    </div>
                    <div className="bg-surface-card p-3 rounded-2xl rounded-tl-none shadow-sm text-on-surface">
                      <p className="font-semibold text-primary mb-1">
                        {t.botGreeting}
                      </p>
                      <p>
                        Please send a clear photo of your{' '}
                        <strong>Aadhaar Card</strong> or{' '}
                        <strong>Ration Card</strong> to start instant verification for{' '}
                        <strong>{cert.shortName}</strong>.
                      </p>
                      <span className="text-[11px] text-on-surface-variant block mt-1 text-right tabular-nums">
                        08:14 AM
                      </span>
                    </div>
                  </div>

                  {/* Simulated User Message */}
                  {(simStep === 'uploading' || simStep === 'done') && (
                    <div className="flex items-end justify-end gap-2.5">
                      <div className="bg-saffron-subtle p-3 rounded-2xl rounded-tr-none shadow-sm text-on-surface max-w-[85%]">
                        {uploadedPreview && (
                          <img
                            src={uploadedPreview}
                            alt="Uploaded document preview"
                            className="w-40 h-24 object-cover rounded-lg mb-2 border border-border-subtle"
                          />
                        )}
                        <div className="flex items-center gap-2 mb-1 text-secondary font-semibold">
                          <span className="material-symbols-outlined text-[16px]">
                            image
                          </span>
                          <span className="truncate max-w-[200px]">
                            {uploadedFileName}
                          </span>
                        </div>
                        <p className="text-label-sm font-label-sm text-on-surface-variant font-normal">
                          {simStep === 'uploading'
                            ? 'Uploading & running OCR clarity scan...'
                            : 'Sent via WhatsApp camera'}
                        </p>
                        <span className="text-[11px] text-on-surface-variant block mt-1 text-right tabular-nums">
                          08:15 AM ✓✓
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Dynamic AI Verification Report Card */}
                  {simStep === 'done' && (
                    <div className="flex items-start gap-2.5 max-w-[92%]">
                      <div className="w-7 h-7 rounded-full bg-emerald-active text-on-primary flex items-center justify-center shrink-0 text-[12px] font-bold">
                        AI
                      </div>
                      <div className="bg-surface-card p-4 rounded-2xl rounded-tl-none shadow-md text-on-surface w-full">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <span className="px-2 py-0.5 rounded bg-emerald-subtle text-emerald-active font-label-sm text-label-sm font-bold">
                            ✓ PRE-FLIGHT AUDIT PASSED
                          </span>
                          <span className="text-label-sm font-label-sm text-on-surface-variant tabular-nums">
                            Clarity: 98.4%
                          </span>
                        </div>
                        <ul className="text-label-sm font-label-sm space-y-1.5 text-on-surface-variant mb-3 font-normal">
                          {cert.botAuditPoints.map((pt, idx) => (
                            <li
                              key={idx}
                              className="flex items-center gap-1.5 text-primary"
                            >
                              <span className="material-symbols-outlined text-emerald-active text-[16px] shrink-0">
                                check_circle
                              </span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="p-2.5 rounded-lg bg-surface-container-low text-label-sm font-label-sm flex flex-wrap items-center justify-between gap-2">
                          <span className="font-normal">Generated File Dossier ID:</span>
                          <strong className="text-primary font-mono font-semibold">
                            {cert.dossierPrefix}-9908
                          </strong>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between text-label-sm">
                  <span className="text-on-surface-variant font-normal">
                    Need multi-document chat or Hindi bot replies?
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
              <div className="bg-surface-card p-6 rounded-2xl shadow-lg relative">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-saffron-accent text-[22px]">
                      share_reviews
                    </span>
                    <h3 className="font-title-md text-title-md text-primary">
                      Spread the Word: Peer-to-Peer Citizen Alert
                    </h3>
                  </div>
                  <span className="text-label-sm font-label-sm text-emerald-active bg-emerald-subtle px-2 py-0.5 rounded">
                    Community Power
                  </span>
                </div>
                <p className="text-body-sm font-body-sm text-on-surface-variant mb-4">
                  Help your neighbors avoid agent fees. Share your official ₹
                  {cert.statutoryFee} success story on your WhatsApp Status or family group:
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
                    className="flex-1 min-w-[160px] py-3 px-4 rounded-xl bg-surface-container-high hover:bg-surface-container text-primary font-label-md text-label-md flex items-center justify-center gap-2 transition-all"
                    type="button"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {copied ? 'done' : 'content_copy'}
                    </span>
                    <span>{copied ? 'Copied!' : 'Copy Message'}</span>
                  </button>
                  <button
                    onClick={() => onOpenShareModal(shareMessage)}
                    className="flex-1 min-w-[200px] py-3 px-4 rounded-xl bg-emerald-active hover:bg-emerald-active/90 text-on-primary font-label-md text-label-md flex items-center justify-center gap-2 shadow-md transition-all"
                    type="button"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      share
                    </span>
                    <span>Share to WhatsApp Status</span>
                  </button>
                </div>

                {/* Toast alert for copied text */}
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
