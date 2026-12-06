import React, { useState } from 'react';
import { CERT_LIST, CERTIFICATES, GENERATED_IMAGES } from '../data/goveaseData';
import { BadgeTone, CertId, NavPath, VaultDocument } from '../types';

interface SmartDocumentChecklistProps {
  selectedCertId: CertId;
  onSelectCert: (certId: CertId) => void;
  checkedDocs: Record<string, boolean>;
  onToggleDoc: (docId: string) => void;
  onSetDocsChecked: (docIds: string[], value: boolean) => void;
  onOpenApplyModal: () => void;
  onSaveChecklistToVault: (doc: VaultDocument) => Promise<void>;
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

export const SmartDocumentChecklist: React.FC<SmartDocumentChecklistProps> = ({
  selectedCertId,
  onSelectCert,
  checkedDocs,
  onToggleDoc,
  onSetDocsChecked,
  onOpenApplyModal,
  onSaveChecklistToVault,
  onNavigate,
}) => {
  const cert = CERTIFICATES[selectedCertId];
  const [fetchingDigiLocker, setFetchingDigiLocker] = useState(false);
  const [digiLockerFetched, setDigiLockerFetched] = useState<Record<string, boolean>>({});
  const [xeroxRate, setXeroxRate] = useState<number>(2);
  const [vaultSavedToast, setVaultSavedToast] = useState(false);

  const totalDocs = cert.documents.length;
  const readyCount = cert.documents.filter((d) => checkedDocs[d.id]).length;
  const percent = totalDocs > 0 ? Math.round((readyCount / totalDocs) * 100) : 0;

  const stampTotal = cert.documents.reduce((sum, d) => sum + d.stampCost, 0);
  const xeroxTotal = cert.photocopyCount * xeroxRate;
  const totalFairCost = cert.statutoryFee + stampTotal + xeroxTotal;
  const moneySaved = Math.max(0, cert.typicalToutFee - totalFairCost);

  const handleDigiLockerPull = () => {
    setFetchingDigiLocker(true);
    window.setTimeout(() => {
      const eligibleIds = cert.documents
        .filter((d) => d.digiLockerAvailable)
        .map((d) => d.id);
      onSetDocsChecked(eligibleIds, true);
      setDigiLockerFetched((prev) => ({
        ...prev,
        ...Object.fromEntries(eligibleIds.map((id) => [id, true])),
      }));
      setFetchingDigiLocker(false);
    }, 800);
  };

  const handleSaveSnapshotToVault = async () => {
    const readyTitles = cert.documents
      .filter((d) => checkedDocs[d.id])
      .map((d) => d.title)
      .join(', ');
    await onSaveChecklistToVault({
      id: `vault-chk-${cert.id}-${Date.now()}`,
      title: `${cert.shortName} Readiness Dossier (${percent}%)`,
      category: 'Receipt',
      certId: cert.id,
      fileName: `GovEase_${cert.dossierPrefix}_Checklist.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 92400,
      addedAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      verifiedSource: 'GovEase Receipt',
      notes: `Fair Budget ₹${totalFairCost} (Official ₹${cert.statutoryFee}). Ready docs: ${readyTitles || 'None checked yet'}.`,
    });
    setVaultSavedToast(true);
    window.setTimeout(() => setVaultSavedToast(false), 3500);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <section className="w-full py-8 lg:py-12">
      <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin space-y-6">
        {/* Header with Editorial Visual Showcase */}
        <div className="bg-surface-card rounded-2xl shadow-lg overflow-hidden border border-border-subtle grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-8 p-6 flex flex-col justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-label-sm text-secondary uppercase tracking-wider mb-1">
                <span className="material-symbols-outlined text-[16px]">fact_check</span>
                <span>Pre-Arrival Verification &amp; DigiLocker Pull</span>
              </div>
              <h1 className="text-headline-md lg:text-headline-lg font-headline-lg text-primary">
                Smart Document Checklist &amp; Fair Cost Calculator
              </h1>
              <p className="text-body-sm text-on-surface-variant mt-1">
                Auto-verify DigiLocker records, save your readiness snapshot to the offline Citizen Vault, and calculate exact photocopy &amp; statutory fees before visiting your Tehsil office.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 no-print">
              <button
                type="button"
                onClick={handlePrint}
                className="px-4 py-2.5 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-primary text-label-md font-label-md flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">print</span>
                <span>Print Checklist</span>
              </button>
              <button
                type="button"
                onClick={handleDigiLockerPull}
                disabled={fetchingDigiLocker}
                className="px-4 py-2.5 rounded-xl bg-emerald-active hover:bg-emerald-active/90 text-on-primary text-label-md font-label-md flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <span
                  className={`material-symbols-outlined text-[18px] ${
                    fetchingDigiLocker ? 'animate-spin' : ''
                  }`}
                >
                  {fetchingDigiLocker ? 'sync' : 'folder_shared'}
                </span>
                <span>
                  {fetchingDigiLocker
                    ? 'Connecting DigiLocker...'
                    : 'Auto-Fetch from DigiLocker'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSnapshotToVault()}
                className="px-4 py-2.5 rounded-xl bg-royal-indigo hover:bg-ashoka-navy text-white text-label-md font-label-md flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">save</span>
                <span>{vaultSavedToast ? 'Saved to Vault ✓' : 'Save Snapshot to Vault'}</span>
              </button>
              {vaultSavedToast && (
                <button
                  type="button"
                  onClick={() => onNavigate('citizen-vault')}
                  className="text-xs font-bold text-royal-indigo underline cursor-pointer"
                >
                  Open Vault →
                </button>
              )}
            </div>
          </div>
          <div className="lg:col-span-4 relative min-h-[180px] bg-ashoka-navy">
            <img
              src={GENERATED_IMAGES.digilockerVaultHome}
              alt="Citizen family organizing documents for Tehsil verification"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ashoka-navy/90 via-ashoka-navy/40 to-transparent p-3.5 text-white">
              <div className="text-[11px] font-bold uppercase tracking-wider text-marigold-gold">
                Zero Rejection Shield
              </div>
              <div className="text-xs text-white/90">
                12 statutory checklists synced with Indian state e-District portals
              </div>
            </div>
          </div>
        </div>

        {/* Certificate Switcher */}
        <div className="flex flex-wrap gap-2 no-print">
          {CERT_LIST.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectCert(item.id)}
              className={
                item.id === selectedCertId
                  ? 'px-4 py-2 rounded-full bg-ashoka-navy text-on-primary text-label-sm font-label-sm flex items-center gap-1.5 shadow-sm'
                  : 'px-4 py-2 rounded-full bg-surface-card text-primary hover:bg-surface-container-low text-label-sm font-label-sm flex items-center gap-1.5 shadow-sm transition-colors'
              }
            >
              <span className="material-symbols-outlined text-[16px]">
                {item.icon}
              </span>
              <span>{item.shortName}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Document List */}
          <div className="lg:col-span-8 bg-surface-card p-6 rounded-2xl shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border-subtle">
              <div>
                <h2 className="text-title-lg font-title-lg text-primary">
                  {cert.searchTitle}
                </h2>
                <span className="text-label-sm text-on-surface-variant font-normal">
                  Processing SLA: <strong className="text-primary">{cert.slaDays}</strong> • Counter: <strong className="text-primary">{cert.roomLabel}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() =>
                    onSetDocsChecked(
                      cert.documents.map((d) => d.id),
                      true
                    )
                  }
                  className="text-label-sm text-emerald-active hover:underline"
                >
                  Check All
                </button>
                <span className="text-on-surface-variant">•</span>
                <button
                  type="button"
                  onClick={() =>
                    onSetDocsChecked(
                      cert.documents.map((d) => d.id),
                      false
                    )
                  }
                  className="text-label-sm text-on-surface-variant hover:text-primary"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Progress bar */}
            <div>
              <div className="flex items-center justify-between text-label-sm mb-1.5">
                <span className="text-primary">
                  Readiness Score: <strong className="tabular-nums">{percent}%</strong>
                </span>
                <span className="text-emerald-active tabular-nums">
                  {readyCount} of {totalDocs} verified
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-surface-container-low overflow-hidden">
                <div
                  className="h-full bg-emerald-active rounded-full transition-all duration-300"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>

            {/* Rows */}
            <div className="space-y-3 pt-1">
              {cert.documents.map((doc) => {
                const isChecked = !!checkedDocs[doc.id];
                const isFetched = !!digiLockerFetched[doc.id];
                return (
                  <label
                    key={doc.id}
                    className={`flex items-start gap-3.5 p-4 rounded-xl cursor-pointer transition-colors ${
                      isChecked
                        ? 'bg-emerald-subtle/50 border border-emerald-active/25'
                        : 'bg-surface-container-low/70 hover:bg-surface-container-low border border-transparent'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => onToggleDoc(doc.id)}
                      className="w-5 h-5 accent-emerald-active mt-0.5 cursor-pointer shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-title-md text-[15px] font-semibold text-primary">
                          {doc.title}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {doc.digiLockerAvailable && (
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                                isFetched
                                  ? 'bg-emerald-active text-white'
                                  : 'bg-surface-container-high text-primary'
                              }`}
                            >
                              {isFetched ? '✓ DigiLocker Synced' : 'DigiLocker Eligible'}
                            </span>
                          )}
                          <span
                            className={`text-label-sm px-2 py-0.5 rounded ${TONE_CLASSES[doc.tagTone]}`}
                          >
                            {doc.tag}
                          </span>
                        </div>
                      </div>
                      <p className="text-body-sm text-on-surface-variant mt-1">
                        {doc.description}
                      </p>
                      <div className="flex items-center gap-4 mt-2 text-[12px] text-on-surface-variant tabular-nums">
                        <span>Copies needed: {doc.copiesNeeded}</span>
                        {doc.stampCost > 0 && (
                          <span className="text-error font-semibold">
                            Official Stamp: ₹{doc.stampCost}
                          </span>
                        )}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Right: Anti-Tout Fair Cost Calculator */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-surface-card p-6 rounded-2xl shadow-lg space-y-4">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-saffron-accent text-[24px]">
                  calculate
                </span>
                <h3 className="text-title-lg font-title-lg text-primary">
                  Fair Cost Calculator
                </h3>
              </div>

              <div className="space-y-2.5 text-body-sm">
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">Official Statutory Fee</span>
                  <strong className="text-primary tabular-nums">₹{cert.statutoryFee}</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">Court Fee Stamp</span>
                  <strong className="text-primary tabular-nums">₹{stampTotal}</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">
                    Photocopies ({cert.photocopyCount} × ₹{xeroxRate})
                  </span>
                  <strong className="text-primary tabular-nums">₹{xeroxTotal}</strong>
                </div>
                <div className="pt-2 no-print">
                  <label className="text-label-sm text-on-surface-variant block mb-1 font-normal">
                    Adjust local Xerox rate (₹{xeroxRate}/page):
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={xeroxRate}
                    onChange={(e) => setXeroxRate(Number(e.target.value))}
                    className="w-full accent-ashoka-navy"
                  />
                </div>
                <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-title-md">
                  <span className="text-primary font-semibold">Total Fair Budget</span>
                  <span className="text-emerald-active font-bold tabular-nums">
                    ₹{totalFairCost}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-saffron-subtle space-y-1">
                <div className="flex items-center justify-between text-label-sm">
                  <span className="text-secondary">Typical Tout Demand:</span>
                  <span className="line-through text-error tabular-nums">
                    ₹{cert.typicalToutFee}
                  </span>
                </div>
                <div className="flex items-center justify-between text-title-md">
                  <span className="text-primary font-semibold">You Save:</span>
                  <span className="text-emerald-active font-bold tabular-nums">
                    ₹{moneySaved}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenApplyModal}
                className="w-full py-3 rounded-xl bg-ashoka-navy hover:bg-primary text-on-primary text-label-md font-label-md shadow-md transition-colors no-print"
              >
                Submit Dossier &amp; Pay ₹{cert.statutoryFee}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
