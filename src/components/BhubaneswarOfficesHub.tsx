import React, { useMemo, useState } from 'react';
import {
  BHUBANESWAR_OFFICE_CATEGORIES,
  BHUBANESWAR_OFFICES,
} from '../data/bhubaneswarOffices';
import { CERTIFICATES, GENERATED_IMAGES } from '../data/goveaseData';
import {
  BhubaneswarOffice,
  BhubaneswarOfficeCategory,
  CertId,
  NavPath,
} from '../types';
import { filterBhubaneswarOffices } from '../utils/goveaseLogic';
import { AnimatedNumber, ScrollReveal } from './MotionPrimitives';

interface BhubaneswarOfficesHubProps {
  activeOfficeId: string;
  onSelectActiveOffice: (officeId: string) => void;
  onLocateOfficeOnMap: (office: BhubaneswarOffice) => void;
  onSelectCertAndOpen: (certId: CertId) => void;
  onNavigate: (path: NavPath) => void;
}

const ACCENT_STYLES: Record<
  BhubaneswarOffice['accentTone'],
  { iconBg: string; borderTop: string; accentText: string }
> = {
  navy: {
    iconBg: 'bg-ashoka-navy/10 text-ashoka-navy',
    borderTop: 'border-t-ashoka-navy',
    accentText: 'text-ashoka-navy',
  },
  saffron: {
    iconBg: 'bg-saffron-subtle text-secondary',
    borderTop: 'border-t-saffron-accent',
    accentText: 'text-secondary',
  },
  emerald: {
    iconBg: 'bg-emerald-subtle text-emerald-active',
    borderTop: 'border-t-emerald-active',
    accentText: 'text-emerald-active',
  },
  indigo: {
    iconBg: 'bg-royal-indigo-subtle text-royal-indigo',
    borderTop: 'border-t-royal-indigo',
    accentText: 'text-royal-indigo',
  },
  teal: {
    iconBg: 'bg-peacock-subtle text-peacock-teal',
    borderTop: 'border-t-peacock-teal',
    accentText: 'text-peacock-teal',
  },
  plum: {
    iconBg: 'bg-lotus-subtle text-lotus-plum',
    borderTop: 'border-t-lotus-plum',
    accentText: 'text-lotus-plum',
  },
};

