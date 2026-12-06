import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CERT_LIST, GENERATED_IMAGES } from '../data/goveaseData';
import { CertId, NavPath, SavedMapBookmark, VaultDocument } from '../types';
import { formatBytes } from '../utils/goveaseLogic';
import { getBrowserStorageStats, StorageStats } from '../utils/vaultStorage';
import { computeWasmFnv1aFingerprint } from '../utils/wasmIntegrity';

interface CitizenVaultViewProps {
  vaultDocs: VaultDocument[];
  bookmarks: SavedMapBookmark[];
  onAddVaultDoc: (doc: VaultDocument) => Promise<void>;
  onDeleteVaultDoc: (id: string) => Promise<void>;
  onDeleteBookmark: (id: string) => Promise<void>;
  onOpenBookmarkOnMap: (placeId: string) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => Promise<{ ok: boolean; message: string }>;
  onNavigate: (path: NavPath) => void;
}

const CATEGORIES: Array<'All' | VaultDocument['category']> = [
  'All',
  'Identity',
  'Revenue & Land',
  'Income & Caste',
  'Family & Health',
  'Receipt',
];

const CATEGORY_COLORS: Record<VaultDocument['category'], string> = {
  Identity: 'bg-royal-indigo/10 text-royal-indigo',
  'Revenue & Land': 'bg-saffron-subtle text-saffron-accent',
  'Income & Caste': 'bg-emerald-subtle text-emerald-active',
  'Family & Health': 'bg-lotus-plum/10 text-lotus-plum',
  Receipt: 'bg-peacock-teal/10 text-peacock-teal',
};

