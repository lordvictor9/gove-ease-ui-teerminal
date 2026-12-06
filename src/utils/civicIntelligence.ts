import {
  CertificateConfig,
  CertId,
  NavPath,
  OfficerProfile,
  TrackedApplication,
  WelfareScheme,
} from '../types';

export interface SmartIntentMatch {
  kind: 'certificate' | 'scheme' | 'tool' | 'sos';
  title: string;
  subtitle: string;
  reason: string;
  certId?: CertId;
  targetPath?: NavPath;
  openSos?: boolean;
  icon: string;
  badge: string;
}

export interface NextBestActionAdvice {
  urgency: 'ready' | 'action' | 'warning' | 'info';
  headline: string;
  detail: string;
  ctaLabel: string;
  ctaType: 'scroll-checklist' | 'open-apply' | 'navigate';
  targetPath?: NavPath;
  targetSectionId?: string;
}

export interface ApprovalPrediction {
  score: number;
  label: 'Counter-Ready' | 'Almost Ready' | 'High Rejection Risk';
  tone: 'emerald' | 'saffron' | 'error';
  missingMandatory: string[];
  officerAdvisory: string;
}

export interface CompanionRecommendation {
  companionCerts: CertificateConfig[];
  unlockedSchemes: WelfareScheme[];
  estimatedBenefitInr: number;
}

interface IntentRule {
  keywords: string[];
  certIds?: CertId[];
  targetPath?: NavPath;
  openSos?: boolean;
  title?: string;
  subtitle?: string;
  reason: string;
  icon: string;
  badge: string;
}