export const BhubaneswarOfficesHub: React.FC<BhubaneswarOfficesHubProps> = ({
  activeOfficeId,
  onSelectActiveOffice,
  onLocateOfficeOnMap,
  onSelectCertAndOpen,
  onNavigate,
}) => {
  const [category, setCategory] = useState<BhubaneswarOfficeCategory>('all');
  const [query, setQuery] = useState('');

  const activeOffice = useMemo(
    () =>
      BHUBANESWAR_OFFICES.find((o) => o.id === activeOfficeId) ??
      BHUBANESWAR_OFFICES[0],
    [activeOfficeId]
  );

  const filteredOffices = useMemo(
    () => filterBhubaneswarOffices(BHUBANESWAR_OFFICES, category, query),
    [category, query]
  );

  const totalOfficialPortals = useMemo(() => {
    const urls = new Set<string>();
    BHUBANESWAR_OFFICES.forEach((o) => {
      urls.add(o.portalUrl);
      if (o.secondaryPortalUrl) urls.add(o.secondaryPortalUrl);
    });
    return urls.size;
  }, []);

  return (
    <div className="flex flex-col w-full bg-surface">
      {/* =====================================================================
          HERO: BHUBANESWAR GOVERNMENT OFFICE PROTOTYPE HUB
      ====================================================================== */}
      <section className="relative overflow-hidden bg-ashoka-navy text-white">
        <img
          src={GENERATED_IMAGES.bgParliamentGolden}
          alt="Civic administrative colonnade representing Bhubaneswar public offices"
          className="absolute inset-0 w-full h-full object-cover opacity-22 mix-blend-luminosity pointer-events-none animate-ken-burns"
        />
        <div className="absolute inset-0 civic-hero-scrim pointer-events-none" />

        <div className="relative max-w-[1280px] mx-auto px-margin-mobile lg:px-margin py-9 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
            {/* Left Editorial Intro */}
            <div className="lg:col-span-7 space-y-4 animate-hero-enter">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFB047]">
                <span>Bhubaneswar Prototype</span>
                <span aria-hidden="true" className="text-white/40">
                  ·
                </span>
                <span className="text-white/90">Government of Odisha Civic Network</span>
                <span aria-hidden="true" className="text-white/40">
                  ·
                </span>
                <span className="text-tertiary-fixed">ORTPSA Linked</span>
              </div>

              <h1 className="text-display-lg-mobile lg:text-[40px] lg:leading-[48px] font-display-lg font-bold tracking-tight text-white">
                All Bhubaneswar Government Offices &amp; Official Portals
              </h1>

              <p className="text-body-md text-white/85 max-w-2xl leading-relaxed">
                Every major government office across Bhubaneswar &amp; Khordha—from
                Bhubaneswar Tehsil, BMC, and BDA to RTO I &amp; II, Commissionerate
                Police, Mo Seba Kendra, Passport Seva, and WATCO—connected directly
                to official e-Governance portals, live Google Maps scanning, and
                your certificate checklist.
              </p>

              {/* Key Network Metrics Strip */}
              <div className="grid grid-cols-3 gap-3 max-w-lg pt-1">
                <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 backdrop-blur-sm">
                  <div className="text-xl font-bold text-white tabular-nums">
                    <AnimatedNumber value={BHUBANESWAR_OFFICES.length} />
                  </div>
                  <div className="text-[11px] text-white/75 font-medium">
                    Linked BBSR Offices
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 backdrop-blur-sm">
                  <div className="text-xl font-bold text-[#FFB047] tabular-nums">
                    <AnimatedNumber value={totalOfficialPortals} suffix="+" />
                  </div>
                  <div className="text-[11px] text-white/75 font-medium">
                    Official Gov Portals
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 backdrop-blur-sm">
                  <div className="text-xl font-bold text-tertiary-fixed tabular-nums">
                    6
                  </div>
                  <div className="text-[11px] text-white/75 font-medium">
                    Civic Departments
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onLocateOfficeOnMap(activeOffice)}
                  className="btn-sheen inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-saffron-accent hover:bg-secondary text-white font-bold text-label-md shadow-lg transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">radar</span>
                  <span>Scan Bhubaneswar on Live Map</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('live-officer-tracker')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white font-semibold text-label-md transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">badge</span>
                  <span>View Officer Roster</span>
                </button>
              </div>
            </div>

            {/* Right Active Linked Office Spotlight Card */}
            <div className="lg:col-span-5">
              <div className="civic-glass-card rounded-2xl p-5 text-on-surface space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                      Your Active Linked Bhubaneswar Office
                    </div>
                    <h2 className="text-title-lg font-title-lg text-primary mt-0.5 leading-snug">
                      {activeOffice.name}
                    </h2>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      {activeOffice.zone}
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-ashoka-navy text-white flex items-center justify-center shrink-0 shadow-sm">
                    <span className="material-symbols-outlined text-[22px] text-[#FFB047]">
                      {activeOffice.icon}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-surface-container-low/80 border border-border-subtle p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant font-medium">
                      Primary Portal:
                    </span>
                    <span className="font-bold text-royal-indigo">
                      {activeOffice.portalName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant font-medium">
                      Helpline:
                    </span>
                    <span className="font-bold text-primary tabular-nums">
                      {activeOffice.helpline}
                    </span>
                  </div>
                  <div className="text-[11px] text-on-surface-variant pt-1 border-t border-border-subtle/70">
                    {activeOffice.officeWindowNote}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <a
                    href={activeOffice.portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-ashoka-navy hover:bg-royal-indigo text-white text-xs font-bold transition-colors text-center"
                  >
                    <span>Open {activeOffice.portalName}</span>
                    <span className="material-symbols-outlined text-[15px]">
                      open_in_new
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onLocateOfficeOnMap(activeOffice)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-subtle hover:bg-emerald-active hover:text-white text-emerald-active border border-emerald-active/25 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      location_on
                    </span>
                    <span>Locate on Map</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          FILTER BAR & OFFICE DIRECTORY GRID
      ====================================================================== */}
      <section className="max-w-[1280px] mx-auto w-full px-margin-mobile lg:px-margin py-8 space-y-6">
        {/* Search & Department Filter Strip */}
        <div className="bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-xl">
              <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">
                search
              </span>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search Bhubaneswar government offices"
                placeholder="Search BMC, RTO, Tehsil, Bhulekh, Passport, Police, Patia, WATCO..."
                className="w-full h-11 pl-11 pr-10 rounded-xl bg-surface-container-low border border-border-subtle text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:bg-surface-card focus:ring-2 focus:ring-royal-indigo/25 transition-colors"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear office search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-on-surface-variant hover:text-primary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              )}
            </div>

            <div className="text-xs font-semibold text-on-surface-variant flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-emerald-active">
                verified
              </span>
              <span>
                Showing <strong className="text-primary tabular-nums">{filteredOffices.length}</strong> of{' '}
                <strong className="text-primary tabular-nums">{BHUBANESWAR_OFFICES.length}</strong> Bhubaneswar government offices
              </span>
            </div>
          </div>

          {/* Department Tabs */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle/70">
            {BHUBANESWAR_OFFICE_CATEGORIES.map((cat) => {
              const isSelected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={
                    isSelected
                      ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-ashoka-navy text-white text-xs font-bold shadow-xs transition-all cursor-pointer'
                      : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold transition-colors cursor-pointer'
                  }
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {cat.icon}
                  </span>
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Office Cards Grid */}
        {filteredOffices.length === 0 ? (
          <div className="bg-surface-card rounded-2xl border border-border-subtle p-10 text-center space-y-3">
            <span className="material-symbols-outlined text-[36px] text-on-surface-variant">
              search_off
            </span>
            <p className="text-title-md font-title-md text-primary">
              No Bhubaneswar offices matched &ldquo;{query}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
              className="px-4 py-2 rounded-xl bg-ashoka-navy text-white text-xs font-bold cursor-pointer"
            >
              Show All 14 Bhubaneswar Offices
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredOffices.map((office, idx) => {
              const tone = ACCENT_STYLES[office.accentTone];
              const isLinkedActive = office.id === activeOffice.id;
              return (
                <ScrollReveal key={office.id} delayMs={Math.min(idx * 45, 220)}>
                  <article
                    className={`h-full bg-surface-card rounded-2xl border border-t-4 ${tone.borderTop} ${
                      isLinkedActive
                        ? 'border-royal-indigo/50 ring-2 ring-royal-indigo/15 shadow-md'
                        : 'border-border-subtle shadow-xs hover:shadow-md'
                    } civic-card-hover p-5 flex flex-col justify-between gap-4`}
                  >
                    <div className="space-y-3.5">
                      {/* Header Row */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${tone.iconBg}`}
                          >
                            <span className="material-symbols-outlined text-[22px]">
                              {office.icon}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                              {office.department}
                            </div>
                            <h3 className="text-title-md font-title-lg text-primary leading-snug mt-0.5">
                              {office.name}
                            </h3>
                            <div className="flex items-center gap-1 text-xs text-on-surface-variant mt-1">
                              <span className="material-symbols-outlined text-[15px] text-secondary shrink-0">
                                pin_drop
                              </span>
                              <span>{office.zone}</span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectActiveOffice(office.id)}
                          className={
                            isLinkedActive
                              ? 'px-2.5 py-1 rounded-lg bg-emerald-subtle text-emerald-active border border-emerald-active/30 text-[11px] font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer'
                              : 'px-2.5 py-1 rounded-lg bg-surface-container-low hover:bg-ashoka-navy hover:text-white text-primary text-[11px] font-bold shrink-0 transition-colors cursor-pointer'
                          }
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {isLinkedActive ? 'check_circle' : 'link'}
                          </span>
                          <span>{isLinkedActive ? 'Linked' : 'Set Active'}</span>
                        </button>
                      </div>

                      {/* Charter & Helpline Metadata */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-surface/80 rounded-xl p-3 border border-border-subtle/70">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="material-symbols-outlined text-[15px] text-peacock-teal shrink-0">
                            call
                          </span>
                          <span className="text-on-surface-variant">Helpline:</span>
                          <strong className="text-primary tabular-nums truncate">
                            {office.helpline}
                          </strong>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="material-symbols-outlined text-[15px] text-royal-indigo shrink-0">
                            schedule
                          </span>
                          <span className="text-on-surface-variant truncate">
                            {office.officeWindowNote}
                          </span>
                        </div>
                      </div>

                      {/* Key Services */}
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant mb-1.5">
                          Citizen Services Handled
                        </div>
                        <ul className="space-y-1 text-body-sm text-on-surface">
                          {office.keyServices.map((srv) => (
                            <li key={srv} className="flex items-start gap-2">
                              <span
                                aria-hidden="true"
                                className="w-1.5 h-1.5 rounded-full bg-saffron-accent mt-2 shrink-0"
                              />
                              <span>{srv}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Linked GovEase Certificate Checklists */}
                      {office.linkedCertIds.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-bold text-on-surface-variant mr-1">
                            GovEase Checklists:
                          </span>
                          {office.linkedCertIds.slice(0, 4).map((cid) => {
                            const c = CERTIFICATES[cid];
                            if (!c) return null;
                            return (
                              <button
                                key={cid}
                                type="button"
                                onClick={() => {
                                  onSelectActiveOffice(office.id);
                                  onSelectCertAndOpen(cid);
                                }}
                                className="px-2 py-0.5 rounded-md bg-surface-container-low hover:bg-royal-indigo hover:text-white text-primary text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                {c.pillLabel} →
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Footer Action Row: Official Portals + Live Google Map Scan */}
                    <div className="pt-3 border-t border-border-subtle flex flex-wrap items-center gap-2">
                      <a
                        href={office.portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-ashoka-navy hover:bg-royal-indigo text-white text-xs font-bold transition-colors"
                      >
                        <span>{office.portalName}</span>
                        <span className="material-symbols-outlined text-[14px]">
                          open_in_new
                        </span>
                      </a>

                      {office.secondaryPortalUrl && office.secondaryPortalName && (
                        <a
                          href={office.secondaryPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-primary border border-border-subtle text-xs font-semibold transition-colors"
                        >
                          <span>{office.secondaryPortalName}</span>
                          <span className="material-symbols-outlined text-[14px]">
                            open_in_new
                          </span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => onLocateOfficeOnMap(office)}
                        className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-saffron-subtle hover:bg-saffron-accent hover:text-white text-secondary text-xs font-bold transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">
                          radar
                        </span>
                        <span>Locate on Live Map</span>
                      </button>
                    </div>
                  </article>
                </ScrollReveal>
              );
            })}
          </div>
        )}

        {/* Unified Odisha / Bhubaneswar Official Portal Quick-Launch Footer Strip */}
        <div className="bg-surface-card rounded-2xl border border-border-subtle p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-peacock-teal">
                Direct Official e-Governance Gateways
              </div>
              <h2 className="text-title-md font-title-lg text-primary">
                Quick-Launch Odisha &amp; Bhubaneswar Portals
              </h2>
            </div>
            <span className="text-xs text-on-surface-variant">
              All external links open official government websites directly in a new tab
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { label: 'Odisha State Portal', url: 'https://www.odisha.gov.in' },
              { label: 'e-District Odisha', url: 'https://edistrict.odisha.gov.in' },
              { label: 'Odisha One / Mo Seba', url: 'https://www.odishaone.gov.in' },
              { label: 'BMC Bhubaneswar', url: 'https://www.bmc.gov.in' },
              { label: 'Bhubaneswar.me', url: 'https://www.bhubaneswar.me' },
              { label: 'BDA Urban Portal', url: 'https://www.bda.gov.in' },
              { label: 'Bhulekh Land RoR', url: 'https://bhulekh.ori.nic.in' },
              { label: 'IGR Sub-Registrar', url: 'https://www.igrodisha.gov.in' },
              { label: 'Khordha District', url: 'https://khordha.odisha.gov.in' },
              { label: 'Janasunani Grievance', url: 'https://janasunani.odisha.gov.in' },
              { label: 'Odisha Police', url: 'https://odishapolice.gov.in' },
              { label: 'Parivahan / RTO', url: 'https://parivahan.gov.in' },
              { label: 'Food Odisha (Ration)', url: 'https://www.foododisha.in' },
              { label: 'SSEPD & UDID', url: 'https://ssepd.odisha.gov.in' },
              { label: 'Passport Seva', url: 'https://www.passportindia.gov.in' },
              { label: 'WATCO Water', url: 'https://watcoodisha.co.in' },
              { label: 'TPCODL Power', url: 'https://www.tpcentralodisha.com' },
            ].map((portal) => (
              <a
                key={portal.url}
                href={portal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-surface-container-low hover:bg-ashoka-navy hover:text-white text-primary text-xs font-semibold border border-border-subtle/70 transition-colors"
              >
                <span>{portal.label}</span>
                <span className="material-symbols-outlined text-[13px]">
                  open_in_new
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
