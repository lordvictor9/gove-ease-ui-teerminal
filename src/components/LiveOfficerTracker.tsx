import React, { useMemo, useState } from 'react';
import { CERTIFICATES, GENERATED_IMAGES, OFFICERS } from '../data/goveaseData';
import { CertId, NavPath, OfficerStatus } from '../types';

interface LiveOfficerTrackerProps {
  onSelectCert: (certId: CertId) => void;
  onNavigate: (path: NavPath) => void;
  onBookToken: (certId: CertId) => void;
}

const STATUS_BADGE: Record<OfficerStatus, string> = {
  PRESENT: 'bg-emerald-subtle text-emerald-active',
  'IN HEARING': 'bg-saffron-subtle text-secondary',
  'FIELD VISIT': 'bg-royal-indigo/10 text-royal-indigo',
  'ON LEAVE': 'bg-error-container text-error',
};

export const LiveOfficerTracker: React.FC<LiveOfficerTrackerProps> = ({
  onSelectCert,
  onNavigate,
  onBookToken,
}) => {
  const [filter, setFilter] = useState<'ALL' | OfficerStatus>('ALL');
  const [query, setQuery] = useState('');
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncedAt, setSyncedAt] = useState('09:58 AM');
  const [queueDelta, setQueueDelta] = useState<Record<string, number>>({});

  const filteredOfficers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OFFICERS.filter((o) => {
      const matchesStatus = filter === 'ALL' || o.status === filter;
      const matchesQuery =
        !q ||
        o.name.toLowerCase().includes(q) ||
        o.designation.toLowerCase().includes(q) ||
        o.room.toLowerCase().includes(q) ||
        o.department.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [filter, query]);

  const counts = useMemo(() => {
    return {
      present: OFFICERS.filter((o) => o.status === 'PRESENT').length,
      hearing: OFFICERS.filter((o) => o.status === 'IN HEARING').length,
      field: OFFICERS.filter((o) => o.status === 'FIELD VISIT').length,
      leave: OFFICERS.filter((o) => o.status === 'ON LEAVE').length,
    };
  }, []);

  const handleGlobalSync = () => {
    setSyncingAll(true);
    window.setTimeout(() => {
      const now = new Date();
      setSyncedAt(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
      setQueueDelta({
        'sdm-das': -1,
        'teh-verma': 1,
        'nt-joshi': -2,
      });
      setSyncingAll(false);
    }, 750);
  };

  return (
    <section className="w-full py-6 lg:py-10">
      <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin space-y-6">
        {/* Full-Bleed Sunlit e-Governance Atrium Hero Banner */}
        <div className="relative rounded-3xl overflow-hidden shadow-2xl border border-white/15 bg-ashoka-navy">
          <img
            src={GENERATED_IMAGES.bgDigitalIndiaDesk}
            alt="Sunlit modern Indian e-Governance Citizen Services Atrium"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-50"
          />
          <div className="absolute inset-0 civic-hero-scrim" />
          <div className="relative z-10 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-active/25 border border-emerald-active/40 text-xs font-bold text-emerald-subtle uppercase tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-emerald-active animate-pulse" />
                  <span>Aadhaar Biometric Attendance System (BAS) • Bhopal Sadar</span>
                </div>
                <h1 className="text-headline-md sm:text-headline-lg font-headline-lg text-white tracking-tight">
                  Live Tehsil Officer Roster &amp; Substitute Matrix
                </h1>
                <p className="text-body-sm sm:text-body-md text-white/85 leading-relaxed">
                  Verify real-time biometric punch-in timestamps, court hearing windows, and automatic substitute handoffs before leaving home. Zero wasted visits.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="px-3.5 py-2 rounded-xl bg-white/15 backdrop-blur-md border border-white/20 text-xs text-white">
                  <span className="text-white/75 block font-normal">
                    Last BAS Sync
                  </span>
                  <strong className="text-sm font-extrabold tabular-nums">
                    {syncedAt}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={handleGlobalSync}
                  disabled={syncingAll}
                  className="px-4 py-3 rounded-xl bg-gradient-to-r from-saffron-accent to-marigold-gold hover:brightness-105 text-ashoka-navy text-label-md font-extrabold flex items-center gap-2 shadow-lg transition-all whitespace-nowrap cursor-pointer"
                >
                  <span
                    className={`material-symbols-outlined text-[18px] ${
                      syncingAll ? 'animate-spin' : ''
                    }`}
                  >
                    sync
                  </span>
                  <span>{syncingAll ? 'Syncing BAS...' : 'Refresh All Counters'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('live-maps-scanner')}
                  className="px-4 py-3 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-label-md font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px] text-marigold-gold">
                    radar
                  </span>
                  <span>Scan Nearby Offices</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="relative rounded-2xl overflow-hidden border border-white/20 shadow-xl aspect-[16/10] bg-ashoka-navy">
                <img
                  src={GENERATED_IMAGES.officerDeskService}
                  alt="Modern Indian Lok Seva Kendra counter with officer assisting citizen"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ashoka-navy via-ashoka-navy/85 to-transparent pt-8 pb-3.5 px-3.5 text-white">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-marigold-gold">
                    Verified Counter Accountability
                  </div>
                  <div className="text-xs text-white/95">
                    Live biometric punch-in timestamps across 8 revenue &amp; SDM desks
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface-card p-4 rounded-xl shadow-sm flex items-center justify-between">
            <div>
              <span className="text-label-sm text-on-surface-variant block">
                Present at Desk
              </span>
              <span className="text-headline-md font-headline-md text-emerald-active tabular-nums">
                {counts.present}
              </span>
            </div>
            <span className="material-symbols-outlined text-emerald-active text-[28px] bg-emerald-subtle p-2.5 rounded-xl">
              how_to_reg
            </span>
          </div>
          <div className="bg-surface-card p-4 rounded-xl shadow-sm flex items-center justify-between">
            <div>
              <span className="text-label-sm text-on-surface-variant block">
                In Court Hearing
              </span>
              <span className="text-headline-md font-headline-md text-secondary tabular-nums">
                {counts.hearing}
              </span>
            </div>
            <span className="material-symbols-outlined text-saffron-accent text-[28px] bg-saffron-subtle p-2.5 rounded-xl">
              gavel
            </span>
          </div>
          <div className="bg-surface-card p-4 rounded-xl shadow-sm flex items-center justify-between">
            <div>
              <span className="text-label-sm text-on-surface-variant block">
                On Geo-Field Visit
              </span>
              <span className="text-headline-md font-headline-md text-primary tabular-nums">
                {counts.field}
              </span>
            </div>
            <span className="material-symbols-outlined text-primary text-[28px] bg-surface-container-low p-2.5 rounded-xl">
              travel_explore
            </span>
          </div>
          <div className="bg-surface-card p-4 rounded-xl shadow-sm flex items-center justify-between">
            <div>
              <span className="text-label-sm text-on-surface-variant block">
                Leave (Auto-Routed)
              </span>
              <span className="text-headline-md font-headline-md text-error tabular-nums">
                {counts.leave}
              </span>
            </div>
            <span className="material-symbols-outlined text-error text-[28px] bg-error-container/60 p-2.5 rounded-xl">
              swap_horiz
            </span>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-surface-card p-1.5 rounded-xl shadow-sm">
            {(['ALL', 'PRESENT', 'IN HEARING', 'FIELD VISIT', 'ON LEAVE'] as const).map(
              (status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setFilter(status)}
                  className={
                    filter === status
                      ? 'px-3 py-1.5 rounded-lg bg-ashoka-navy text-on-primary text-label-sm font-label-sm transition-colors'
                      : 'px-3 py-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low text-label-sm font-label-sm transition-colors'
                  }
                >
                  {status === 'ALL' ? `All (${OFFICERS.length})` : status}
                </button>
              )
            )}
          </div>
          <div className="relative w-full md:w-72">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">
              search
            </span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter officer, room, or dept..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-surface-card shadow-sm text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-ashoka-navy/20"
            />
          </div>
        </div>

        {/* Officers Grid */}
        {filteredOfficers.length === 0 ? (
          <div className="bg-surface-card p-10 rounded-2xl text-center shadow-sm">
            <p className="text-body-md text-on-surface-variant">
              No officers match the current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter('ALL');
                setQuery('');
              }}
              className="mt-3 px-4 py-2 rounded-lg bg-surface-container-low text-primary text-label-md"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredOfficers.map((officer) => {
              const liveQueue = Math.max(
                0,
                officer.queueCount + (queueDelta[officer.id] ?? 0)
              );
              const estWait = Math.round(liveQueue * officer.avgMinutesPerFile);
              const primaryCert = officer.certificatesHandled[0] ?? 'ews';
              return (
                <div
                  key={officer.id}
                  className="bg-surface-card p-5 rounded-2xl shadow-md hover:shadow-xl transition-all flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-full bg-ashoka-navy text-on-primary flex items-center justify-center font-title-lg text-title-lg shrink-0">
                          {officer.initials}
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-title-md font-title-md text-primary truncate">
                            {officer.name}
                          </h2>
                          <p className="text-label-sm text-on-surface-variant font-normal truncate">
                            {officer.designation}
                          </p>
                          <p className="text-[11px] text-secondary font-medium">
                            {officer.department}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-label-sm font-label-sm shrink-0 ${STATUS_BADGE[officer.status]}`}
                      >
                        {officer.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-surface-container-low text-label-sm">
                      <div>
                        <span className="text-on-surface-variant block font-normal">
                          Room / Desk
                        </span>
                        <strong className="text-primary">{officer.room.split(' (')[0]}</strong>
                        <span className="block text-[11px] text-on-surface-variant font-normal">
                          {officer.desk} • {officer.floor === 'ground' ? 'Ground Fl.' : '1st Fl.'}
                        </span>
                      </div>
                      <div>
                        <span className="text-on-surface-variant block font-normal">
                          Court Hours
                        </span>
                        <strong className="text-primary tabular-nums">
                          {officer.courtHours}
                        </strong>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <span className="text-on-surface-variant block font-normal">
                          Live Queue
                        </span>
                        <strong className="text-secondary tabular-nums">
                          {officer.status === 'ON LEAVE'
                            ? 'Auto-Routed'
                            : `${liveQueue} waiting (~${estWait}m)`}
                        </strong>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-label-sm text-on-surface-variant font-normal">
                      <span className="flex items-center gap-1">
                        <span className="material-symbols-outlined text-[15px] text-emerald-active">
                          fingerprint
                        </span>
                        {officer.basPunchIn}
                      </span>
                      <span>
                        Substitute: <strong className="text-primary">{officer.substitute}</strong>
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {officer.certificatesHandled.map((cid) => (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => {
                            onSelectCert(cid);
                            onNavigate('find-certificates');
                          }}
                          className="px-2.5 py-1 rounded-md bg-surface hover:bg-surface-container-high text-primary text-[11px] font-semibold transition-colors"
                        >
                          {CERTIFICATES[cid].shortName}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-border-subtle">
                    <button
                      type="button"
                      onClick={() => onNavigate('tehsil-desk-navigation')}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-primary text-label-sm font-label-sm flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        directions_walk
                      </span>
                      <span>Show Walkpath</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onBookToken(primaryCert)}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-saffron-accent hover:bg-secondary text-on-primary text-label-sm font-label-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        confirmation_number
                      </span>
                      <span>Book Priority Token</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