const NATURAL_INTENT_RULES: IntentRule[] = [
  {
    keywords: [
      'bribe',
      'rishwat',
      'tout',
      'agent',
      'dalal',
      'corrupt',
      'extra money',
      'demanding',
      'commission',
      '1064',
    ],
    openSos: true,
    title: 'Report Bribery / Illegal Fee Demand (SOS)',
    subtitle: 'Official Lok Seva fee is ₹20–₹50 ONLY · Anti-Corruption Helpline 1064',
    reason: 'Detected fee coercion or middleman concern',
    icon: 'shield_with_heart',
    badge: 'SOS Shield',
  },
  {
    keywords: [
      'scholarship',
      'college',
      'admission',
      'fee waiver',
      'tuition',
      'engineering',
      'neet',
      'jee',
      'upsc',
      'student',
      'general quota',
    ],
    certIds: ['ews', 'income', 'obc-ncl'],
    targetPath: 'welfare-eligibility',
    reason: 'Best matches for college admissions, scholarships & fee waivers',
    icon: 'school',
    badge: 'Education Match',
  },
  {
    keywords: [
      'jati',
      'jaati',
      'sc ',
      'st ',
      'obc',
      'caste',
      'non creamy',
      'ncl',
      'reservation',
    ],
    certIds: ['caste', 'obc-ncl'],
    reason: 'Matched caste & category reservation certificates',
    icon: 'badge',
    badge: 'Category Match',
  },
  {
    keywords: [
      'aay',
      'income',
      'salary',
      'lakh',
      'bpl',
      'garib',
      'poor',
      'ayushman',
      'hospital',
      'treatment',
    ],
    certIds: ['income', 'ews', 'ration'],
    targetPath: 'welfare-eligibility',
    reason: 'Income proof unlocks scholarships, BPL & ₹5L Ayushman cover',
    icon: 'account_balance_wallet',
    badge: 'Income & Welfare',
  },
  {
    keywords: [
      'land',
      'zameen',
      'jamin',
      'khasra',
      'khatauni',
      'namantaran',
      'mutation',
      'registry',
      'plot',
      'farm',
      'kisan',
      'property',
      'patwari',
    ],
    certIds: ['mutation'],
    reason: 'Land ownership transfer & Bhu-Abhilekh Khatauni update',
    icon: 'landscape',
    badge: 'Land Records',
  },
  {
    keywords: [
      'niwas',
      'mool niwas',
      'domicile',
      'resident',
      'residence',
      'address proof',
      'state quota',
    ],
    certIds: ['domicile'],
    reason: 'State residency & Mool Niwas verification',
    icon: 'home_pin',
    badge: 'Residency',
  },
  {
    keywords: [
      'born',
      'baby',
      'newborn',
      'birth',
      'death',
      'passed away',
      'mrityu',
      'janm',
      'deceased',
    ],
    certIds: ['birth-death'],
    reason: 'Civil Registration System (CRS) birth or death certificate',
    icon: 'child_care',
    badge: 'Civil Registry',
  },
  {
    keywords: [
      'marry',
      'married',
      'marriage',
      'shadi',
      'shaadi',
      'wedding',
      'spouse',
      'husband',
      'wife',
      'visa',
    ],
    certIds: ['marriage', 'ration'],
    reason: 'Marriage registration & family ration card spouse update',
    icon: 'favorite',
    badge: 'Family Event',
  },
  {
    keywords: [
      'old',
      'senior',
      '60',
      'elderly',
      'grandfather',
      'grandmother',
      'pension',
      'buurg',
      'railway concession',
    ],
    certIds: ['senior'],
    targetPath: 'welfare-eligibility',
    reason: 'Senior citizen ID card & monthly pension eligibility',
    icon: 'elderly',
    badge: 'Senior Care',
  },
  {
    keywords: [
      'divyang',
      'viklang',
      'disability',
      'handicap',
      'udid',
      'wheelchair',
      'medical board',
    ],
    certIds: ['udid'],
    reason: 'Free national UDID smart card & benchmark disability benefits',
    icon: 'accessible',
    badge: 'Zero Fee · UDID',
  },
  {
    keywords: [
      'police',
      'character',
      'charitra',
      'job verification',
      'contractor',
      'passport verification',
      'background',
    ],
    certIds: ['character'],
    reason: 'Police & administrative character verification certificate',
    icon: 'verified_user',
    badge: 'Verification',
  },
  {
    keywords: ['ration', 'rashan', 'nfsa', 'food', 'grain', 'pds', 'samagra'],
    certIds: ['ration'],
    reason: 'NFSA Priority / Antyodaya Ration Card enrollment & member add',
    icon: 'shopping_basket',
    badge: 'Food Security',
  },
  {
    keywords: [
      'nearest',
      'nearby',
      'map',
      'location',
      'direction',
      'where is',
      'tehsil near',
      'csc',
      'lok seva',
    ],
    targetPath: 'live-maps-scanner',
    title: 'Scan Nearest Tehsil, SDM & Jan Seva Kendra on Live Map',
    subtitle: 'Point-and-click Google Maps civic radar with live directions',
    reason: 'Location & nearby office search detected',
    icon: 'radar',
    badge: 'Live Maps',
  },
  {
    keywords: [
      'affidavit',
      'self declaration',
      'notary',
      'scan',
      'ocr',
      'photo check',
      'ai help',
      'ask ai',
      'draft',
      'rti',
    ],
    targetPath: 'ai-civic-copilot',
    title: 'Open AI Civic Desk (Vision OCR, Case Planner & Drafter)',
    subtitle: 'Check document photos, plan multi-certificate cases, or draft ₹0 affidavits',
    reason: 'AI document verification or drafting intent detected',
    icon: 'neurology',
    badge: 'AI Civic Desk',
  },
  {
    keywords: ['scheme', 'yojana', 'benefit', 'pm kisan', 'subsidy', 'ladli', 'eligible'],
    targetPath: 'welfare-eligibility',
    title: 'Welfare Scheme Eligibility Finder (8+ Central & State Schemes)',
    subtitle: 'Match household income & category to exact ₹ benefits & QR Gate Pass',
    reason: 'Welfare scheme & benefit discovery intent detected',
    icon: 'volunteer_activism',
    badge: 'Welfare Hub',
  },
  {
    keywords: ['track', 'status', 'pending', 'delay', 'late', 'token', 'application'],
    targetPath: 'my-application-tracker',
    title: 'Track Active Applications & Digital Signature Timeline',
    subtitle: 'Inspect live SLA countdown, Patwari/SDM desk approvals & download PDFs',
    reason: 'Application tracking or delay check detected',
    icon: 'track_changes',
    badge: 'Live Tracker',
  },
];

/**
 * Interprets plain everyday English or Hinglish citizen queries (e.g. "college scholarship",
 * "zameen namantaran", "agent demanding bribe") into immediate smart recommendations.
 */
