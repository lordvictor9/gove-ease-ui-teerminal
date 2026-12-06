import React, { useState } from 'react';
import { CERTIFICATES } from '../data/goveaseData';
import { CertId, NavPath, SosReport, TrackedApplication } from '../types';

/* 1. Exact Stitch Pitch Deck & GovTech Enterprise Modal */
interface PitchDeckModalProps {
  open: boolean;
  onClose: () => void;
}

export const PitchDeckModal: React.FC<PitchDeckModalProps> = ({ open, onClose }) => {
  const [downloaded, setDownloaded] = useState(false);

  if (!open) return null;

  const handleDownloadBrief = () => {
    const content = [
      'GOVEASE — ENTERPRISE EXECUTIVE BRIEF (NeGD / STATE IT DEPT PROPOSAL)',
      '====================================================================',
      '',
      'Mission: One-Trip Certificate Clearance Desk across 7,100+ Tehsil & Taluk offices.',
      '',
      'Key Impact Metrics:',
      '- Statutory Fee Enforcement: Rs.30 ONLY (Zero hidden tout fees)',
      '- Resolution: 1 Trip vs. 4 Trips average',
      '- Reduction in Agent Extortion: 87%',
      '- Avg. Time Saved per Citizen: 4.2 hours',
      '',
      'Deployment Architecture Highlights:',
      '1. Serverless microservices integration with State NIC e-District APIs.',
      '2. Bhashini-powered speech-to-text in 22 constitutional languages.',
      '3. Aadhaar Biometric Attendance System (BAS) reconciliation to eliminate empty counter delays.',
      '4. Offline SMS (51969) & USSD (*99*14#) fallback for 350M+ feature phone users.',
      '',
      'Helplines: National Consumer 1915 | Anti-Corruption Bureau 1064',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'GovEase-Executive-Brief-NeGD.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 3500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-surface-card rounded-2xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 text-on-surface-variant hover:text-primary p-1 rounded-lg"
          type="button"
        >
          <span className="material-symbols-outlined text-[24px]">close</span>
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-saffron-accent text-on-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">
              corporate_fare
            </span>
          </div>
          <div>
            <h3 className="font-headline-sm text-headline-sm text-primary">
              GovEase Enterprise Dossier
            </h3>
            <span className="text-label-sm font-label-sm text-secondary">
              National e-Governance Division (NeGD) Proposal
            </span>
          </div>
        </div>

        <p className="text-body-sm font-body-sm text-on-surface-variant mb-6">
          GovEase bridges the gap between state digital portals and ground reality at 7,100+ Tehsil and Taluk offices across India through AI-assisted wayfinding and WhatsApp OCR pipelines.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="p-4 rounded-xl bg-surface-container-low text-center">
            <div className="text-headline-md font-headline-md text-primary tabular-nums">
              ₹30
            </div>
            <span className="text-label-sm font-label-sm text-on-surface-variant">
              Statutory Fee Enforcement
            </span>
          </div>
          <div className="p-4 rounded-xl bg-surface-container-low text-center">
            <div className="text-headline-md font-headline-md text-emerald-active">
              1 Trip
            </div>
            <span className="text-label-sm font-label-sm text-on-surface-variant">
              Resolution vs. 4 Trips
            </span>
          </div>
          <div className="p-4 rounded-xl bg-surface-container-low text-center">
            <div className="text-headline-md font-headline-md text-secondary tabular-nums">
              87%
            </div>
            <span className="text-label-sm font-label-sm text-on-surface-variant">
              Reduction in Agent Extortion
            </span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-surface-container-low space-y-2 mb-6">
          <h4 className="font-label-md text-label-md text-primary font-semibold">
            Deployment Architecture Highlights:
          </h4>
          <p className="text-body-sm font-body-sm text-on-surface-variant">
            • Serverless microservices integration with State NIC e-District APIs.
          </p>
          <p className="text-body-sm font-body-sm text-on-surface-variant">
            • Bhashini-powered speech-to-text in 22 constitutional languages.
          </p>
          <p className="text-body-sm font-body-sm text-on-surface-variant">
            • Biometric Roster reconciliation to eliminate empty counter delays.
          </p>
        </div>

        {downloaded && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-subtle text-emerald-active text-label-sm flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">check_circle</span>
            <span>
              GovEase Executive Brief downloaded! Ready for State IT Department review.
            </span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-surface-container-high hover:bg-surface-container text-primary font-label-md text-label-md transition-colors"
            type="button"
          >
            Close Preview
          </button>
          <button
            onClick={handleDownloadBrief}
            className="px-5 py-2.5 rounded-xl bg-ashoka-navy hover:bg-primary text-on-primary font-label-md text-label-md flex items-center gap-2 shadow-md transition-colors"
            type="button"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Download 12-Page Deck</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* 2. Interactive Guided Tour Modal */
interface InteractiveTourModalProps {
  open: boolean;
  onClose: () => void;
  onJumpToSection: (sectionId: string) => void;
  onNavigate: (path: NavPath) => void;
}

const TOUR_STEPS = [
  {
    step: 1,
    title: 'Select or Speak Your Certificate',
    desc: 'Pick EWS, Caste, Income, Land Mutation, Senior Card, or Domicile — or tap बोलकर खोजें for vernacular Bhashini voice search. All checklists, officers, and maps update immediately.',
    target: 'hero-search-section',
    action: 'Jump to Search Bar',
  },
  {
    step: 2,
    title: 'Verify Your 3-Step Clear Path',
    desc: 'Check off physical copies at home to fill your live Dossier Readiness ring (toward 100%), confirm real-time Aadhaar BAS officer presence, and preview your room walkpath & #B-84 e-Token.',
    target: 'clear-path-section',
    action: 'Jump to 3-Step Protocol',
  },
  {
    step: 3,
    title: 'Pre-Scan on WhatsApp & Share Alert',
    desc: 'Simulate a smartphone photo upload (or upload a real photo!) for instant OCR clarity verification, then share your official ₹30 success story to protect neighbors from touts.',
    target: 'whatsapp-hub-section',
    action: 'Jump to WhatsApp Hub',
  },
  {
    step: 4,
    title: 'Rural SMS & Feature Phone Inclusion',
    desc: 'Explore the top navigation tabs for the 2-floor Tehsil blueprint, full 8-officer roster, offline 51969 SMS Gateway, and interactive *99*14# keypad handset simulator.',
    navPath: 'sms-fallback-and-feature-phone' as NavPath,
    action: 'Open Feature Phone Mode',
  },
];

export const InteractiveTourModal: React.FC<InteractiveTourModalProps> = ({
  open,
  onClose,
  onJumpToSection,
  onNavigate,
}) => {
  const [idx, setIdx] = useState(0);
  if (!open) return null;
  const current = TOUR_STEPS[idx];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-surface-card rounded-2xl max-w-lg w-full p-6 shadow-2xl relative space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close tour"
          className="absolute top-4 right-4 text-on-surface-variant hover:text-primary"
          type="button"
        >
          <span className="material-symbols-outlined">close</span>
        </button>

        <div className="flex items-center gap-2 text-label-sm text-saffron-accent uppercase">
          <span className="material-symbols-outlined text-[18px]">play_circle</span>
          <span>
            Interactive Guided Tour • Step {current.step} of {TOUR_STEPS.length}
          </span>
        </div>

        <div>
          <h3 className="text-headline-sm font-headline-sm text-primary">
            {current.title}
          </h3>
          <p className="text-body-sm text-on-surface-variant mt-2 leading-relaxed">
            {current.desc}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {TOUR_STEPS.map((s, i) => (
            <button
              key={s.step}
              type="button"
              onClick={() => setIdx(i)}
              aria-label={`Step ${s.step}`}
              className={`h-2 rounded-full transition-all ${
                i === idx ? 'w-8 bg-saffron-accent' : 'w-2 bg-surface-container-high'
              }`}
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle">
          <button
            type="button"
            onClick={() => {
              onClose();
              if (current.navPath) onNavigate(current.navPath);
              else if (current.target) onJumpToSection(current.target);
            }}
            className="px-3.5 py-2 rounded-xl bg-saffron-subtle text-secondary text-label-sm font-semibold hover:bg-secondary-fixed transition-colors"
          >
            {current.action} →
          </button>

          <div className="flex items-center gap-2">
            {idx > 0 && (
              <button
                type="button"
                onClick={() => setIdx((p) => p - 1)}
                className="px-3.5 py-2 rounded-xl bg-surface-container-low text-primary text-label-sm font-semibold"
              >
                Prev
              </button>
            )}
            {idx < TOUR_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setIdx((p) => p + 1)}
                className="px-4 py-2 rounded-xl bg-ashoka-navy text-on-primary text-label-sm font-semibold"
              >
                Next Step
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-emerald-active text-on-primary text-label-sm font-semibold"
              >
                Finish Tour
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* 3. Anti-Bribery / SOS 1064 Reporting Modal */
interface SosReportModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitReport: (report: SosReport) => void;
  recentReports: SosReport[];
}

export const SosReportModal: React.FC<SosReportModalProps> = ({
  open,
  onClose,
  onSubmitReport,
  recentReports,
}) => {
  const [tehsil, setTehsil] = useState('Bhopal Sadar Tehsil');
  const [counter, setCounter] = useState('Outside Gate 2 / Private Typist');
  const [amount, setAmount] = useState('450');
  const [description, setDescription] = useState('');
  const [anonymous, setAnonymous] = useState(true);
  const [submittedCase, setSubmittedCase] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const caseId = `ACB-1064-${Math.floor(10000 + Math.random() * 89999)}`;
    onSubmitReport({
      caseId,
      tehsil,
      counter,
      amountDemanded: amount,
      description: description.trim() || 'Excess fee demanded above statutory ₹30.',
      anonymous,
      submittedAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    });
    setSubmittedCase(caseId);
    setDescription('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-surface-card rounded-2xl max-w-lg w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => {
            setSubmittedCase(null);
            onClose();
          }}
          aria-label="Close SOS modal"
          className="absolute top-4 right-4 text-on-surface-variant hover:text-primary"
          type="button"
        >
          <span className="material-symbols-outlined">close</span>
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-xl bg-error text-on-error flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">
              shield_with_heart
            </span>
          </div>
          <div>
            <h3 className="text-title-lg font-title-lg text-primary">
              Report Bribery / Demand SOS
            </h3>
            <span className="text-label-sm text-error">
              Encrypted Whistleblower Desk • ACB Helpline 1064
            </span>
          </div>
        </div>

        {submittedCase ? (
          <div className="space-y-4 py-2">
            <div className="p-4 rounded-xl bg-emerald-subtle text-on-tertiary-fixed-variant space-y-2">
              <div className="flex items-center gap-2 font-bold text-emerald-active">
                <span className="material-symbols-outlined">verified_user</span>
                <span>Priority Vigilance Alert Dispatched</span>
              </div>
              <p className="text-body-sm">
                Your {anonymous ? 'anonymous ' : ''}report has been timestamped on the 256-bit District Collector audit ledger.
              </p>
              <div className="p-2.5 rounded-lg bg-white font-mono text-center text-primary font-bold">
                Case ID: {submittedCase}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubmittedCase(null);
                onClose();
              }}
              className="w-full py-3 rounded-xl bg-ashoka-navy text-on-primary text-label-md font-semibold"
            >
              Return Safely to Portal
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-label-sm text-primary block mb-1">
                  Tehsil / Office
                </label>
                <select
                  value={tehsil}
                  onChange={(e) => setTehsil(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-low text-body-sm text-primary"
                >
                  <option>Bhopal Sadar Tehsil</option>
                  <option>Huzur Sub-Division</option>
                  <option>Berasia Tehsil Office</option>
                  <option>Kolar Circle Lok Seva</option>
                </select>
              </div>
              <div>
                <label className="text-label-sm text-primary block mb-1">
                  Exact Counter / Zone
                </label>
                <select
                  value={counter}
                  onChange={(e) => setCounter(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-low text-body-sm text-primary"
                >
                  <option>Outside Gate 2 / Private Typist</option>
                  <option>Room 04 (Hearing Chamber)</option>
                  <option>Room 07 (Revenue Court)</option>
                  <option>Room 09 (Bhu-Abhilekh)</option>
                  <option>Counter 01 (Stamp Vendor)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-label-sm text-primary block mb-1">
                Illegal Amount Demanded (₹)
              </label>
              <input
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-surface-container-low text-body-sm text-primary tabular-nums"
              />
            </div>

            <div>
              <label className="text-label-sm text-primary block mb-1">
                Incident Summary (Optional)
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe who demanded extra money beyond the ₹30 official fee..."
                className="w-full p-3 rounded-lg bg-surface-container-low text-body-sm text-primary focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2.5 text-body-sm text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
                className="w-4 h-4 accent-emerald-active"
              />
              <span>Keep my identity 100% anonymous under Whistleblower Protection</span>
            </label>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-error hover:bg-status-leave text-on-error text-label-md font-label-md shadow-md transition-colors"
            >
              Submit Encrypted SOS Alert to ACB 1064
            </button>

            {recentReports.length > 0 && (
              <div className="pt-3 border-t border-border-subtle">
                <span className="text-label-sm text-on-surface-variant block mb-1">
                  Your Logged Cases ({recentReports.length}):
                </span>
                <div className="space-y-1">
                  {recentReports.slice(0, 2).map((r) => (
                    <div
                      key={r.caseId}
                      className="text-[12px] font-mono bg-surface-container-low px-2.5 py-1.5 rounded flex justify-between"
                    >
                      <span className="text-primary font-bold">{r.caseId}</span>
                      <span className="text-on-surface-variant">
                        ₹{r.amountDemanded} • {r.submittedAt}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};

/* 4. UIDAI Aadhaar e-Sign Direct Apply Flow Modal */
interface ApplyFlowModalProps {
  open: boolean;
  certId: CertId;
  readinessPercent: number;
  onClose: () => void;
  onApplicationCreated: (app: TrackedApplication) => void;
  onTrackNow: () => void;
}

export const ApplyFlowModal: React.FC<ApplyFlowModalProps> = ({
  open,
  certId,
  readinessPercent,
  onClose,
  onApplicationCreated,
  onTrackNow,
}) => {
  const cert = CERTIFICATES[certId];
  const [applicantName, setApplicantName] = useState('Aarav Sharma');
  const [aadhaarLast4, setAadhaarLast4] = useState('5412');
  const [mobile, setMobile] = useState('9826012345');
  const [step, setStep] = useState<'form' | 'otp' | 'done'>('form');
  const [otp, setOtp] = useState('482910');
  const [createdApp, setCreatedApp] = useState<TrackedApplication | null>(null);

  if (!open) return null;

  const resetAndClose = () => {
    setStep('form');
    setCreatedApp(null);
    onClose();
  };

  const handleConfirmOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.floor(1000 + Math.random() * 8999);
    const tokenNum = Math.floor(11 + Math.random() * 88);
    const newApp: TrackedApplication = {
      id: `${cert.dossierPrefix}-${num}`,
      token: `#E-${tokenNum}`,
      certId: cert.id,
      certName: cert.searchTitle,
      applicantName: applicantName.trim() || 'Citizen Applicant',
      aadhaarLast4: aadhaarLast4.slice(-4).padStart(4, '0'),
      tehsil: 'Bhopal Sadar Tehsil, MP',
      submittedDate: '05 Dec 2026',
      expectedDate: '12 Dec 2026',
      feePaid: cert.statutoryFee,
      receiptNo: `LSG-MP-2026-${Math.floor(450000 + Math.random() * 49999)}`,
      currentStatus: 'Counter Check-In Pending',
      progressPercent: 30,
      stages: [
        {
          label: 'UIDAI Aadhaar e-Sign & Pre-Check',
          actor: 'GovEase Self-Service Portal',
          timestamp: 'Just Now',
          status: 'completed',
        },
        {
          label: `Gate 2 Arrival & ${cert.roomCode} Verification`,
          actor: `${cert.roomLabel}, ${cert.deskLabel}`,
          timestamp: `Token #E-${tokenNum} Reserved`,
          status: 'active',
        },
        {
          label: 'Officer Digital Signature',
          actor: 'NIC e-District Portal',
          timestamp: 'Pending',
          status: 'pending',
        },
        {
          label: 'DigiLocker Auto-Delivery',
          actor: 'NIC State Cloud',
          timestamp: `SLA: ${cert.slaDays}`,
          status: 'pending',
        },
      ],
    };
    setCreatedApp(newApp);
    onApplicationCreated(newApp);
    setStep('done');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary/70 backdrop-blur-sm p-4"
      onClick={resetAndClose}
    >
      <div
        className="bg-surface-card rounded-2xl max-w-lg w-full p-6 shadow-2xl relative space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={resetAndClose}
          aria-label="Close application dialog"
          className="absolute top-4 right-4 text-on-surface-variant hover:text-primary"
          type="button"
        >
          <span className="material-symbols-outlined">close</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-ashoka-navy text-on-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-saffron-accent">
              fingerprint
            </span>
          </div>
          <div>
            <h3 className="text-title-lg font-title-lg text-primary">
              UIDAI Aadhaar e-Sign Gateway
            </h3>
            <span className="text-label-sm text-emerald-active">
              {cert.shortName} • Official Fee ₹{cert.statutoryFee} ONLY
            </span>
          </div>
        </div>

        {step === 'form' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setStep('otp');
            }}
            className="space-y-3.5"
          >
            <div className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between text-label-sm">
              <span>Current Dossier Readiness:</span>
              <strong className="text-emerald-active tabular-nums">
                {readinessPercent}% verified
              </strong>
            </div>

            <div>
              <label className="text-label-sm text-primary block mb-1">
                Full Name (as on Aadhaar)
              </label>
              <input
                required
                type="text"
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-surface-container-low text-body-sm text-primary"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-label-sm text-primary block mb-1">
                  Aadhaar Last 4 Digits
                </label>
                <input
                  required
                  maxLength={4}
                  pattern="[0-9]{4}"
                  type="text"
                  value={aadhaarLast4}
                  onChange={(e) => setAadhaarLast4(e.target.value.replace(/\D/g, ''))}
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-low font-mono text-body-sm text-primary"
                />
              </div>
              <div>
                <label className="text-label-sm text-primary block mb-1">
                  Linked Mobile No.
                </label>
                <input
                  required
                  maxLength={10}
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                  className="w-full h-10 px-3 rounded-lg bg-surface-container-low font-mono text-body-sm text-primary"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-subtle text-emerald-active text-label-sm font-normal">
              Zero convenience surcharge. Statutory fee ₹{cert.statutoryFee} is locked via Lok Seva e-Challan.
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-ashoka-navy hover:bg-primary text-on-primary text-label-md font-label-md"
            >
              Send Demo UIDAI OTP &amp; Lock ₹{cert.statutoryFee} Fee
            </button>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleConfirmOtp} className="space-y-4">
            <p className="text-body-sm text-on-surface-variant">
              Simulated 6-digit UIDAI OTP sent to{' '}
              <strong className="text-primary font-mono">+91 ******{mobile.slice(-4)}</strong>.
            </p>
            <div>
              <label className="text-label-sm text-primary block mb-1">
                Enter 6-Digit OTP (Pre-filled for Demo)
              </label>
              <input
                required
                maxLength={6}
                type="text"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                className="w-full h-12 px-4 rounded-xl bg-surface-container-low font-mono text-center text-title-lg tracking-[0.4em] text-primary"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep('form')}
                className="px-4 py-3 rounded-xl bg-surface-container-low text-primary text-label-md"
              >
                Back
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-xl bg-emerald-active hover:bg-emerald-active/90 text-on-primary text-label-md font-semibold"
              >
                Verify e-Sign &amp; Generate e-Token
              </button>
            </div>
          </form>
        )}

        {step === 'done' && createdApp && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-subtle text-center space-y-1">
              <span className="material-symbols-outlined text-emerald-active text-[40px]">
                verified
              </span>
              <h4 className="text-title-lg text-primary">
                Application &amp; e-Token Issued!
              </h4>
              <p className="font-mono text-label-md text-secondary font-bold">
                {createdApp.id} • Token {createdApp.token}
              </p>
              <p className="text-label-sm text-on-surface-variant font-normal">
                Added to My Application Tracker. Show Token {createdApp.token} at {cert.roomCode}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetAndClose();
                onTrackNow();
              }}
              className="w-full py-3 rounded-xl bg-ashoka-navy hover:bg-primary text-on-primary text-label-md font-semibold transition-colors"
            >
              Track Application Now
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* 5. Bhashini AI Voice Search Modal */
interface VoiceSearchModalProps {
  open: boolean;
  onClose: () => void;
  onMatchedCert: (certId: CertId) => void;
}

const VOICE_SAMPLES: { phrase: string; lang: string; certId: CertId; label: string }[] = [
  { phrase: '"आय प्रमाण पत्र चाहिए"', lang: 'Hindi', certId: 'income', label: 'Income Certificate' },
  { phrase: '"ईडब्ल्यूएस सर्टिफिकेट"', lang: 'Hindi', certId: 'ews', label: 'EWS Certificate' },
  { phrase: '"जाति प्रमाण पत्र बनवाना है"', lang: 'Hindi', certId: 'caste', label: 'Caste Certificate' },
  { phrase: '"दाखिल खारिज जमीन"', lang: 'Hindi', certId: 'mutation', label: 'Land Mutation' },
  { phrase: '"Senior citizen card apply"', lang: 'English', certId: 'senior', label: 'Senior Citizen Card' },
  { phrase: '"मूल निवास प्रमाण पत्र"', lang: 'Hindi', certId: 'domicile', label: 'Domicile Certificate' },
];

export const VoiceSearchModal: React.FC<VoiceSearchModalProps> = ({
  open,
  onClose,
  onMatchedCert,
}) => {
  const [matchedLabel, setMatchedLabel] = useState<string | null>(null);

  if (!open) return null;

  const triggerMatch = (certId: CertId, label: string) => {
    setMatchedLabel(label);
    window.setTimeout(() => {
      onMatchedCert(certId);
      setMatchedLabel(null);
      onClose();
    }, 550);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-surface-card rounded-2xl max-w-md w-full p-6 shadow-2xl relative text-center space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close voice search"
          className="absolute top-4 right-4 text-on-surface-variant hover:text-primary"
        >
          <span className="material-symbols-outlined">close</span>
        </button>

        <div className="mx-auto w-16 h-16 rounded-full bg-saffron-subtle text-saffron-accent flex items-center justify-center relative">
          <span className="animate-ping absolute inset-0 rounded-full bg-saffron-accent/25" />
          <span className="material-symbols-outlined text-[32px] relative">mic</span>
        </div>

        <div>
          <span className="text-label-sm text-secondary uppercase">
            Bhashini AI Speech Engine • 22 Languages
          </span>
          <h3 className="text-title-lg font-title-lg text-primary mt-0.5">
            {matchedLabel ? `Matched: ${matchedLabel}!` : 'बोलकर खोजें • Tap a Phrase to Simulate'}
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-2 text-left">
          {VOICE_SAMPLES.map((sample) => (
            <button
              key={sample.certId}
              type="button"
              onClick={() => triggerMatch(sample.certId, sample.label)}
              className="p-3 rounded-xl bg-surface-container-low hover:bg-saffron-subtle flex items-center justify-between gap-2 transition-colors"
            >
              <div>
                <div className="text-label-md text-primary">{sample.phrase}</div>
                <div className="text-[11px] text-on-surface-variant">
                  {sample.lang} → {sample.label}
                </div>
              </div>
              <span className="material-symbols-outlined text-saffron-accent text-[18px]">
                graphic_eq
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* 6. Safe In-App WhatsApp Share Sheet Modal */
interface WhatsAppShareModalProps {
  shareText: string | null;
  onClose: () => void;
}

export const WhatsAppShareModal: React.FC<WhatsAppShareModalProps> = ({
  shareText,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  if (!shareText) return null;

  const whatsappHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-surface-card rounded-2xl max-w-md w-full p-6 shadow-2xl relative space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close share dialog"
          className="absolute top-4 right-4 text-on-surface-variant hover:text-primary"
        >
          <span className="material-symbols-outlined">close</span>
        </button>

        <div className="flex items-center gap-2.5">
          <span className="w-10 h-10 rounded-full bg-emerald-active text-white flex items-center justify-center">
            <span className="material-symbols-outlined text-[20px]">share</span>
          </span>
          <div>
            <h3 className="text-title-md font-title-md text-primary">
              Ready for WhatsApp Status
            </h3>
            <span className="text-label-sm text-emerald-active">
              Peer-to-Peer Anti-Bribery Message
            </span>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-emerald-subtle/60 border border-emerald-active/20 text-body-sm text-primary leading-relaxed">
          {shareText}
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="w-full py-3 rounded-xl bg-ashoka-navy hover:bg-primary text-on-primary text-label-md font-semibold flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">
              {copied ? 'check' : 'content_copy'}
            </span>
            <span>{copied ? 'Copied! Paste into WhatsApp' : 'Copy Message Text'}</span>
          </button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3 rounded-xl bg-emerald-active hover:bg-emerald-active/90 text-white text-label-md font-semibold flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">open_in_new</span>
            <span>Open WhatsApp App</span>
          </a>
        </div>
      </div>
    </div>
  );
};

/* 7. Citizen DigiLocker Profile Modal */
interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  applicationsCount: number;
  sosCount: number;
  onOpenTracker: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  onClose,
  applicationsCount,
  sosCount,
  onOpenTracker,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-surface-card rounded-2xl max-w-sm w-full p-6 shadow-2xl relative space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile"
          className="absolute top-4 right-4 text-on-surface-variant hover:text-primary"
        >
          <span className="material-symbols-outlined">close</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-ashoka-navy text-on-primary flex items-center justify-center font-title-lg">
            SM
          </div>
          <div>
            <h3 className="text-title-md text-primary">Sunita Meena</h3>
            <span className="text-label-sm text-emerald-active">
              ✓ Aadhaar e-KYC Linked (XXXX-8921)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-center">
          <div className="p-3 rounded-xl bg-surface-container-low">
            <div className="text-headline-sm text-primary tabular-nums">
              {applicationsCount}
            </div>
            <div className="text-label-sm text-on-surface-variant font-normal">
              Tracked Files
            </div>
          </div>
          <div className="p-3 rounded-xl bg-surface-container-low">
            <div className="text-headline-sm text-emerald-active tabular-nums">
              {sosCount}
            </div>
            <div className="text-label-sm text-on-surface-variant font-normal">
              SOS Reports
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-surface-container-low space-y-1 text-label-sm font-normal">
          <div className="flex justify-between">
            <span className="text-on-surface-variant">Home Tehsil:</span>
            <strong className="text-primary">Bhopal Sadar, MP</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-on-surface-variant">DigiLocker Vault:</span>
            <strong className="text-emerald-active">4 Verified Docs</strong>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenTracker();
          }}
          className="w-full py-2.5 rounded-xl bg-ashoka-navy text-on-primary text-label-md font-semibold"
        >
          Open My Application Tracker
        </button>
      </div>
    </div>
  );
};
