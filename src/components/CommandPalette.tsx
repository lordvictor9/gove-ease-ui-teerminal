import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BHUBANESWAR_OFFICES } from '../data/bhubaneswarOffices';
import {
  CERT_LIST,
  OFFICERS,
  TEHSIL_ROOMS,
  WELFARE_SCHEMES,
} from '../data/goveaseData';
import {
  CertId,
  NavPath,
  TrackedApplication,
  UiLayoutMode,
  UiThemeLayer,
  VaultDocument,
} from '../types';
import { runUniversalSearch } from '../utils/goveaseLogic';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  applications: TrackedApplication[];
  vaultDocs: VaultDocument[];
  themeLayer: UiThemeLayer;
  layoutMode: UiLayoutMode;
  onSelectCert: (certId: CertId) => void;
  onSelectActiveOffice: (officeId: string) => void;
  onNavigate: (path: NavPath) => void;
  onInspectApplication: (appId: string) => void;
  onChangeTheme: (theme: UiThemeLayer) => void;
  onChangeLayout: (mode: UiLayoutMode) => void;
  onOpenSos: () => void;
}

interface PaletteEntry {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  icon: string;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  applications,
  vaultDocs,
  themeLayer,
  layoutMode,
  onSelectCert,
  onSelectActiveOffice,
  onNavigate,
  onInspectApplication,
  onChangeTheme,
  onChangeLayout,
  onOpenSos,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim();
    if (!q) {
      return [
        {
          id: 'cmd-bbsr-offices',
          title: 'Open Bhubaneswar Government Offices Directory (14 Linked Offices)',
          subtitle: 'BMC, Bhubaneswar Tehsil, BDA, Sub-Collector, RTO, Police, Passport, Mo Seba & Odisha Portals',
          badge: 'Bhubaneswar',
          icon: 'account_balance',
          run: () => onNavigate('bhubaneswar-offices'),
        },
        {
          id: 'cmd-smart-apis',
          title: 'Open Smart Public APIs & Self-Learning Intelligence Hub',
          subtitle: 'Live PIN Code, Bank IFSC DBT, Open-Meteo Weather/AQI, Wikimedia Civic Wiki, INR FX & SLA Due Dates',
          badge: 'Live APIs',
          icon: 'hub',
          run: () => onNavigate('civic-intelligence-hub'),
        },
        {
          id: 'cmd-security-shield',
          title: 'Open Cybersecurity & Data Privacy Shield (Python + WASM + AES-256)',
          subtitle: 'Verhoeff Aadhaar PII redactor, AES-256-GCM vault encryption & HMAC-SHA256 dossier seals',
          badge: 'Security',
          icon: 'shield_lock',
          run: () => onNavigate('security-shield'),
        },
        {
          id: 'cmd-ai-desk',
          title: 'Open GovEase Neural AI Civic Desk (Copilot & Vision OCR)',
          subtitle: 'Live streaming civic assistant, multimodal document scanner, case planner & affidavit drafter',
          badge: 'Live AI',
          icon: 'neurology',
          run: () => onNavigate('ai-civic-copilot'),
        },
        {
          id: 'cmd-welfare',
          title: 'Check Welfare Eligibility & Schemes (myScheme)',
          subtitle: 'Match 8 Central & State schemes, ₹ benefit calculator & DigiLocker QR Pass',
          badge: 'Benefits',
          icon: 'volunteer_activism',
          run: () => onNavigate('welfare-eligibility'),
        },
        {
          id: 'cmd-grievance',
          title: 'Generate 3-Tier SLA Grievance Escalation Appeal',
          subtitle: 'Statutory SDM → District Collector → Lok Seva Commission appeal builder',
          badge: 'CPGRAMS',
          icon: 'gavel',
          run: () => onNavigate('welfare-eligibility'),
        },
        {
          id: 'cmd-maps',
          title: 'Open Real-Time Google Maps Civic Scanner',
          subtitle: 'Point-and-click scan Tehsils, Lok Seva Kendras & live routes',
          badge: 'Live Radar',
          icon: 'radar',
          run: () => onNavigate('live-maps-scanner'),
        },
        {
          id: 'cmd-vault',
          title: 'Open High-Capacity Citizen Vault (IndexedDB)',
          subtitle: `${vaultDocs.length} documents stored offline + JSON backup`,
          badge: 'Storage',
          icon: 'folder_managed',
          run: () => onNavigate('citizen-vault'),
        },
        {
          id: 'cmd-theme-vivid',
          title:
            themeLayer === 'vivid'
              ? 'Switch UI Layer → Official Tricolor Palette'
              : 'Switch UI Layer → Royal Vivid Palette',
          subtitle: 'Instant multi-layer civic interface restyle',
          badge: 'UI Layer',
          icon: 'palette',
          run: () => onChangeTheme(themeLayer === 'vivid' ? 'tricolor' : 'vivid'),
        },
        {
          id: 'cmd-theme-hc',
          title: 'Switch UI Layer → High-Contrast WCAG AAA',
          subtitle: 'Ultra-crisp contrast for bright sunlight & senior readability',
          badge: 'Accessibility',
          icon: 'contrast',
          run: () =>
            onChangeTheme(themeLayer === 'high-contrast' ? 'tricolor' : 'high-contrast'),
        },
        {
          id: 'cmd-layout-bento',
          title:
            layoutMode === 'bento'
              ? 'Switch Layout → Guided Citizen Hub'
              : 'Switch Layout → Bento Power Dashboard',
          subtitle: 'Toggle between step-by-step guide and multi-card Bento grid',
          badge: 'Layout UI',
          icon: 'dashboard',
          run: () => onChangeLayout(layoutMode === 'bento' ? 'guided' : 'bento'),
        },
        {
          id: 'cmd-sos',
          title: 'Report Bribery / Tout Demand (SOS 1915)',
          subtitle: 'Immediate anonymous vigilance alert',
          badge: 'Emergency',
          icon: 'shield_with_heart',
          run: () => onOpenSos(),
        },
      ];
    }