export function detectCitizenIntent(
  rawQuery: string,
  certs: ReadonlyArray<CertificateConfig>,
  schemes: ReadonlyArray<WelfareScheme>
): SmartIntentMatch[] {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < 2) return [];

  const matches: SmartIntentMatch[] = [];
  const seenKeys = new Set<string>();
  const certMap = new Map(certs.map((c) => [c.id, c]));

  const pushUnique = (key: string, match: SmartIntentMatch) => {
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    matches.push(match);
  };

  // 1. Natural language intent rules
  for (const rule of NATURAL_INTENT_RULES) {
    const hit = rule.keywords.some((kw) => q.includes(kw));
    if (!hit) continue;

    if (rule.openSos && rule.title && rule.subtitle) {
      pushUnique('sos', {
        kind: 'sos',
        title: rule.title,
        subtitle: rule.subtitle,
        reason: rule.reason,
        openSos: true,
        icon: rule.icon,
        badge: rule.badge,
      });
    }

    if (rule.certIds) {
      for (const cid of rule.certIds) {
        const c = certMap.get(cid);
        if (!c) continue;
        pushUnique(`cert-${c.id}`, {
          kind: 'certificate',
          title: c.shortName,
          subtitle: `${c.roomLabel} · Fee ₹${c.statutoryFee} · SLA ${c.slaDays}`,
          reason: rule.reason,
          certId: c.id,
          icon: c.icon,
          badge: rule.badge,
        });
      }
    }

    if (rule.targetPath && rule.title && rule.subtitle) {
      pushUnique(`tool-${rule.targetPath}`, {
        kind: 'tool',
        title: rule.title,
        subtitle: rule.subtitle,
        reason: rule.reason,
        targetPath: rule.targetPath,
        icon: rule.icon,
        badge: rule.badge,
      });
    }
  }

  // 2. Direct certificate title / act / eligibility match
  for (const c of certs) {
    const haystack =
      `${c.shortName} ${c.searchTitle} ${c.pillLabel} ${c.statutoryAct} ${c.eligibilitySummary}`.toLowerCase();
    if (haystack.includes(q)) {
      pushUnique(`cert-${c.id}`, {
        kind: 'certificate',
        title: c.shortName,
        subtitle: `${c.roomLabel} · Fee ₹${c.statutoryFee} · SLA ${c.slaDays}`,
        reason: `Direct certificate match (${c.firstVisitApproval} 1st-visit pass)`,
        certId: c.id,
        icon: c.icon,
        badge: `Fee ₹${c.statutoryFee}`,
      });
    }
  }

  // 3. Direct welfare scheme match
  for (const s of schemes) {
    const haystack = `${s.name} ${s.ministry} ${s.benefitHeadline} ${s.summary}`.toLowerCase();
    if (haystack.includes(q)) {
      pushUnique(`scheme-${s.id}`, {
        kind: 'scheme',
        title: s.name,
        subtitle: `${s.benefitHeadline} · ${s.ministry}`,
        reason: 'Matched government welfare benefit scheme',
        targetPath: 'welfare-eligibility',
        icon: 'volunteer_activism',
        badge: 'Welfare Scheme',
      });
    }
  }

  return matches.slice(0, 6);
}

/**
 * Predicts real-time 1st-visit counter approval odds based on checked mandatory documents,
 * officer biometric availability, and citizen vault readiness.
 */
export function predictApprovalReadiness(params: {
  cert: CertificateConfig;
  checkedDocs: Record<string, boolean>;
  officer: OfficerProfile;
}): ApprovalPrediction {
  const { cert, checkedDocs, officer } = params;
  const total = cert.documents.length || 1;
  const checked = cert.documents.filter((d) => checkedDocs[d.id]).length;
  const missingMandatory = cert.documents
    .filter((d) => !checkedDocs[d.id] && d.tagTone !== 'neutral')
    .map((d) => d.title);

  const docRatio = checked / total;
  let score = Math.round(28 + docRatio * 68);

  let officerAdvisory = `${officer.name} is PRESENT at ${cert.roomCode}.`;
  if (officer.status === 'ON LEAVE') {
    score = Math.max(25, score - 12);
    officerAdvisory = `${officer.name} is on leave — route directly to substitute ${officer.substitute}.`;
  } else if (officer.status === 'IN HEARING') {
    score = Math.max(30, score - 5);
    officerAdvisory = `${officer.name} is in court hearing — best counter window opens right after recess.`;
  } else {
    score = Math.min(99, score + 3);
  }

  if (checked === total && officer.status === 'PRESENT') {
    score = 99;
  }

  const label =
    score >= 85
      ? 'Counter-Ready'
      : score >= 58
        ? 'Almost Ready'
        : 'High Rejection Risk';
  const tone = score >= 85 ? 'emerald' : score >= 58 ? 'saffron' : 'error';

  return {
    score,
    label,
    tone,
    missingMandatory,
    officerAdvisory,
  };
}

/**
 * Computes a proactive, context-aware "Next Best Action" recommendation based on
 * the citizen's live progress across checklists, officers, arrivals, and applications.
 */
