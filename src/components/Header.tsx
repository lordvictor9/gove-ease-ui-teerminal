import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BHUBANESWAR_OFFICES } from '../data/bhubaneswarOffices';
import {
  LANGUAGE_OPTIONS,
  NAV_ITEMS,
  TRANSLATIONS,
} from '../data/goveaseData';
import {
  CertId,
  LanguageCode,
  NavPath,
  TrackedApplication,
  VaultDocument,
} from '../types';
import { computeScrollProgress } from '../utils/motionHelpers';

interface HeaderProps {
  activePath: NavPath;
  onNavigate: (path: NavPath) => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  onSelectCert: (certId: CertId) => void;
  activeOfficeId: string;
  onSelectActiveOffice: (officeId: string) => void;
  onRecordSearch?: (query: string) => void;
  onOpenVoiceSearch: () => void;
  onOpenCommandPalette: () => void;
  onOpenSos: () => void;
  onOpenProfile: () => void;
  applications: TrackedApplication[];
  vaultDocs: VaultDocument[];
  onInspectApplication: (appId: string) => void;
}

const PRIMARY_NAV: ReadonlyArray<{ path: NavPath; label: string }> = [
  { path: 'find-certificates', label: 'Certificates' },
  { path: 'bhubaneswar-offices', label: 'Offices' },
  { path: 'ai-civic-copilot', label: 'AI Desk' },
  { path: 'citizen-vault', label: 'Citizen Vault' },
  { path: 'security-shield', label: 'Security' },
];

const PRIMARY_PATH_SET = new Set<NavPath>(PRIMARY_NAV.map((n) => n.path));