    const hits = runUniversalSearch({
      query: q,
      certs: CERT_LIST,
      officers: OFFICERS,
      rooms: TEHSIL_ROOMS,
      applications,
      vaultDocs,
      offices: BHUBANESWAR_OFFICES,
    });

    const iconByKind: Record<string, string> = {
      certificate: 'description',
      office: 'account_balance',
      officer: 'badge',
      room: 'meeting_room',
      application: 'track_changes',
      vault: 'folder_managed',
    };

    const lowerQ = q.toLowerCase();
    const schemeEntries: PaletteEntry[] = WELFARE_SCHEMES.filter((s) =>
      [
        s.name,
        s.ministry,
        s.benefitHeadline,
        s.summary,
        s.officialPortalLabel,
        ...s.allowedCategories,
      ]
        .join(' ')
        .toLowerCase()
        .includes(lowerQ)
    ).map((s) => ({
      id: `scheme-${s.id}`,
      title: s.name,
      subtitle: `${s.ministry} • ${s.benefitHeadline}`,
      badge: 'Scheme',
      icon: 'volunteer_activism',
      run: () => onNavigate('welfare-eligibility'),
    }));

    return [
      ...schemeEntries,
      ...hits.map((h) => ({
        id: h.id,
        title: h.title,
        subtitle: h.subtitle,
        badge: h.badge,
        icon: iconByKind[h.kind] ?? 'search',
        run: () => {
          if (h.kind === 'certificate' && h.certId) {
            onSelectCert(h.certId);
            onNavigate('find-certificates');
          } else if (h.kind === 'office' && h.officeId) {
            onSelectActiveOffice(h.officeId);
            onNavigate('bhubaneswar-offices');
          } else if (h.kind === 'officer') {
            onNavigate('live-officer-tracker');
          } else if (h.kind === 'room') {
            onNavigate('tehsil-desk-navigation');
          } else if (h.kind === 'application' && h.appId) {
            onInspectApplication(h.appId);
            onNavigate('my-application-tracker');
          } else if (h.kind === 'vault') {
            onNavigate('citizen-vault');
          }
        },
      })),
    ];
  }, [
    query,
    applications,
    vaultDocs,
    themeLayer,
    layoutMode,
    onSelectCert,
    onSelectActiveOffice,
    onNavigate,
    onInspectApplication,
    onChangeTheme,
    onChangeLayout,
    onOpenSos,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (entries.length ? (prev + 1) % entries.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        entries.length ? (prev - 1 + entries.length) % entries.length : 0
      );
    } else if (e.key === 'Enter' && entries[activeIndex]) {
      e.preventDefault();
      entries[activeIndex].run();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-ashoka-navy/65 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Universal Civic Search Command Palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-surface-card rounded-2xl shadow-2xl border border-border-subtle overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Row */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border-subtle bg-surface-container-low">
          <span className="material-symbols-outlined text-royal-indigo text-[22px]">
            search
          </span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 12 certificates, officers, Tehsil rooms, tokens, vault files, or UI actions..."
            className="flex-1 bg-transparent text-body-md text-on-surface placeholder:text-on-surface-variant focus:outline-none"
          />
          <kbd className="px-2 py-0.5 rounded bg-surface-card border border-border-subtle text-[11px] font-mono text-on-surface-variant">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="max-h-[420px] overflow-y-auto p-2 space-y-1">
          {entries.length === 0 ? (
            <div className="p-8 text-center text-body-sm text-on-surface-variant">
              No matches for &ldquo;{query}&rdquo;. Try searching{' '}
              <button
                type="button"
                onClick={() => setQuery('OBC')}
                className="text-royal-indigo font-bold underline cursor-pointer"
              >
                OBC
              </button>
              ,{' '}
              <button
                type="button"
                onClick={() => setQuery('UDID')}
                className="text-royal-indigo font-bold underline cursor-pointer"
              >
                UDID
              </button>
              ,{' '}
              <button
                type="button"
                onClick={() => setQuery('Room 04')}
                className="text-royal-indigo font-bold underline cursor-pointer"
              >
                Room 04
              </button>
              , or{' '}
              <button
                type="button"
                onClick={() => setQuery('Khatauni')}
                className="text-royal-indigo font-bold underline cursor-pointer"
              >
                Khatauni
              </button>
              .
            </div>
          ) : (
            entries.map((entry, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    entry.run();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-royal-indigo/10 text-primary'
                      : 'hover:bg-surface-container-low text-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-royal-indigo text-white'
                          : 'bg-surface-container-low text-ashoka-navy'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {entry.icon}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-label-md font-bold truncate">
                        {entry.title}
                      </div>
                      <div className="text-xs text-on-surface-variant truncate">
                        {entry.subtitle}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-container text-[11px] font-bold text-primary shrink-0">
                    {entry.badge}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-4 py-2 bg-surface-container-low border-t border-border-subtle flex items-center justify-between text-[11px] text-on-surface-variant">
          <span>Use ↑ ↓ arrows and Enter to jump anywhere instantly</span>
          <span className="font-mono font-semibold">GovEase Universal Index</span>
        </div>
      </div>
    </div>
  );
};
