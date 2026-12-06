import React, { useMemo, useState } from 'react';
import {
  CERT_LIST,
  CERTIFICATES,
  GENERATED_IMAGES,
  WELFARE_SCHEMES,
} from '../data/goveaseData';
import {
  CertId,
  EligibilityProfile,
  GrievanceDraftInput,
  NavPath,
  SocialCategory,
  TrackedApplication,
  VaultDocument,
} from '../types';
import { buildGrievanceLetter, evaluateEligibility } from '../utils/goveaseLogic';

interface WelfareEligibilityHubProps {
  applications: TrackedApplication[];
  checkedDocs: Record<string, boolean>;
  onSelectCert: (certId: CertId) => void;
  onNavigate: (path: NavPath) => void;
  onSaveToVault: (doc: VaultDocument) => Promise<void>;
  onOpenApplyModal: () => void;
}

type HubTab = 'eligibility' | 'citizen-pass' | 'grievance';

const CATEGORIES: SocialCategory[] = ['General', 'EWS', 'OBC', 'SC', 'ST'];

function buildQrGrid(seed: string): boolean[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const cells: boolean[] = [];
  for (let r = 0; r < 11; r++) {
    for (let c = 0; c < 11; c++) {
      const inFinder =
        (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
      if (inFinder) {
        cells.push(true);
      } else {
        const bit = ((hash >>> ((r * 11 + c) % 29)) ^ (r * 7 + c * 13)) & 1;
        cells.push(bit === 1);
      }
    }
  }
  return cells;
}

export const WelfareEligibilityHub: React.FC<WelfareEligibilityHubProps> = ({
  applications,
  checkedDocs,
  onSelectCert,
  onNavigate,
  onSaveToVault,
  onOpenApplyModal,
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('eligibility');

  // Parametric Eligibility Profile (myScheme / UMANG pattern)
  const [profile, setProfile] = useState<EligibilityProfile>({
    annualIncomeLakhs: 2.5,
    category: 'EWS',
    age: 24,
    ownsAgriLand: true,
    hasDisability: false,
    isStudent: true,
    residence: 'Rural',
  });
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Offline DigiLocker Citizen Pass state (Singpass / DigiLocker pattern)
  const [citizenName, setCitizenName] = useState('Aarav Sharma');
  const [districtName, setDistrictName] = useState('Bhopal Sadar, Madhya Pradesh');
  const [aadhaarLast4, setAadhaarLast4] = useState('8921');
  const [samagraId, setSamagraId] = useState('SMG-1402-8841');

  // Hierarchical Grievance & SLA Escalation Builder (UX4G / CPGRAMS pattern)
  const [grievanceInput, setGrievanceInput] = useState<GrievanceDraftInput>({
    applicantName: 'Aarav Sharma',
    applicationId: applications[0]?.id ?? 'GE-2025-EWS-9908',
    certName: applications[0]?.certName ?? 'EWS Certificate',
    tehsilName: 'Bhopal Sadar Tehsil',
    issueType: 'SLA Delay',
    escalationLevel: 2,
    details:
      'Application was checked in with complete self-attested documents and official ₹30 receipt, yet remains pending beyond the notified 7-day Lok Seva Guarantee window.',
  });
  const [copiedLetter, setCopiedLetter] = useState(false);

  const evaluation = useMemo(
    () => evaluateEligibility(profile, WELFARE_SCHEMES),
    [profile]
  );

  const grievanceLetter = useMemo(
    () => buildGrievanceLetter(grievanceInput),
    [grievanceInput]
  );

  const qrCells = useMemo(
    () =>
      buildQrGrid(
        `${citizenName}-${aadhaarLast4}-${samagraId}-${applications[0]?.token ?? 'B84'}`
      ),
    [citizenName, aadhaarLast4, samagraId, applications]
  );

  const handlePrepareCert = (certId: CertId) => {
    onSelectCert(certId);
    onNavigate('smart-document-checklist');
  };

  const handleSaveEligibilityReport = async () => {
    const schemeNames = evaluation.matchedSchemes.map((s) => s.name).join(', ');
    await onSaveToVault({
      id: `vault-elig-${Date.now()}`,
      title: `Welfare Eligibility Report (${evaluation.matchedSchemes.length} Schemes)`,
      category: 'Income & Caste',
      fileName: `GovEase_Welfare_Match_${profile.category}.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 118500,
      addedAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      verifiedSource: 'GovEase Receipt',
      notes: `Estimated Annual Benefit: ₹${evaluation.estimatedAnnualBenefitInr.toLocaleString('en-IN')}. Matched: ${schemeNames || 'None'}.`,
    });
    setSavedNotice('Eligibility & Scheme dossier saved permanently to Citizen Vault.');
    window.setTimeout(() => setSavedNotice(null), 4000);
  };

  const handleSaveGrievanceToVault = async () => {
    await onSaveToVault({
      id: `vault-grv-${Date.now()}`,
      title: `Level ${grievanceInput.escalationLevel} Appeal — ${grievanceInput.applicationId}`,
      category: 'Receipt',
      fileName: `GovEase_Appeal_L${grievanceInput.escalationLevel}_${grievanceInput.applicationId}.txt`,
      mimeType: 'text/plain',
      sizeBytes: grievanceLetter.body.length * 2,
      addedAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      verifiedSource: 'GovEase Receipt',
      notes: `${grievanceLetter.authorityTitle} · ${grievanceLetter.statutoryClause}`,
    });
    setSavedNotice('Statutory escalation notice archived in your Citizen Vault.');
    window.setTimeout(() => setSavedNotice(null), 4000);
  };

  const handleCopyLetter = async () => {
    try {
      await navigator.clipboard.writeText(grievanceLetter.body);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = grievanceLetter.body;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedLetter(true);
    window.setTimeout(() => setCopiedLetter(false), 3000);
  };

  return (
    <div className="flex flex-col w-full">
      {/* Full-Bleed Golden Agricultural & Civic Campus Backdrop Hero */}
      <section className="relative overflow-hidden bg-ashoka-navy text-white">
        <img
          src={GENERATED_IMAGES.bgSchemeWelfareBanner}
          alt="Golden hour Indian agricultural landscape and solar civic campus"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-50 pointer-events-none"
        />
        <div className="absolute inset-0 civic-warm-scrim pointer-events-none" />

        <div className="relative max-w-[1280px] mx-auto px-margin-mobile lg:px-margin py-8 lg:py-10 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-8 space-y-2.5">
              <div className="text-xs font-semibold tracking-wider text-amber-200">
                Unified Citizen Entitlement Suite · myScheme · DigiLocker Pass · UX4G Grievance Tree
              </div>
              <h1 className="text-headline-lg font-headline-lg text-white leading-tight [text-wrap:balance]">
                Welfare Eligibility Finder, Digital Citizen Pass &amp; Statutory Appeals
              </h1>
              <p className="text-body-md text-white/90 max-w-2xl">
                Check which Central and State welfare schemes your household qualifies for, generate an offline-ready verified Tehsil Entry Pass, or draft a 3-tier Lok Seva Guarantee escalation notice in seconds.
              </p>
            </div>

            {/* Highlighted Benefit Unlock Summary */}
            <div className="lg:col-span-4 bg-ashoka-navy/65 backdrop-blur-md rounded-2xl p-5 border border-amber-200/35 shadow-2xl">
              <div className="text-xs font-semibold text-amber-200">
                Matched Annual Citizen Benefits
              </div>
              <div className="text-display-lg font-display-lg text-white tabular-nums mt-0.5 leading-none">
                ₹{evaluation.estimatedAnnualBenefitInr.toLocaleString('en-IN')}
              </div>
              <div className="text-xs text-white/90 mt-2 flex items-center justify-between gap-2">
                <span>
                  {evaluation.matchedSchemes.length} of {WELFARE_SCHEMES.length} schemes eligible
                </span>
                <span className="font-mono font-bold text-amber-200">
                  {evaluation.recommendedCertIds.length} certs needed
                </span>
              </div>
            </div>
          </div>

          {/* 3-Tab Segmented Workspace Switcher */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(
              [
                {
                  id: 'eligibility',
                  label: 'Parametric Eligibility & Schemes',
                  icon: 'volunteer_activism',
                },
                {
                  id: 'citizen-pass',
                  label: 'Offline DigiLocker Citizen Pass',
                  icon: 'qr_code_2',
                },
                {
                  id: 'grievance',
                  label: '3-Tier SLA Grievance Escalation',
                  icon: 'gavel',
                },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={
                    active
                      ? 'px-4 py-2.5 rounded-xl bg-white text-ashoka-navy font-bold text-label-md shadow-lg flex items-center gap-2 transition-all whitespace-nowrap shrink-0'
                      : 'px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/22 text-white font-semibold text-label-md border border-white/20 flex items-center gap-2 transition-all whitespace-nowrap shrink-0'
                  }
                >
                  <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <section className="max-w-[1280px] mx-auto w-full px-margin-mobile lg:px-margin py-8">
        {savedNotice && (
          <div className="mb-6 p-4 rounded-xl bg-emerald-subtle border border-emerald-active/25 text-emerald-active text-body-sm font-semibold flex items-center justify-between gap-3">
            <span>{savedNotice}</span>
            <button
              type="button"
              onClick={() => onNavigate('citizen-vault')}
              className="text-xs font-bold underline whitespace-nowrap"
            >
              Open Citizen Vault →
            </button>
          </div>
        )}

        {/* TAB 1: PARAMETRIC ELIGIBILITY & SCHEMES */}
        {activeTab === 'eligibility' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Controls: Citizen Profile Parameters */}
            <div className="lg:col-span-4 bg-surface-card rounded-2xl p-6 border border-border-subtle civic-indigo-spotlight space-y-5">
              <div>
                <h2 className="text-title-lg font-title-lg text-primary">
                  Household Eligibility Profile
                </h2>
                <p className="text-body-sm text-on-surface-variant mt-1">
                  Adjust sliders and attributes to instantly recalculate eligible schemes and prerequisite Tehsil certificates.
                </p>
              </div>

              {/* Annual Family Income Slider */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-label-md">
                  <label htmlFor="income-slider" className="text-primary">
                    Annual Household Income
                  </label>
                  <span className="font-mono font-bold text-saffron-accent tabular-nums">
                    ₹{profile.annualIncomeLakhs.toFixed(1)} Lakh
                  </span>
                </div>
                <input
                  id="income-slider"
                  type="range"
                  min={0.5}
                  max={12}
                  step={0.5}
                  value={profile.annualIncomeLakhs}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      annualIncomeLakhs: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-saffron-accent"
                />
                <div className="flex justify-between text-xs text-on-surface-variant tabular-nums">
                  <span>₹0.5L</span>
                  <span>₹3L (BPL)</span>
                  <span>₹8L (EWS/NCL)</span>
                  <span>₹12L</span>
                </div>
              </div>

              {/* Age Slider */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-label-md">
                  <label htmlFor="age-slider" className="text-primary">
                    Applicant Age
                  </label>
                  <span className="font-mono font-bold text-royal-indigo tabular-nums">
                    {profile.age} years
                  </span>
                </div>
                <input
                  id="age-slider"
                  type="range"
                  min={16}
                  max={85}
                  step={1}
                  value={profile.age}
                  onChange={(e) =>
                    setProfile((p) => ({ ...p, age: Number(e.target.value) }))
                  }
                  className="w-full accent-royal-indigo"
                />
              </div>

              {/* Social Category */}
              <div className="space-y-2">
                <div className="text-label-md text-primary">Social Category</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setProfile((p) => ({ ...p, category: cat }))}
                      className={
                        profile.category === cat
                          ? 'py-2 rounded-lg bg-ashoka-navy text-white text-xs font-bold shadow-xs'
                          : 'py-2 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold'
                      }
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Residence Toggle */}
              <div className="space-y-2">
                <div className="text-label-md text-primary">Residence Area</div>
                <div className="grid grid-cols-2 gap-2">
                  {(['Rural', 'Urban'] as const).map((area) => (
                    <button
                      key={area}
                      type="button"
                      onClick={() => setProfile((p) => ({ ...p, residence: area }))}
                      className={
                        profile.residence === area
                          ? 'py-2 rounded-lg bg-peacock-teal text-white text-xs font-bold'
                          : 'py-2 rounded-lg bg-surface-container-low text-on-surface text-xs font-semibold'
                      }
                    >
                      {area} Area
                    </button>
                  ))}
                </div>
              </div>

              {/* Checkboxes */}
              <div className="space-y-2.5 pt-2 border-t border-border-subtle">
                <label className="flex items-center gap-3 text-body-sm text-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profile.isStudent}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, isStudent: e.target.checked }))
                    }
                    className="w-4 h-4 accent-royal-indigo"
                  />
                  <span>Enrolled in Higher Secondary / College / University</span>
                </label>
                <label className="flex items-center gap-3 text-body-sm text-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profile.ownsAgriLand}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, ownsAgriLand: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-active"
                  />
                  <span>Family holds cultivable agricultural land</span>
                </label>
                <label className="flex items-center gap-3 text-body-sm text-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profile.hasDisability}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, hasDisability: e.target.checked }))
                    }
                    className="w-4 h-4 accent-lotus-plum"
                  />
                  <span>Benchmark disability (40%+ Divyangjan)</span>
                </label>
              </div>

              <button
                type="button"
                onClick={() => void handleSaveEligibilityReport()}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-saffron-accent to-marigold-gold hover:opacity-95 text-white font-bold text-label-md flex items-center justify-center gap-2 shadow-md"
              >
                <span className="material-symbols-outlined text-[18px]">save</span>
                <span>Save Eligibility Report to Vault</span>
              </button>
            </div>

            {/* Right Results: Matched Schemes & Required Certificates */}
            <div className="lg:col-span-8 space-y-5">
              {/* Recommended Certificates Bundle Strip */}
              <div className="bg-surface-card rounded-2xl p-5 border border-border-subtle shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-title-md font-title-md text-primary">
                      Prerequisite Certificates Needed to Unlock All Matched Benefits
                    </h3>
                    <p className="text-xs text-on-surface-variant">
                      Click any certificate to open its DigiLocker checklist and exact counter fee guide.
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-active tabular-nums">
                    Official Tehsil Fee: ₹20–₹30 each
                  </span>
                </div>

                {evaluation.recommendedCertIds.length === 0 ? (
                  <p className="text-body-sm text-on-surface-variant">
                    Lower the household income bracket or toggle student/farmer/senior criteria on the left to discover matching welfare schemes.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {evaluation.recommendedCertIds.map((cid) => {
                      const c = CERTIFICATES[cid];
                      const ready = c.documents.filter((d) => checkedDocs[d.id]).length;
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => handlePrepareCert(cid)}
                          className="px-3.5 py-2 rounded-xl bg-surface-container-low hover:bg-ashoka-navy hover:text-white text-primary text-xs font-bold transition-colors flex items-center gap-2"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            {c.icon}
                          </span>
                          <span>{c.shortName}</span>
                          <span className="opacity-75 font-mono">
                            ({ready}/{c.documents.length})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Matched Welfare Scheme Cards */}
              {evaluation.matchedSchemes.length === 0 ? (
                <div className="bg-surface-card rounded-2xl p-10 border border-border-subtle text-center space-y-2">
                  <span className="material-symbols-outlined text-[36px] text-on-surface-variant">
                    search_off
                  </span>
                  <h3 className="text-title-md font-title-md text-primary">
                    No Income-Targeted Welfare Schemes Matched Above ₹8L
                  </h3>
                  <p className="text-body-sm text-on-surface-variant max-w-md mx-auto">
                    You can still use GovEase for universal civic certificates like Marriage Registration, Domicile, Birth/Death, Character Verification, and Land Mutation.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {evaluation.matchedSchemes.map((scheme) => (
                    <div
                      key={scheme.id}
                      className="bg-surface-card rounded-2xl border border-border-subtle shadow-sm hover:shadow-lg transition-shadow overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div
                          className={`h-2 w-full bg-gradient-to-r ${scheme.accentGradient}`}
                        />
                        <div className="p-5 space-y-2.5">
                          <div className="text-xs text-on-surface-variant">
                            {scheme.ministry} · {scheme.officialPortalLabel}
                          </div>
                          <h3 className="text-title-md font-title-md text-primary leading-snug">
                            {scheme.name}
                          </h3>
                          <div className="text-label-md font-bold text-emerald-active">
                            {scheme.benefitHeadline}
                          </div>
                          <p className="text-body-sm text-on-surface-variant leading-relaxed">
                            {scheme.summary}
                          </p>
                        </div>
                      </div>

                      <div className="px-5 py-3.5 bg-surface-container-low/70 border-t border-border-subtle flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-on-surface-variant">
                          Requires:{' '}
                          <strong className="text-primary">
                            {scheme.requiredCertIds
                              .map((id) => CERTIFICATES[id].shortName)
                              .join(', ')}
                          </strong>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePrepareCert(scheme.requiredCertIds[0])}
                          className="px-3 py-1.5 rounded-lg bg-ashoka-navy hover:bg-royal-indigo text-white text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          Prepare Dossier →
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: OFFLINE DIGILOCKER CITIZEN PASS (Singpass / DigiLocker Pattern) */}
        {activeTab === 'citizen-pass' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Live Editable Pass Preview */}
            <div className="lg:col-span-7">
              <div className="relative rounded-3xl overflow-hidden shadow-2xl bg-ashoka-navy text-white border border-white/15">
                <img
                  src={GENERATED_IMAGES.bgParliamentGolden}
                  alt="Indian civic architectural colonnades"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
                />
                <div className="absolute inset-0 bg-gradient-to-br from-ashoka-navy/92 via-royal-indigo/82 to-peacock-teal/78 pointer-events-none" />
                <div className="h-1.5 w-full tricolor-ribbon relative z-10" />

                <div className="relative z-10 p-6 sm:p-8 space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-xs uppercase tracking-widest text-amber-200 font-bold">
                        GovEase Bharat · Verified Citizen Gate Pass
                      </div>
                      <h2 className="text-headline-md font-headline-md text-white mt-1">
                        {citizenName || 'Citizen Name'}
                      </h2>
                      <div className="text-body-sm text-white/80">
                        {districtName}
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs text-amber-200">
                      <div>UIDAI e-KYC Verified</div>
                      <div className="text-white text-sm font-bold mt-0.5 tabular-nums">
                        XXXX-XXXX-{aadhaarLast4 || '0000'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
                    <div className="sm:col-span-8 grid grid-cols-2 gap-4 bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/15">
                      <div>
                        <div className="text-[11px] text-white/70">Family Samagra ID</div>
                        <div className="font-mono text-sm font-bold text-white mt-0.5 tabular-nums">
                          {samagraId}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-white/70">Active Priority Token</div>
                        <div className="font-mono text-sm font-bold text-amber-200 mt-0.5 tabular-nums">
                          {applications[0]?.token ?? '#B-84'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-white/70">Active Applications</div>
                        <div className="text-sm font-bold text-white mt-0.5 tabular-nums">
                          {applications.length} Tracked Files
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-white/70">Official Fee Shield</div>
                        <div className="text-sm font-bold text-emerald-300 mt-0.5">
                          Zero-Tout Verified
                        </div>
                      </div>
                    </div>

                    {/* Deterministic Verification QR SVG */}
                    <div className="sm:col-span-4 flex flex-col items-center">
                      <div className="bg-white p-3 rounded-2xl shadow-lg">
                        <svg
                          viewBox="0 0 110 110"
                          className="w-28 h-28"
                          role="img"
                          aria-label="Citizen Gate Verification QR Code"
                        >
                          {qrCells.map((filled, idx) => {
                            if (!filled) return null;
                            const r = Math.floor(idx / 11);
                            const c = idx % 11;
                            return (
                              <rect
                                key={idx}
                                x={c * 10}
                                y={r * 10}
                                width={9}
                                height={9}
                                rx={1.5}
                                fill="#0A2540"
                              />
                            );
                          })}
                        </svg>
                      </div>
                      <span className="text-[11px] text-white/80 mt-2 font-mono">
                        Scan at Gate 2 Helpdesk
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/15 text-xs text-white/80">
                    <span>Offline Cached · Works without mobile internet inside Tehsil courts</span>
                    <div className="flex items-center gap-2 no-print">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-3.5 py-2 rounded-lg bg-white text-ashoka-navy font-bold"
                      >
                        Print Gate Pass
                      </button>
                      <button
                        type="button"
                        onClick={onOpenApplyModal}
                        className="px-3.5 py-2 rounded-lg bg-saffron-accent text-white font-bold"
                      >
                        Book New Token
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Pass Customization Form */}
            <div className="lg:col-span-5 bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-sm space-y-4">
              <h3 className="text-title-lg font-title-lg text-primary">
                Personalize Your Offline Tehsil Pass
              </h3>
              <p className="text-body-sm text-on-surface-variant">
                Update your details below to refresh the QR gate pass immediately before heading to your local Tehsil or Lok Seva Kendra.
              </p>

              <div>
                <label className="block text-xs font-bold text-primary mb-1">
                  Full Citizen Name (as on Aadhaar)
                </label>
                <input
                  type="text"
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-body-sm text-on-surface"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-primary mb-1">
                  District &amp; Tehsil Jurisdiction
                </label>
                <input
                  type="text"
                  value={districtName}
                  onChange={(e) => setDistrictName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-body-sm text-on-surface"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-primary mb-1">
                    Aadhaar Last 4 Digits
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={aadhaarLast4}
                    onChange={(e) =>
                      setAadhaarLast4(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-body-sm font-mono text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-primary mb-1">
                    Samagra / Ration ID
                  </label>
                  <input
                    type="text"
                    value={samagraId}
                    onChange={(e) => setSamagraId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-body-sm font-mono text-on-surface"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: HIERARCHICAL 3-TIER GRIEVANCE & SLA ESCALATION BUILDER (UX4G / CPGRAMS) */}
        {activeTab === 'grievance' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-sm space-y-4">
              <div>
                <h2 className="text-title-lg font-title-lg text-primary">
                  Statutory Appeal &amp; Escalation Builder
                </h2>
                <p className="text-body-sm text-on-surface-variant mt-1">
                  Under the State Lok Seva Guarantee Act, officers face ₹250/day statutory penalties for unjustified SLA delays. Choose your escalation tier to draft a ready-to-file appeal.
                </p>
              </div>

              {/* 3-Tier Escalation Ladder */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-primary">
                  Select Appellate Authority Level
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { lvl: 1, title: 'Level 1', sub: 'SDM / Tehsildar' },
                      { lvl: 2, title: 'Level 2', sub: 'District Collector' },
                      { lvl: 3, title: 'Level 3', sub: 'State Commission' },
                    ] as const
                  ).map((tier) => (
                    <button
                      key={tier.lvl}
                      type="button"
                      onClick={() =>
                        setGrievanceInput((g) => ({
                          ...g,
                          escalationLevel: tier.lvl,
                        }))
                      }
                      className={
                        grievanceInput.escalationLevel === tier.lvl
                          ? 'p-2.5 rounded-xl bg-ashoka-navy text-white text-left shadow-sm'
                          : 'p-2.5 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface text-left'
                      }
                    >
                      <div className="text-xs font-bold">{tier.title}</div>
                      <div className="text-[11px] opacity-80 truncate">{tier.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-primary mb-1">
                    Applicant Name
                  </label>
                  <input
                    type="text"
                    value={grievanceInput.applicantName}
                    onChange={(e) =>
                      setGrievanceInput((g) => ({
                        ...g,
                        applicantName: e.target.value,
                      }))
                    }
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-body-sm text-on-surface"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-primary mb-1">
                    Application / Token ID
                  </label>
                  <input
                    type="text"
                    value={grievanceInput.applicationId}
                    onChange={(e) =>
                      setGrievanceInput((g) => ({
                        ...g,
                        applicationId: e.target.value,
                      }))
                    }
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle text-body-sm font-mono text-on-surface"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-primary mb-1">
                    Certificate Service
                  </label>
                  <select
                    value={grievanceInput.certName}
                    onChange={(e) =>
                      setGrievanceInput((g) => ({ ...g, certName: e.target.value }))
                    }
                    className="w-full h-10 px-2.5 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold text-on-surface"
                  >
                    {CERT_LIST.map((c) => (
                      <option key={c.id} value={c.shortName}>
                        {c.shortName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-primary mb-1">
                    Grievance Category
                  </label>
                  <select
                    value={grievanceInput.issueType}
                    onChange={(e) =>
                      setGrievanceInput((g) => ({
                        ...g,
                        issueType: e.target.value as GrievanceDraftInput['issueType'],
                      }))
                    }
                    className="w-full h-10 px-2.5 rounded-xl bg-surface-container-low border border-border-subtle text-xs font-semibold text-on-surface"
                  >
                    <option value="SLA Delay">SLA Delay</option>
                    <option value="Illegal Fee / Tout Demand">
                      Illegal Fee / Tout Demand
                    </option>
                    <option value="Wrongful Rejection">Wrongful Rejection</option>
                    <option value="Officer Absent">Officer Absent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-primary mb-1">
                  Incident Details
                </label>
                <textarea
                  rows={3}
                  value={grievanceInput.details}
                  onChange={(e) =>
                    setGrievanceInput((g) => ({ ...g, details: e.target.value }))
                  }
                  className="w-full p-3 rounded-xl bg-surface-container-low border border-border-subtle text-body-sm text-on-surface"
                />
              </div>
            </div>

            {/* Right: Live Statutory Appeal Letter Preview */}
            <div className="lg:col-span-7 bg-surface-card rounded-2xl p-6 border border-border-subtle shadow-md space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-border-subtle">
                <div>
                  <div className="text-xs font-bold text-saffron-accent">
                    {grievanceLetter.statutoryClause}
                  </div>
                  <h3 className="text-title-md font-title-md text-primary mt-0.5">
                    {grievanceLetter.authorityTitle}
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2 no-print">
                  <button
                    type="button"
                    onClick={() => void handleCopyLetter()}
                    className="px-3.5 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-primary text-xs font-bold flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      content_copy
                    </span>
                    <span>{copiedLetter ? 'Copied ✓' : 'Copy Appeal'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveGrievanceToVault()}
                    className="px-3.5 py-2 rounded-xl bg-royal-indigo hover:bg-ashoka-navy text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">save</span>
                    <span>Archive in Vault</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3.5 py-2 rounded-xl bg-ashoka-navy text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">print</span>
                    <span>Print</span>
                  </button>
                </div>
              </div>

              <pre className="whitespace-pre-wrap font-sans text-body-sm text-on-surface leading-relaxed bg-surface-container-low/60 p-5 rounded-xl border border-border-subtle">
                {grievanceLetter.body}
              </pre>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