export function computeNextBestAction(params: {
  cert: CertificateConfig;
  checkedDocs: Record<string, boolean>;
  officer: OfficerProfile;
  isArrived: boolean;
  applications: ReadonlyArray<TrackedApplication>;
}): NextBestActionAdvice {
  const { cert, checkedDocs, officer, isArrived, applications } = params;
  const missingDocs = cert.documents.filter((d) => !checkedDocs[d.id]);

  // Priority 1: Citizen is already checked in at the Tehsil gate
  if (isArrived) {
    return {
      urgency: 'ready',
      headline: `Priority Check-In Active for ${cert.shortName} (${cert.defaultToken})`,
      detail: `Walk straight to ${cert.roomLabel} (${cert.deskLabel}). Pay strictly ₹${cert.statutoryFee} official fee and collect your stamped receipt.`,
      ctaLabel: 'Open Indoor Floor Map',
      ctaType: 'navigate',
      targetPath: 'tehsil-desk-navigation',
    };
  }

  // Priority 2: Signing officer is on leave -> warn proactively before travel
  if (officer.status === 'ON LEAVE') {
    return {
      urgency: 'warning',
      headline: `${officer.name} is currently On Leave — Substitute Officer Active`,
      detail: `Do not cancel your trip unnecessarily: ${officer.substitute} has signing authority today for ${cert.shortName}. Verify live queue first.`,
      ctaLabel: 'Inspect Live Officer Roster',
      ctaType: 'navigate',
      targetPath: 'live-officer-tracker',
    };
  }

  // Priority 3: Missing documents -> guide citizen to finish dossier at home
  if (missingDocs.length > 0) {
    const sampleMissing = missingDocs
      .slice(0, 2)
      .map((d) => d.title)
      .join(' & ');
    return {
      urgency: 'action',
      headline: `${missingDocs.length} document${missingDocs.length > 1 ? 's' : ''} still needed for ${cert.shortName}`,
      detail: `Complete ${sampleMissing} at home via DigiLocker or AI Photo Check to raise your 1st-visit approval odds to 99%.`,
      ctaLabel: 'Complete Checklist Below',
      ctaType: 'scroll-checklist',
      targetSectionId: 'clear-path-section',
    };
  }

  // Priority 4: 100% docs ready -> book free ₹30 e-Token now
  if (missingDocs.length === 0) {
    return {
      urgency: 'ready',
      headline: `100% Dossier Ready for ${cert.shortName} — Ready for One-Trip Clearance`,
      detail: `${officer.name} is ${officer.status} at ${cert.roomCode}. Book your priority e-Token now (Official Fee ₹${cert.statutoryFee}, avg wait ${cert.avgCounterTime}).`,
      ctaLabel: `Book ₹${cert.statutoryFee} e-Token`,
      ctaType: 'open-apply',
    };
  }

  // Fallback: Check active applications
  const readyApp = applications.find((a) => a.currentStatus === 'Approved & Issued');
  if (readyApp) {
    return {
      urgency: 'info',
      headline: `${readyApp.certName} (${readyApp.id}) is Ready to Download`,
      detail: 'Your digitally signed PDF certificate is ready in Application Tracker.',
      ctaLabel: 'Open Application Tracker',
      ctaType: 'navigate',
      targetPath: 'my-application-tracker',
    };
  }

  return {
    urgency: 'info',
    headline: `Prepare your ${cert.shortName} dossier in 3 calm steps`,
    detail: `Official fee is ₹${cert.statutoryFee} with a statutory SLA of ${cert.slaDays}.`,
    ctaLabel: 'Start 3-Step Guide',
    ctaType: 'scroll-checklist',
    targetSectionId: 'clear-path-section',
  };
}

/**
 * Recommends companion certificates (same life-event / shared prerequisites) and
 * government welfare schemes unlocked by the currently selected certificate.
 */
export function getCompanionRecommendations(params: {
  selectedCert: CertificateConfig;
  allCerts: ReadonlyArray<CertificateConfig>;
  allSchemes: ReadonlyArray<WelfareScheme>;
}): CompanionRecommendation {
  const { selectedCert, allCerts, allSchemes } = params;

  const unlockedSchemes = allSchemes
    .filter((s) => s.requiredCertIds.includes(selectedCert.id))
    .slice(0, 3);

  // Pull companion cert IDs from shared scheme prerequisites + same category
  const companionIds = new Set<CertId>();
  unlockedSchemes.forEach((s) => {
    s.requiredCertIds.forEach((cid) => {
      if (cid !== selectedCert.id) companionIds.add(cid);
    });
  });

  allCerts.forEach((c) => {
    if (c.id !== selectedCert.id && c.category === selectedCert.category) {
      companionIds.add(c.id);
    }
  });

  const certMap = new Map(allCerts.map((c) => [c.id, c]));
  const companionCerts = Array.from(companionIds)
    .map((id) => certMap.get(id))
    .filter((c): c is CertificateConfig => Boolean(c))
    .slice(0, 3);

  const estimatedBenefitInr = unlockedSchemes.reduce(
    (sum, s) => sum + s.estimatedAnnualValueInr,
    0
  );

  return {
    companionCerts,
    unlockedSchemes,
    estimatedBenefitInr,
  };
}