export const CitizenVaultView: React.FC<CitizenVaultViewProps> = ({
  vaultDocs,
  bookmarks,
  onAddVaultDoc,
  onDeleteVaultDoc,
  onDeleteBookmark,
  onOpenBookmarkOnMap,
  onExportBackup,
  onImportBackup,
  onNavigate,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<
    'All' | VaultDocument['category']
  >('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [storageStats, setStorageStats] = useState<StorageStats>({
    usedBytes: 0,
    quotaBytes: 500 * 1024 * 1024,
    engine: 'IndexedDB (High-Capacity)',
  });
  const [previewDoc, setPreviewDoc] = useState<VaultDocument | null>(null);

  // Upload form state
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] =
    useState<VaultDocument['category']>('Identity');
  const [docCertId, setDocCertId] = useState<CertId | ''>('ews');
  const [docExpiry, setDocExpiry] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [pendingFile, setPendingFile] = useState<{
    name: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string;
  } | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void getBrowserStorageStats(vaultDocs).then((stats) => {
      if (active) setStorageStats(stats);
    });
    return () => {
      active = false;
    };
  }, [vaultDocs]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vaultDocs.filter((doc) => {
      const catMatch =
        selectedCategory === 'All' || doc.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.fileName.toLowerCase().includes(q) ||
        doc.notes.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q)
      );
    });
  }, [vaultDocs, selectedCategory, searchQuery]);

  const totalDocBytes = useMemo(
    () => vaultDocs.reduce((sum, d) => sum + (d.sizeBytes || 0), 0),
    [vaultDocs]
  );

  const usedPercent = Math.min(
    100,
    Math.max(
      1,
      Math.round((storageStats.usedBytes / Math.max(1, storageStats.quotaBytes)) * 100)
    )
  );

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setUploadStatus('Please keep single uploads under 15 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      setPendingFile({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataUrl,
      });
      if (!docTitle.trim()) {
        setDocTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
      }
      setUploadStatus(`Ready to store "${file.name}" (${formatBytes(file.size)})`);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) {
      setUploadStatus('Enter a document title before saving.');
      return;
    }

    const newDoc: VaultDocument = {
      id: `vault-${Date.now()}`,
      title: docTitle.trim(),
      category: docCategory,
      certId: docCertId || undefined,
      fileName: pendingFile?.name || `${docTitle.trim().replace(/\s+/g, '_')}.pdf`,
      mimeType: pendingFile?.mimeType || 'application/pdf',
      sizeBytes: pendingFile?.sizeBytes || 148000,
      addedAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      expiresOn: docExpiry || undefined,
      verifiedSource: 'Citizen Upload',
      notes: docNotes.trim() || 'Stored locally in IndexedDB Citizen Vault',
      dataUrl: pendingFile?.dataUrl,
    };

    await onAddVaultDoc(newDoc);
    setDocTitle('');
    setDocExpiry('');
    setDocNotes('');
    setPendingFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setUploadStatus(`Saved "${newDoc.title}" permanently to IndexedDB Citizen Vault.`);
    window.setTimeout(() => setUploadStatus(null), 4000);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = await onImportBackup(text);
      setImportStatus(result.message);
      window.setTimeout(() => setImportStatus(null), 4500);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col w-full">
      {/* Editorial Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-r from-peacock-teal via-ashoka-navy to-royal-indigo text-white">
        <div className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-bold uppercase tracking-wider">
              <span className="material-symbols-outlined text-[15px] text-marigold-gold">
                hard_drive
              </span>
              High-Capacity Browser IndexedDB Storage • Offline Ready
            </div>
            <h1 className="text-headline-lg font-headline-lg text-white">
              Citizen Document Vault &amp; Portable Backup Hub
            </h1>
            <p className="text-body-md text-white/85 max-w-2xl">
              Store full-resolution Aadhaar scans, Khatauni land extracts, income affidavits,
              and receipts directly in your device&apos;s high-capacity IndexedDB vault. Zero
              third-party server leaks, instant offline access at Tehsil counters, and 1-click
              JSON backup portability.
            </p>

            {/* Storage Quota Card */}
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/15 max-w-xl">
              <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                <span className="text-marigold-gold uppercase tracking-wider">
                  {storageStats.engine}
                </span>
                <span className="tabular-nums">
                  {formatBytes(totalDocBytes)} in {vaultDocs.length} files • Device Quota{' '}
                  {formatBytes(storageStats.quotaBytes)}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-marigold-gold to-emerald-400 transition-all duration-500"
                  style={{ width: `${Math.max(4, usedPercent)}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2.5 mt-3">
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="px-3.5 py-2 rounded-xl bg-saffron-accent hover:bg-secondary text-white text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  Export Full JSON Backup
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/25 flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">upload</span>
                  Restore Backup JSON
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('security-shield')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-active hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">enhanced_encryption</span>
                  AES-256 Encrypt Vault
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
                {importStatus && (
                  <span className="text-xs font-semibold text-marigold-gold">
                    {importStatus}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden shadow-2xl border-2 border-white/20 aspect-[4/3] bg-ashoka-navy/40">
              <img
                src={GENERATED_IMAGES.digilockerVaultHome}
                alt="Indian family organizing verified civic documents into digital vault at home"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <section className="max-w-[1280px] mx-auto w-full px-margin-mobile lg:px-margin py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add New Document to IndexedDB Vault */}
        <div className="lg:col-span-4 space-y-5">
          <form
            onSubmit={handleSaveDocument}
            className="bg-surface-card rounded-2xl p-5 border border-border-subtle shadow-sm space-y-4"
          >
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-royal-indigo/10 text-royal-indigo flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">cloud_upload</span>
              </div>
              <div>
                <h2 className="text-title-md font-title-md text-primary">
                  Store Document in Vault
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Persists across refreshes in IndexedDB
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-primary mb-1">
                Upload File / Scan (PDF, JPG, PNG — up to 15 MB)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                onChange={handleFilePicked}
                className="w-full text-xs text-on-surface-variant file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-royal-indigo file:text-white hover:file:bg-ashoka-navy cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-primary mb-1">
                Document Title *
              </label>
              <input
                type="text"
                required
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g., EWS Income Affidavit 2026"
                className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-body-sm text-on-surface"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-primary mb-1">
                  Category
                </label>
                <select
                  value={docCategory}
                  onChange={(e) =>
                    setDocCategory(e.target.value as VaultDocument['category'])
                  }
                  className="w-full h-10 px-2.5 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold text-on-surface"
                >
                  {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-primary mb-1">
                  Link Certificate
                </label>
                <select
                  value={docCertId}
                  onChange={(e) => setDocCertId(e.target.value as CertId | '')}
                  className="w-full h-10 px-2.5 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold text-on-surface"
                >
                  <option value="">General</option>
                  {CERT_LIST.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-primary mb-1">
                Validity / Expiry Date (Optional)
              </label>
              <input
                type="date"
                value={docExpiry}
                onChange={(e) => setDocExpiry(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-primary mb-1">
                Personal Desk Notes
              </label>
              <textarea
                rows={2}
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
                placeholder="e.g., Verified by Patwari Room 09, keep 2 self-attested copies"
                className="w-full p-2.5 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-ashoka-navy to-royal-indigo hover:opacity-95 text-white font-bold text-label-md flex items-center justify-center gap-2 shadow-md cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">save</span>
              Save to Citizen Vault
            </button>

            {uploadStatus && (
              <div className="p-2.5 rounded-xl bg-emerald-subtle text-emerald-active text-xs font-semibold">
                {uploadStatus}
              </div>
            )}
          </form>

          {/* Saved Google Maps Place ID Bookmarks */}
          <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-title-md font-title-md text-primary flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-saffron-accent">
                  pin_drop
                </span>
                Saved Civic Locations ({bookmarks.length})
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('live-maps-scanner')}
                className="text-xs font-bold text-royal-indigo hover:underline cursor-pointer"
              >
                + Scan Map
              </button>
            </div>
            <p className="text-xs text-on-surface-variant">
              Stores only Google Place IDs &amp; your personal notes. Live details are fetched
              fresh from Google Maps when opened.
            </p>
            {bookmarks.length === 0 ? (
              <div className="p-4 rounded-xl bg-surface-container-low text-xs text-on-surface-variant text-center">
                No map locations bookmarked yet. Open the Live Maps Scanner and click Save on
                any Tehsil or CSC center.
              </div>
            ) : (
              <div className="space-y-2">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="p-3 rounded-xl bg-surface-container-low border border-border-subtle flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-label-md font-bold text-primary truncate">
                        {bm.userLabel}
                      </div>
                      <div className="text-xs text-on-surface-variant mt-0.5">
                        {bm.userNote} • Saved {bm.savedAt}
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenBookmarkOnMap(bm.placeId)}
                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-royal-indigo hover:underline cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          travel_explore
                        </span>
                        Fetch Live on Maps Scanner
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteBookmark(bm.id)}
                      aria-label={`Delete ${bm.userLabel}`}
                      className="text-on-surface-variant hover:text-error p-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Searchable Vault Document Library */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-surface-card rounded-2xl p-4 border border-border-subtle shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="relative flex-1">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search stored certificates, filenames, or desk notes..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-surface-container-low border border-border-subtle text-body-sm text-on-surface"
                />
              </div>
              <button
                type="button"
                onClick={() => onNavigate('smart-document-checklist')}
                className="px-3.5 h-10 rounded-xl bg-emerald-subtle text-emerald-active font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">fact_check</span>
                Checklist &amp; Fair Cost
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={
                    selectedCategory === cat
                      ? 'px-3 py-1.5 rounded-lg bg-ashoka-navy text-white text-xs font-bold cursor-pointer'
                      : 'px-3 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold cursor-pointer'
                  }
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredDocs.map((doc) => (
              <div
                key={doc.id}
                className="bg-surface-card rounded-2xl p-4 border border-border-subtle shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${CATEGORY_COLORS[doc.category]}`}
                    >
                      {doc.category}
                    </span>
                    <span className="text-[11px] font-mono text-on-surface-variant">
                      {formatBytes(doc.sizeBytes)}
                    </span>
                  </div>

                  <h3 className="text-title-md font-title-md text-primary leading-snug">
                    {doc.title}
                  </h3>
                  <div className="text-xs font-mono text-on-surface-variant truncate">
                    {doc.fileName}
                  </div>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    {doc.notes}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-container-low text-primary font-semibold">
                      <span className="material-symbols-outlined text-[13px] text-emerald-active">
                        verified
                      </span>
                      {doc.verifiedSource}
                    </span>
                    <span className="text-on-surface-variant">Added {doc.addedAt}</span>
                    {doc.expiresOn && (
                      <span className="text-saffron-accent font-semibold">
                        Valid till {doc.expiresOn}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-border-subtle gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(doc)}
                    className="px-3 py-1.5 rounded-lg bg-royal-indigo/10 hover:bg-royal-indigo/20 text-royal-indigo text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">
                      visibility
                    </span>
                    Inspect
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteVaultDoc(doc.id)}
                    className="px-2.5 py-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/20 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">delete</span>
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          {filteredDocs.length === 0 && (
            <div className="bg-surface-card rounded-2xl p-10 border border-border-subtle text-center text-body-sm text-on-surface-variant">
              No vault documents match your current filter. Upload a new document on the left
              or clear the search bar.
            </div>
          )}
        </div>
      </section>

      {/* Document Inspector Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-ashoka-navy/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.title}
        >
          <div className="bg-surface-card rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-border-subtle space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span
                  className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold uppercase ${CATEGORY_COLORS[previewDoc.category]}`}
                >
                  {previewDoc.category}
                </span>
                <h3 className="text-title-lg font-title-lg text-primary mt-1">
                  {previewDoc.title}
                </h3>
                <p className="text-xs font-mono text-on-surface-variant">
                  {previewDoc.fileName} • {formatBytes(previewDoc.sizeBytes)} • WASM-32:{' '}
                  {
                    computeWasmFnv1aFingerprint(
                      `${previewDoc.id}:${previewDoc.fileName}:${previewDoc.notes}`
                    ).hex
                  }
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 rounded-lg hover:bg-surface-container-low text-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {previewDoc.dataUrl && previewDoc.mimeType.startsWith('image/') ? (
              <div className="rounded-xl overflow-hidden border border-border-subtle bg-surface-container-low max-h-80 flex items-center justify-center">
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.title}
                  className="max-h-80 object-contain"
                />
              </div>
            ) : (
              <div className="rounded-xl p-6 bg-surface-container-low border border-border-subtle flex items-center gap-4">
                <span className="material-symbols-outlined text-[42px] text-royal-indigo">
                  description
                </span>
                <div>
                  <div className="text-label-md font-bold text-primary">
                    {previewDoc.verifiedSource} Record
                  </div>
                  <p className="text-xs text-on-surface-variant mt-1">
                    {previewDoc.notes}
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              {previewDoc.dataUrl && (
                <a
                  href={previewDoc.dataUrl}
                  download={previewDoc.fileName}
                  className="px-4 py-2 rounded-xl bg-emerald-active text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  Download File
                </a>
              )}
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-2 rounded-xl bg-ashoka-navy text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
