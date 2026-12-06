import React, { useMemo, useState } from 'react';
import { GENERATED_IMAGES } from '../data/goveaseData';
import { NavPath, TrackedApplication } from '../types';

interface ApplicationTrackerViewProps {
  applications: TrackedApplication[];
  focusedAppId: string | null;
  onFocusApp: (id: string) => void;
  onOpenApplyModal: () => void;
  onOpenSos: () => void;
  onNavigate: (path: NavPath) => void;
}

export const ApplicationTrackerView: React.FC<ApplicationTrackerViewProps> = ({
  applications,
  focusedAppId,
  onFocusApp,
  onOpenApplyModal,
  onOpenSos,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [receiptApp, setReceiptApp] = useState<TrackedApplication | null>(null);

  const approvedCount = useMemo(
    () => applications.filter((a) => a.currentStatus === 'Approved & Issued').length,
    [applications]
  );
  const inProgressCount = applications.length - approvedCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter(
      (a) =>
        a.id.toLowerCase().includes(q) ||
        a.token.toLowerCase().includes(q) ||
        a.certName.toLowerCase().includes(q) ||
        a.applicantName.toLowerCase().includes(q)
    );
  }, [applications, search]);

  const activeApp =
    filtered.find((a) => a.id === focusedAppId) ?? filtered[0] ?? null;

  return (
    <section className="w-full py-6 lg:py-10">
      <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin space-y-6">
        {/* Full-Bleed Architectural Courtyard Hero Banner */}
        <div className="relative rounded-3xl overflow-hidden shadow-2xl border border-white/15 bg-ashoka-navy">
          <img
            src={GENERATED_IMAGES.bgTrackerCourtyard}
            alt="Indian sandstone district administrative courtyard with national tricolor flag"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 civic-hero-scrim" />
          <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-xs font-bold text-marigold-gold uppercase tracking-wider">
                <span className="material-symbols-outlined text-[15px]">
                  track_changes
                </span>
                <span>256-Bit Public Audit Ledger • Live Stage Tracking</span>
              </div>
              <h1 className="text-headline-md sm:text-headline-lg font-headline-lg text-white tracking-tight">
                My Application &amp; Token Tracker
              </h1>
              <p className="text-body-sm sm:text-body-md text-white/85 leading-relaxed">
                Track every biometric signature stage, download tamper-proof ₹30 fee receipts, or launch a statutory 3-Tier SLA escalation if a file crosses its Lok Seva Guarantee deadline.
              </p>

              {/* Live Metric Pills */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <div className="px-3.5 py-2 rounded-xl bg-white/12 backdrop-blur-md border border-white/15 text-white">
                  <span className="block text-[10px] uppercase tracking-wider text-white/75 font-bold">
                    Total Dossiers
                  </span>
                  <strong className="text-lg font-extrabold tabular-nums">
                    {applications.length}
                  </strong>
                </div>
                <div className="px-3.5 py-2 rounded-xl bg-emerald-active/25 backdrop-blur-md border border-emerald-active/40 text-white">
                  <span className="block text-[10px] uppercase tracking-wider text-emerald-subtle font-bold">
                    Approved &amp; Issued
                  </span>
                  <strong className="text-lg font-extrabold tabular-nums">
                    {approvedCount}
                  </strong>
                </div>
                <div className="px-3.5 py-2 rounded-xl bg-saffron-accent/25 backdrop-blur-md border border-marigold-gold/40 text-white">
                  <span className="block text-[10px] uppercase tracking-wider text-marigold-gold font-bold">
                    Active Queue
                  </span>
                  <strong className="text-lg font-extrabold tabular-nums">
                    {inProgressCount}
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('welfare-eligibility')}
                className="px-4 py-3 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white text-label-md font-bold flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] text-marigold-gold">
                  gavel
                </span>
                <span>3-Tier SLA Escalation</span>
              </button>
              <button
                type="button"
                onClick={onOpenApplyModal}
                className="px-5 py-3 rounded-xl bg-gradient-to-r from-saffron-accent to-marigold-gold hover:brightness-105 text-ashoka-navy text-label-md font-extrabold flex items-center gap-2 shadow-lg transition-all whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">add_circle</span>
                <span>New Certificate Application</span>
              </button>
            </div>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative max-w-lg">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">
            search
          </span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Dossier ID (GE-2025-EWS-9908), token (#B-84), or name..."
            className="w-full h-12 pl-11 pr-4 rounded-xl bg-surface-card shadow-sm text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-ashoka-navy/20"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Application List */}
          <div className="lg:col-span-5 space-y-3">
            {filtered.length === 0 ? (
              <div className="bg-surface-card p-8 rounded-2xl text-center shadow-sm">
                <p className="text-body-sm text-on-surface-variant">
                  No matching applications found for &ldquo;{search}&rdquo;.
                </p>
              </div>
            ) : (
              filtered.map((app) => {
                const isSelected = activeApp?.id === app.id;
                const isIssued = app.currentStatus === 'Approved & Issued';
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => onFocusApp(app.id)}
                    className={`w-full text-left p-4 rounded-2xl transition-all ${
                      isSelected
                        ? 'bg-ashoka-navy text-on-primary shadow-xl'
                        : 'bg-surface-card text-on-surface shadow-sm hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`font-mono text-label-sm font-bold ${
                          isSelected ? 'text-tertiary-fixed' : 'text-secondary'
                        }`}
                      >
                        {app.id}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          isIssued
                            ? 'bg-emerald-active text-white'
                            : isSelected
                              ? 'bg-saffron-accent text-white'
                              : 'bg-saffron-subtle text-secondary'
                        }`}
                      >
                        {app.token}
                      </span>
                    </div>
                    <div
                      className={`text-title-md text-[15px] font-semibold truncate ${
                        isSelected ? 'text-white' : 'text-primary'
                      }`}
                    >
                      {app.certName}
                    </div>
                    <div
                      className={`text-label-sm font-normal mt-0.5 ${
                        isSelected ? 'text-primary-fixed-dim' : 'text-on-surface-variant'
                      }`}
                    >
                      {app.applicantName} • Submitted {app.submittedDate}
                    </div>
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span>{app.currentStatus}</span>
                        <span className="tabular-nums font-bold">{app.progressPercent}%</span>
                      </div>
                      <div
                        className={`w-full h-1.5 rounded-full overflow-hidden ${
                          isSelected ? 'bg-white/20' : 'bg-surface-container-low'
                        }`}
                      >
                        <div
                          className="h-full bg-emerald-active rounded-full"
                          style={{ width: `${app.progressPercent}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Selected Application Timeline Details */}
          <div className="lg:col-span-7">
            {activeApp && (
              <div className="bg-surface-card p-6 rounded-2xl shadow-lg space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-border-subtle">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono text-label-sm font-bold text-primary bg-surface-container-low px-2.5 py-0.5 rounded">
                        {activeApp.id}
                      </span>
                      <span className="text-label-sm text-emerald-active bg-emerald-subtle px-2.5 py-0.5 rounded">
                        {activeApp.currentStatus}
                      </span>
                    </div>
                    <h2 className="text-title-lg font-title-lg text-primary">
                      {activeApp.certName}
                    </h2>
                    <p className="text-body-sm text-on-surface-variant">
                      Applicant: <strong className="text-primary">{activeApp.applicantName}</strong> (Aadhaar XXXX-{activeApp.aadhaarLast4}) • {activeApp.tehsil}
                    </p>
                  </div>
                  <div className="bg-surface-container-low px-4 py-2.5 rounded-xl text-right">
                    <span className="text-label-sm text-on-surface-variant block font-normal">
                      Statutory Fee Paid
                    </span>
                    <strong className="text-title-lg font-title-lg text-emerald-active tabular-nums">
                      ₹{activeApp.feePaid}.00
                    </strong>
                  </div>
                </div>

                {/* Stage Timeline */}
                <div className="space-y-4">
                  <h3 className="text-label-md text-primary uppercase tracking-wider">
                    Verified Clearance Audit Trail
                  </h3>
                  <div className="space-y-4">
                    {activeApp.stages.map((stage, i) => (
                      <div key={i} className="flex items-start gap-3.5">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                              stage.status === 'completed'
                                ? 'bg-emerald-active text-white'
                                : stage.status === 'active'
                                  ? 'bg-saffron-accent text-white ring-4 ring-saffron-subtle'
                                  : 'bg-surface-container-high text-on-surface-variant'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              {stage.status === 'completed'
                                ? 'check'
                                : stage.status === 'active'
                                  ? 'hourglass_top'
                                  : 'radio_button_unchecked'}
                            </span>
                          </div>
                          {i < activeApp.stages.length - 1 && (
                            <div
                              className={`w-0.5 h-8 mt-1 ${
                                stage.status === 'completed'
                                  ? 'bg-emerald-active'
                                  : 'bg-border-subtle'
                              }`}
                            />
                          )}
                        </div>
                        <div className="flex-1 pb-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-label-lg text-[14px] text-primary">
                              {stage.label}
                            </span>
                            <span className="text-label-sm text-on-surface-variant font-normal tabular-nums">
                              {stage.timestamp}
                            </span>
                          </div>
                          <p className="text-label-sm text-on-surface-variant font-normal mt-0.5">
                            {stage.actor}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Action row */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border-subtle">
                  <button
                    type="button"
                    onClick={() => setReceiptApp(activeApp)}
                    className="px-4 py-2.5 rounded-xl bg-ashoka-navy hover:bg-primary text-on-primary text-label-md font-label-md flex items-center gap-2 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      receipt_long
                    </span>
                    <span>View Official ₹{activeApp.feePaid} Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSos}
                    className="px-4 py-2.5 rounded-xl bg-error-container/50 hover:bg-error-container text-error text-label-sm font-label-sm flex items-center gap-1.5 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      flag
                    </span>
                    <span>Escalate Delay / Demand</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline Official Statutory Fee Receipt Modal */}
      {receiptApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/70 backdrop-blur-sm p-4">
          <div className="bg-surface-card rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 relative">
            <button
              type="button"
              onClick={() => setReceiptApp(null)}
              aria-label="Close receipt"
              className="absolute top-4 right-4 text-on-surface-variant hover:text-primary"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
            <div className="text-center border-b border-border-subtle pb-3">
              <span className="text-label-sm text-emerald-active uppercase">
                Lok Seva Guarantee • Official E-Receipt
              </span>
              <h3 className="text-title-lg font-title-lg text-primary mt-0.5">
                {receiptApp.tehsil}
              </h3>
              <p className="text-label-sm font-mono text-on-surface-variant">
                Receipt No: {receiptApp.receiptNo}
              </p>
            </div>
            <div className="space-y-2 text-body-sm">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Dossier ID:</span>
                <strong className="font-mono text-primary">{receiptApp.id}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Queue Token:</span>
                <strong className="text-primary">{receiptApp.token}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Applicant:</span>
                <strong className="text-primary">{receiptApp.applicantName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Service:</span>
                <strong className="text-primary text-right max-w-[200px]">
                  {receiptApp.certName}
                </strong>
              </div>
              <div className="flex justify-between pt-2 border-t border-border-subtle">
                <span className="font-semibold text-primary">Total Statutory Fee Paid:</span>
                <strong className="text-emerald-active tabular-nums">
                  ₹{receiptApp.feePaid}.00 (UPI / Verified)
                </strong>
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-subtle text-emerald-active text-[11px] text-center font-semibold">
              SHA-256 Tamper-Proof Hash Verified • Zero Additional Fee Permitted
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-surface-container-low text-primary text-label-sm font-semibold"
              >
                Print PDF
              </button>
              <button
                type="button"
                onClick={() => setReceiptApp(null)}
                className="px-4 py-2 rounded-xl bg-ashoka-navy text-on-primary text-label-sm font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
