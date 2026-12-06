import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  CERT_LIST,
  LANGUAGE_OPTIONS,
  NAV_ITEMS,
  OFFICERS,
  STITCH_ASSETS,
  TEHSIL_ROOMS,
  TRANSLATIONS,
} from '../data/goveaseData';
import {
  CertId,
  LanguageCode,
  NavPath,
  TrackedApplication,
  VaultDocument,
} from '../types';
import { runUniversalSearch } from '../utils/goveaseLogic';

interface HeaderProps {
  activePath: NavPath;
  onNavigate: (path: NavPath) => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  onSelectCert: (certId: CertId) => void;
  onOpenVoiceSearch: () => void;
  onOpenCommandPalette: () => void;
  onOpenSos: () => void;
  onOpenProfile: () => void;
  applications: TrackedApplication[];
  vaultDocs: VaultDocument[];
  onInspectApplication: (appId: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activePath,
  onNavigate,
  language,
  onLanguageChange,
  onSelectCert,
  onOpenVoiceSearch,
  onOpenCommandPalette,
  onOpenSos,
  onOpenProfile,
  applications,
  vaultDocs,
  onInspectApplication,
}) => {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const t = TRANSLATIONS[language];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const universalHits = useMemo(() => {
    if (!query.trim()) return [];
    return runUniversalSearch({
      query,
      certs: CERT_LIST,
      officers: OFFICERS,
      rooms: TEHSIL_ROOMS,
      applications,
      vaultDocs,
    });
  }, [query, applications, vaultDocs]);

  const hasResults = universalHits.length > 0;

  return (
    <header className="fixed top-0 left-0 w-full z-50 bg-surface/95 backdrop-blur-md shadow-[0_2px_12px_rgba(10,37,64,0.08)]">
      {/* Official Tricolor Ribbon Accent */}
      <div className="h-[3px] w-full tricolor-ribbon" />
      {/* Top Utility Bar */}
      <div className="bg-ashoka-navy text-on-primary px-margin-mobile lg:px-margin py-space-xs">
        <div className="max-w-[1280px] mx-auto flex items-center justify-between text-label-sm font-label-sm">
          <div className="flex items-center gap-space-sm min-w-0">
            <span className="inline-block w-2 h-2 rounded-full bg-saffron-accent shrink-0" />
            <span className="tracking-wide uppercase font-label-sm text-label-sm truncate">
              Digital India • Citizen Service Navigator
            </span>
            <span className="hidden md:inline text-on-primary/60">|</span>
            <span className="hidden md:inline text-on-primary/80 whitespace-nowrap">
              Government of India Public Access Portal
            </span>
          </div>

          <div className="flex items-center gap-space-md shrink-0">
            <div className="flex items-center gap-space-xs bg-primary/40 px-space-sm py-0.5 rounded">
              <span className="material-symbols-outlined text-[14px] text-tertiary-fixed">
                translate
              </span>
              <select
                aria-label="Select Language"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
                className="bg-transparent text-on-primary text-label-sm font-label-sm focus:outline-none cursor-pointer pr-space-xs"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option
                    key={opt.code}
                    value={opt.code}
                    className="text-on-surface bg-surface"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="hidden sm:flex items-center gap-space-xs text-on-primary/90 whitespace-nowrap">
              <span className="material-symbols-outlined text-[15px] text-saffron-accent">
                support_agent
              </span>
              <span>
                {t.helplineLabel} <strong className="tabular-nums">1915</strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Header Row */}
      <div className="h-20 max-w-[1280px] mx-auto px-margin-mobile lg:px-margin flex items-center justify-between gap-space-md">
        <button
          type="button"
          onClick={() => onNavigate('find-certificates')}
          className="flex items-center gap-space-md shrink-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron-accent rounded-lg p-1 -ml-1"
        >
          {!logoError ? (
            <img
              alt="GovEase Logo"
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="h-8 w-auto object-contain"
              src={STITCH_ASSETS.logoUrl}
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-ashoka-navy text-on-primary flex items-center justify-center shadow-sm">
              <span className="material-symbols-outlined text-[20px] text-saffron-accent">
                account_balance
              </span>
            </div>
          )}
          <div className="flex flex-col">
            <span className="text-title-lg font-title-lg text-primary tracking-tight leading-none">
              GovEase
            </span>
            <span className="text-label-sm font-label-sm text-secondary uppercase tracking-wider mt-0.5">
              {t.brandSub}
            </span>
          </div>
        </button>

        {/* Center Global Search + Cmd+K Command Palette */}
        <div
          ref={searchWrapperRef}
          className="hidden md:flex flex-1 max-w-lg mx-space-md relative"
        >
          <div className="relative w-full">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">
              search
            </span>
            <input
              type="text"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchFocused(true);
              }}
              className="w-full h-11 pl-10 pr-24 rounded-xl bg-surface-container-low text-on-surface text-body-sm font-body-sm placeholder:text-on-surface-variant focus:outline-none focus:bg-surface-card focus:ring-2 focus:ring-royal-indigo/25 shadow-[inset_0_1px_2px_rgba(10,37,64,0.06)] transition-colors"
              placeholder="Search 12 certificates, officers, rooms, tokens, vault..."
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title="Open Universal Command Palette (Ctrl/Cmd + K)"
                className="px-2 py-1 rounded-lg bg-surface-card border border-border-subtle hover:border-royal-indigo text-[11px] font-mono font-bold text-primary transition-colors cursor-pointer"
              >
                ⌘K
              </button>
              <button
                aria-label="Voice Search"
                onClick={onOpenVoiceSearch}
                className="text-saffron-accent hover:text-secondary p-1 rounded transition-colors cursor-pointer"
                type="button"
              >
                <span className="material-symbols-outlined text-[20px]">mic</span>
              </button>
            </div>
          </div>

          {searchFocused && query.trim().length > 0 && (
            <div className="absolute top-13 left-0 w-full bg-surface-card rounded-xl shadow-2xl border border-border-subtle overflow-hidden z-50">
              {!hasResults ? (
                <div className="p-4 text-body-sm text-on-surface-variant">
                  No direct matches for &ldquo;{query}&rdquo;. Try{' '}
                  <button
                    type="button"
                    onClick={() => setQuery('OBC')}
                    className="text-secondary font-semibold underline cursor-pointer"
                  >
                    OBC
                  </button>
                  ,{' '}
                  <button
                    type="button"
                    onClick={() => setQuery('Room 04')}
                    className="text-secondary font-semibold underline cursor-pointer"
                  >
                    Room 04
                  </button>
                  , or{' '}
                  <button
                    type="button"
                    onClick={() => setQuery('Khatauni')}
                    className="text-secondary font-semibold underline cursor-pointer"
                  >
                    Khatauni
                  </button>
                  .
                </div>
              ) : (
                <div className="divide-y divide-border-subtle max-h-80 overflow-y-auto p-1.5">
                  {universalHits.slice(0, 8).map((hit) => (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => {
                        if (hit.kind === 'certificate' && hit.certId) {
                          onSelectCert(hit.certId);
                          onNavigate('find-certificates');
                        } else if (hit.kind === 'officer') {
                          onNavigate('live-officer-tracker');
                        } else if (hit.kind === 'room') {
                          onNavigate('tehsil-desk-navigation');
                        } else if (hit.kind === 'application' && hit.appId) {
                          onInspectApplication(hit.appId);
                          onNavigate('my-application-tracker');
                        } else if (hit.kind === 'vault') {
                          onNavigate('citizen-vault');
                        }
                        setQuery('');
                        setSearchFocused(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-surface-container-low text-left transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-label-md text-primary font-semibold truncate">
                          {hit.title}
                        </div>
                        <div className="text-label-sm text-on-surface-variant font-normal truncate">
                          {hit.subtitle}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-surface-container text-[10px] font-bold text-primary shrink-0">
                        {hit.badge}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Controls: Command Palette (mobile), SOS & Profile */}
        <div className="flex items-center gap-space-sm shrink-0">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Open Universal Search"
            className="md:hidden w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center text-primary"
          >
            <span className="material-symbols-outlined text-[20px]">search</span>
          </button>

          <button
            onClick={onOpenSos}
            className="flex items-center gap-space-xs px-space-md py-space-sm rounded-lg bg-error text-on-error hover:bg-status-leave shadow-[0_2px_6px_rgba(220,38,38,0.3)] transition-all font-label-md text-label-md whitespace-nowrap cursor-pointer"
            type="button"
          >
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-surface-card opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-surface-card" />
            </span>
            <span className="material-symbols-outlined text-[18px]">
              shield_with_heart
            </span>
            <span className="hidden lg:inline uppercase tracking-wide">
              {t.sosLabel}
            </span>
            <span className="lg:hidden uppercase tracking-wide">SOS</span>
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open Citizen DigiLocker Profile"
            className="relative w-9 h-9 rounded-full bg-primary hover:bg-ashoka-navy flex items-center justify-center shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron-accent cursor-pointer"
          >
            <span className="material-symbols-outlined text-on-primary text-[18px]">
              person
            </span>
            <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-active border-2 border-surface text-[9px] text-white font-bold flex items-center justify-center tabular-nums">
              {applications.length}
            </span>
          </button>
        </div>
      </div>

      {/* Navigation Tab Strip */}
      <div className="bg-surface-card shadow-[0_1px_4px_rgba(10,37,64,0.05)] border-t border-border-subtle/70">
        <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin overflow-x-auto no-scrollbar">
          <nav
            aria-label="Primary Citizen Services"
            className="flex items-center gap-1 py-1.5 whitespace-nowrap min-w-max"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activePath === item.path;
              const isAiDesk = item.path === 'ai-civic-copilot';
              const isEligibility = item.path === 'welfare-eligibility';
              const isFeatured =
                item.path === 'live-maps-scanner' ||
                item.path === 'citizen-vault' ||
                isEligibility ||
                isAiDesk;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className={
                    isActive
                      ? 'bg-gradient-to-r from-ashoka-navy to-royal-indigo text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-sm whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer'
                      : isAiDesk
                        ? 'text-peacock-teal bg-peacock-teal/12 hover:bg-peacock-teal/20 border border-peacock-teal/35 px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer'
                        : isEligibility
                          ? 'text-secondary bg-saffron-subtle/90 hover:bg-saffron-subtle border border-marigold-gold/40 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer'
                          : isFeatured
                            ? 'text-royal-indigo bg-royal-indigo/8 hover:bg-royal-indigo/15 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer'
                            : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer'
                  }
                >
                  <span className="material-symbols-outlined text-[15px]">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
};
