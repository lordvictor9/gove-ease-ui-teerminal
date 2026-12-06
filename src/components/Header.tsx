import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CERT_LIST,
  LANGUAGE_OPTIONS,
  NAV_ITEMS,
  OFFICERS,
  STITCH_ASSETS,
  TEHSIL_ROOMS,
  TRANSLATIONS,
  WELFARE_SCHEMES,
} from '../data/goveaseData';
import {
  CertId,
  LanguageCode,
  NavPath,
  TrackedApplication,
  VaultDocument,
} from '../types';
import { detectCitizenIntent } from '../utils/civicIntelligence';
import { runUniversalSearch } from '../utils/goveaseLogic';
import { computeScrollProgress } from '../utils/motionHelpers';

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
  const navScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [scrollProgress, setScrollProgress] = useState(0);
  const t = TRANSLATIONS[language];

  useEffect(() => {
    const onScroll = () => {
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

  const updateNavScrollState = useCallback(() => {
    const el = navScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateNavScrollState();
    window.addEventListener('resize', updateNavScrollState);
    return () => window.removeEventListener('resize', updateNavScrollState);
  }, [updateNavScrollState]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchWrapperRef.current &&
        !searchWrapperRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const scrollNavBy = (delta: number) => {
    const el = navScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const smartIntents = useMemo(() => {
    if (query.trim().length < 2) return [];
    return detectCitizenIntent(query, CERT_LIST, WELFARE_SCHEMES).slice(0, 3);
  }, [query]);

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

  const hasResults = smartIntents.length > 0 || universalHits.length > 0;

  return (
    <header className="fixed top-0 left-0 w-full z-50 bg-surface/95 backdrop-blur-md shadow-[0_2px_12px_rgba(10,37,64,0.08)]">
      {/* Official Tricolor Ribbon Accent with Subtle Luminous Flow */}
      <div className="h-[3px] w-full tricolor-ribbon-animated" />

      {/* Top Utility Bar */}
      <div className="bg-ashoka-navy text-on-primary px-margin-mobile lg:px-margin py-1">
        <div className="max-w-[1280px] mx-auto flex items-center justify-between text-label-sm font-label-sm">
          <div className="flex items-center gap-2 min-w-0">
            <span className="tracking-wide uppercase font-label-sm text-label-sm whitespace-nowrap text-white/95 sm:hidden">
              Digital India · Citizen Portal
            </span>
            <span className="hidden sm:inline tracking-wide uppercase font-label-sm text-label-sm truncate text-white/95">
              Digital India · Citizen Service Navigator
            </span>
            <span className="hidden md:inline text-on-primary/45">|</span>
            <span className="hidden md:inline text-on-primary/80 whitespace-nowrap font-normal">
              Public Access Portal
            </span>
          </div>

          <div className="flex items-center gap-space-md shrink-0">
            <div className="flex items-center gap-1 bg-white/10 px-2 py-0.5 rounded">
              <span className="material-symbols-outlined text-[14px] text-tertiary-fixed">
                translate
              </span>
              <select
                aria-label="Select Language"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
                className="bg-transparent text-on-primary text-label-sm font-label-sm focus:outline-none cursor-pointer pr-1"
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
            <div className="hidden sm:flex items-center gap-1 text-on-primary/90 whitespace-nowrap">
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

      {/* Main Header Row (Sleek 64px height for generous viewport presence) */}
      <div className="h-16 max-w-[1280px] mx-auto px-margin-mobile lg:px-margin flex items-center justify-between gap-space-md">
        <button
          type="button"
          onClick={() => onNavigate('find-certificates')}
          className="flex items-center gap-3 shrink-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron-accent rounded-lg p-1 -ml-1"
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
            <div className="w-8 h-8 rounded-lg bg-ashoka-navy text-on-primary flex items-center justify-center shadow-sm">
              <span className="material-symbols-outlined text-[18px] text-saffron-accent">
                account_balance
              </span>
            </div>
          )}
          <div className="flex flex-col">
            <span className="text-title-lg font-title-lg text-primary tracking-tight leading-none">
              GovEase
            </span>
            <span className="text-[10px] font-bold text-secondary uppercase tracking-wider mt-0.5">
              {t.brandSub}
            </span>
          </div>
        </button>

        {/* Center Intelligent Search + Cmd+K Command Palette */}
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
              className="w-full h-10 pl-10 pr-24 rounded-xl bg-surface-container-low text-on-surface text-body-sm font-body-sm placeholder:text-on-surface-variant focus:outline-none focus:bg-surface-card focus:ring-2 focus:ring-royal-indigo/25 shadow-[inset_0_1px_2px_rgba(10,37,64,0.06)] transition-colors"
              placeholder="Ask or search: scholarship, zameen, Room 04, OBC..."
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title="Open Universal Command Palette (Ctrl/Cmd + K)"
                className="px-2 py-0.5 rounded-md bg-surface-card border border-border-subtle hover:border-royal-indigo text-[11px] font-mono font-bold text-primary transition-colors cursor-pointer"
              >
                ⌘K
              </button>
              <button
                aria-label="Voice Search"
                onClick={onOpenVoiceSearch}
                className="text-saffron-accent hover:text-secondary p-1 rounded transition-colors cursor-pointer"
                type="button"
              >
                <span className="material-symbols-outlined text-[19px]">mic</span>
              </button>
            </div>
          </div>

          {searchFocused && query.trim().length > 0 && (
            <div className="absolute top-12 left-0 w-full bg-surface-card rounded-xl shadow-2xl border border-border-subtle overflow-hidden z-50">
              {!hasResults ? (
                <div className="p-4 text-body-sm text-on-surface-variant">
                  No direct matches for &ldquo;{query}&rdquo;. Try{' '}
                  <button
                    type="button"
                    onClick={() => setQuery('scholarship')}
                    className="text-secondary font-semibold underline cursor-pointer"
                  >
                    scholarship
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
                    onClick={() => setQuery('zameen')}
                    className="text-secondary font-semibold underline cursor-pointer"
                  >
                    zameen
                  </button>
                  .
                </div>
              ) : (
                <div className="max-h-96 overflow-y-auto p-1.5 space-y-1">
                  {smartIntents.length > 0 && (
                    <div className="pb-1 border-b border-border-subtle">
                      <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-peacock-teal flex items-center gap-1">
                        <span className="material-symbols-outlined text-[13px]">
                          auto_awesome
                        </span>
                        <span>Smart Citizen Intent Match</span>
                      </div>
                      {smartIntents.map((intent, i) => (
                        <button
                          key={`intent-${i}-${intent.title}`}
                          type="button"
                          onClick={() => {
                            if (intent.openSos) {
                              onOpenSos();
                            } else if (intent.certId) {
                              onSelectCert(intent.certId);
                              onNavigate('find-certificates');
                            } else if (intent.targetPath) {
                              onNavigate(intent.targetPath);
                            }
                            setQuery('');
                            setSearchFocused(false);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-peacock-subtle text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="material-symbols-outlined text-[18px] text-ashoka-navy shrink-0">
                              {intent.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="text-label-md text-primary font-semibold truncate">
                                {intent.title}
                              </div>
                              <div className="text-[11px] text-on-surface-variant truncate">
                                {intent.reason}
                              </div>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-peacock-teal/12 text-[10px] font-bold text-peacock-teal shrink-0">
                            {intent.badge}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {universalHits.length > 0 && (
                    <div className="divide-y divide-border-subtle/50">
                      {universalHits.slice(0, 6).map((hit) => (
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
                          <span className="px-2 py-0.5 rounded bg-surface-container text-[10px] font-bold text-primary shrink-0">
                            {hit.badge}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Controls: Command Palette (mobile), SOS & Profile */}
        <div className="flex items-center gap-2 shrink-0">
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
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-error text-on-error hover:bg-status-leave shadow-sm transition-all font-label-md text-xs whitespace-nowrap cursor-pointer"
            type="button"
          >
            <span className="material-symbols-outlined text-[17px]">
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
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-active border-2 border-surface text-[9px] text-white font-bold flex items-center justify-center tabular-nums">
              {applications.length}
            </span>
          </button>
        </div>
      </div>

      {/* Navigation Tab Strip with Smooth Left/Right Scroll Arrows (Zero Awkward Clipping) */}
      <div className="bg-surface-card shadow-[0_1px_4px_rgba(10,37,64,0.05)] border-t border-border-subtle/70">
        <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin relative flex items-center">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollNavBy(-280)}
              aria-label="Scroll navigation left"
              className="hidden sm:flex items-center justify-center w-7 h-7 rounded-full bg-surface-card border border-border-subtle shadow-sm text-primary hover:bg-surface-container-low mr-1.5 shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                chevron_left
              </span>
            </button>
          )}

          <div
            ref={navScrollRef}
            onScroll={updateNavScrollState}
            className="flex-1 overflow-x-auto no-scrollbar"
          >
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
                          ? 'text-peacock-teal bg-peacock-teal/10 hover:bg-peacock-teal/18 border border-peacock-teal/30 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer'
                          : isEligibility
                            ? 'text-secondary bg-saffron-subtle/90 hover:bg-saffron-subtle border border-marigold-gold/35 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer'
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

          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollNavBy(280)}
              aria-label="Scroll navigation right to see more citizen tools"
              className="hidden sm:flex items-center justify-center w-7 h-7 rounded-full bg-surface-card border border-border-subtle shadow-sm text-primary hover:bg-surface-container-low ml-1.5 shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                chevron_right
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Live Scroll Reading Progress Hairline */}
      <div className="h-[2px] w-full bg-transparent overflow-hidden" aria-hidden="true">
        <div
          className="h-full w-full origin-left bg-gradient-to-r from-saffron-accent via-royal-indigo to-emerald-active transition-transform duration-100 ease-out"
          style={{ transform: `scaleX(${scrollProgress})` }}
        />
      </div>
    </header>
  );
};