export const Header: React.FC<HeaderProps> = ({
  activePath,
  onNavigate,
  language,
  onLanguageChange,
  activeOfficeId,
  onOpenCommandPalette,
  onOpenSos,
  onOpenProfile,
  applications,
}) => {
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const directoryRef = useRef<HTMLDivElement>(null);
  const t = TRANSLATIONS[language];

  const secondaryNavItems = useMemo(
    () => NAV_ITEMS.filter((item) => !PRIMARY_PATH_SET.has(item.path)),
    []
  );

  const activeOffice = useMemo(
    () =>
      BHUBANESWAR_OFFICES.find((o) => o.id === activeOfficeId) ??
      BHUBANESWAR_OFFICES[0],
    [activeOfficeId]
  );

  const isSecondaryActive = !PRIMARY_PATH_SET.has(activePath);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 12);
      setScrollProgress(
        computeScrollProgress(
          window.scrollY,
          document.documentElement.scrollHeight,
          window.innerHeight
        )
      );
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [activePath]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        directoryRef.current &&
        !directoryRef.current.contains(e.target as Node)
      ) {
        setDirectoryOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDirectoryOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleSelectNav = (path: NavPath) => {
    setDirectoryOpen(false);
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <header
      className={`fixed top-0 left-0 w-full z-50 transition-all duration-200 ${
        scrolled
          ? 'bg-[#FAF8F4]/95 backdrop-blur-xl border-b border-[#E7E1D6] shadow-[0_8px_28px_-16px_rgba(12,20,36,0.16)]'
          : 'bg-[#FAF8F4]/92 backdrop-blur-lg border-b border-[#E7E1D6]/85'
      }`}
    >
      {/* Subtle 2px Heritage Tricolor Architectural Hairline */}
      <div className="h-[2px] w-full tricolor-ribbon" aria-hidden="true" />

      {/* Strict Single-Row Three-Zone Architectural Top Bar (70px) */}
      <div className="h-[70px] max-w-[1280px] mx-auto px-margin-mobile lg:px-margin flex items-center justify-between gap-6 lg:gap-8">
        {/* Zone 1: Single-line Sovereign Wordmark */}
        <button
          type="button"
          onClick={() => handleSelectNav('find-certificates')}
          className="inline-flex items-center gap-2.5 shrink-0 whitespace-nowrap text-left group cursor-pointer"
        >
          <span className="w-8 h-8 rounded-lg bg-[#0C1424] text-[#D4913B] flex items-center justify-center border border-[#D4913B]/30 transition-transform duration-200 group-hover:scale-[1.03]">
            <span className="material-symbols-outlined text-[18px]">
              account_balance
            </span>
          </span>
          <span className="font-editorial text-[22px] font-semibold tracking-[-0.025em] text-[#0C1424] leading-none">
            GovEase
          </span>
        </button>

        {/* Zone 2: Clean Editorial Text Navigation (Zero Rainbow Pills) */}
        <nav
          aria-label="Primary Citizen Services"
          className="hidden lg:flex items-center gap-7 text-[14px] font-medium text-[#525866]"
        >
          {PRIMARY_NAV.map((item) => {
            const active = activePath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => handleSelectNav(item.path)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-2 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'text-[#0C1424] font-semibold'
                    : 'hover:text-[#0C1424]'
                }`}
              >
                <span>{item.label}</span>
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 bottom-0 h-[2px] rounded-full transition-all duration-200 ${
                    active
                      ? 'bg-[#C26D1F] opacity-100 scale-x-100'
                      : 'bg-[#0C1424]/25 opacity-0 scale-x-0'
                  }`}
                />
              </button>
            );
          })}

          {/* Structured Directory Popover for Remaining 10 Tools + Regional Settings */}
          <div ref={directoryRef} className="relative">
            <button
              type="button"
              aria-expanded={directoryOpen}
              onClick={() => setDirectoryOpen((v) => !v)}
              className={`relative py-2 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                directoryOpen || isSecondaryActive
                  ? 'text-[#0C1424] font-semibold'
                  : 'hover:text-[#0C1424]'
              }`}
            >
              <span>All Tools</span>
              <span
                className={`material-symbols-outlined text-[17px] transition-transform duration-200 ${
                  directoryOpen ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
              {isSecondaryActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-[#C26D1F]"
                />
              )}
            </button>

            {directoryOpen && (
              <div className="absolute right-0 top-[52px] w-[620px] rounded-2xl bg-white border border-[#E7E1D6] shadow-[0_28px_60px_-20px_rgba(12,20,36,0.22)] overflow-hidden z-50 animate-view-enter">
                <div className="p-5 grid grid-cols-2 gap-x-4 gap-y-1">
                  {secondaryNavItems.map((item) => {
                    const active = activePath === item.path;
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => handleSelectNav(item.path)}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0C1424] text-[#FAF8F4]'
                            : 'hover:bg-[#FAF8F4] text-[#0C1424]'
                        }`}
                      >
                        <span
                          className={`material-symbols-outlined text-[18px] shrink-0 ${
                            active ? 'text-[#D4913B]' : 'text-[#525866]'
                          }`}
                        >
                          {item.icon}
                        </span>
                        <span className="text-[13px] font-semibold truncate">
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Quiet Institutional Preferences Bar Inside Menu */}
                <div className="px-5 py-3.5 bg-[#FAF8F4] border-t border-[#E7E1D6] flex items-center justify-between gap-4 text-xs">
                  <div className="flex items-center gap-3 min-w-0 text-[#525866]">
                    <button
                      type="button"
                      onClick={() => handleSelectNav('bhubaneswar-offices')}
                      className="inline-flex items-center gap-1.5 text-[#0C1424] font-semibold hover:text-[#9A5518] truncate cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px] text-[#C26D1F]">
                        location_on
                      </span>
                      <span className="truncate">{activeOffice.shortName}</span>
                    </button>
                    <span className="text-[#D8D1C4]" aria-hidden="true">·</span>
                    <span className="whitespace-nowrap tabular-nums">
                      {t.helplineLabel} <strong className="text-[#0C1424]">1915</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <label className="inline-flex items-center gap-1.5 text-[#0C1424]">
                      <span className="material-symbols-outlined text-[15px] text-[#525866]">
                        translate
                      </span>
                      <select
                        aria-label="Select Language"
                        value={language}
                        onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
                        className="bg-white border border-[#E7E1D6] rounded-lg px-2 py-1 text-xs font-medium text-[#0C1424] focus:outline-none cursor-pointer"
                      >
                        {LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setDirectoryOpen(false);
                        onOpenSos();
                      }}
                      className="text-[#B91C1C] hover:underline font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Report SOS
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: Restrained Action Group (1 Dominant Primary Action + Quiet Icon Controls) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenSos}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">
              shield_with_heart
            </span>
            <span>SOS</span>
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open Citizen DigiLocker Profile"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#525866] hover:text-[#0C1424] hover:bg-[#EFEAE0]/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">person</span>
            <span className="font-mono text-[11px] tabular-nums text-[#0C1424]">
              {applications.length}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open Universal Search"
            className="h-9 px-4 rounded-lg bg-[#0C1424] hover:bg-[#19253C] text-[#FAF8F4] text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px] text-[#D4913B]">
              search
            </span>
            <span className="hidden sm:inline">Search</span>
            <span className="hidden sm:inline font-mono text-[10px] text-[#FAF8F4]/70 border border-white/15 rounded px-1 py-0.5 leading-none">
              ⌘K
            </span>
          </button>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden w-9 h-9 rounded-lg border border-[#E7E1D6] bg-white flex items-center justify-center text-[#0C1424] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">
              {mobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Navigation Sheet */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-t border-[#E7E1D6] px-4 py-4 max-h-[75vh] overflow-y-auto shadow-xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active = activePath === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleSelectNav(item.path)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0C1424] text-[#FAF8F4] font-semibold'
                      : 'text-[#0C1424] hover:bg-[#FAF8F4]'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[18px] ${
                      active ? 'text-[#D4913B]' : 'text-[#525866]'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-[#E7E1D6] flex flex-wrap items-center justify-between gap-3">
            <select
              aria-label="Select Language Mobile"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="bg-[#FAF8F4] border border-[#E7E1D6] rounded-lg px-3 py-1.5 text-xs font-semibold text-[#0C1424]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenSos();
              }}
              className="px-3 py-1.5 rounded-lg bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold cursor-pointer"
            >
              Report Bribery / SOS (1915)
            </button>
          </div>
        </div>
      )}

      {/* Subtle 1.5px Reading Progress Hairline */}
      <div className="h-[1.5px] w-full bg-transparent overflow-hidden" aria-hidden="true">
        <div
          className="h-full w-full origin-left bg-[#C26D1F] transition-transform duration-100 ease-out"
          style={{ transform: `scaleX(${scrollProgress})` }}
        />
      </div>
    </header>
  );
};
