import {
  BhubaneswarOffice,
  BhubaneswarOfficeCategory,
  CertId,
  CertificateConfig,
  EligibilityProfile,
  GrievanceDraftInput,
  LifeEventId,
  OfficerProfile,
  TehsilRoom,
  TrackedApplication,
  VaultDocument,
  WelfareScheme,
} from '../types';

export interface ReadinessMetrics {
  readyCount: number;
  totalDocs: number;
  percent: number;
  statusLabel: string;
  tone: 'emerald' | 'queued';
}

export function computeReadiness(
  cert: CertificateConfig,
  checkedDocs: Record<string, boolean>
): ReadinessMetrics {
  const totalDocs = cert.documents.length;
  const readyCount = cert.documents.filter((d) => !!checkedDocs[d.id]).length;
  const percent = totalDocs > 0 ? Math.round((readyCount / totalDocs) * 100) : 0;

  if (percent === 100) {
    return {
      readyCount,
      totalDocs,
      percent,
      statusLabel: '100% Ready! Guaranteed 1-Trip Clearance',
      tone: 'emerald',
    };
  }
  if (percent >= 60) {
    return {
      readyCount,
      totalDocs,
      percent,
      statusLabel: `${readyCount} of ${totalDocs} Documents Ready`,
      tone: 'emerald',
    };
  }
  return {
    readyCount,
    totalDocs,
    percent,
    statusLabel: `${readyCount} of ${totalDocs} Documents Ready`,
    tone: 'queued',
  };
}

export interface FairBudgetBreakdown {
  statutoryFee: number;
  stampTotal: number;
  xeroxTotal: number;
  totalFairCost: number;
  typicalToutFee: number;
  moneySaved: number;
}

export function computeFairBudget(
  cert: CertificateConfig,
  xeroxRatePerPage: number
): FairBudgetBreakdown {
  const safeRate = Math.max(0, Math.min(20, xeroxRatePerPage));
  const stampTotal = cert.documents.reduce((sum, d) => sum + d.stampCost, 0);
  const xeroxTotal = cert.photocopyCount * safeRate;
  const totalFairCost = cert.statutoryFee + stampTotal + xeroxTotal;
  const moneySaved = Math.max(0, cert.typicalToutFee - totalFairCost);

  return {
    statutoryFee: cert.statutoryFee,
    stampTotal,
    xeroxTotal,
    totalFairCost,
    typicalToutFee: cert.typicalToutFee,
    moneySaved,
  };
}

export function filterCertificates(
  certs: CertificateConfig[],
  lifeEvent: LifeEventId,
  query: string
): CertificateConfig[] {
  const q = query.trim().toLowerCase();
  return certs.filter((c) => {
    const matchesEvent = lifeEvent === 'all' || c.category === lifeEvent;
    if (!matchesEvent) return false;
    if (!q) return true;
    const haystack = [
      c.shortName,
      c.pillLabel,
      c.searchTitle,
      c.roomLabel,
      c.statutoryAct,
      c.eligibilitySummary,
      ...c.documents.map((d) => d.title),
    ]
      .join(' ')
      .toLowerCase();
    return q.split(/\s+/).every((token) => haystack.includes(token));
  });
}

export interface UniversalSearchHit {
  id: string;
  kind: 'certificate' | 'officer' | 'room' | 'application' | 'vault' | 'office';
  title: string;
  subtitle: string;
  badge: string;
  score: number;
  certId?: CertId;
  appId?: string;
  officeId?: string;
}

export function runUniversalSearch(params: {
  query: string;
  certs: CertificateConfig[];
  officers: OfficerProfile[];
  rooms: TehsilRoom[];
  applications: TrackedApplication[];
  vaultDocs: VaultDocument[];
  offices?: BhubaneswarOffice[];
}): UniversalSearchHit[] {
  const q = params.query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);

  const scoreText = (primary: string, secondary: string): number => {
    const p = primary.toLowerCase();
    const s = secondary.toLowerCase();
    const combined = `${p} ${s}`;
    if (!tokens.every((tok) => combined.includes(tok))) return 0;
    let score = 10;
    if (p === q) score += 100;
    else if (p.startsWith(q)) score += 60;
    else if (p.includes(q)) score += 35;
    return score;
  };

  const hits: UniversalSearchHit[] = [];

  for (const c of params.certs) {
    const sc = scoreText(
      `${c.shortName} ${c.searchTitle}`,
      `${c.pillLabel} ${c.roomLabel} ${c.statutoryAct} ${c.documents.map((d) => d.title).join(' ')}`
    );
    if (sc > 0) {
      hits.push({
        id: `cert-${c.id}`,
        kind: 'certificate',
        title: c.shortName,
        subtitle: `${c.roomLabel} · Official Fee ₹${c.statutoryFee} · SLA ${c.slaDays}`,
        badge: 'Certificate',
        score: sc + 15,
        certId: c.id,
      });
    }
  }

  for (const o of params.officers) {
    const sc = scoreText(
      `${o.name} ${o.designation}`,
      `${o.room} ${o.desk} ${o.department} ${o.status}`
    );
    if (sc > 0) {
      hits.push({
        id: `off-${o.id}`,
        kind: 'officer',
        title: o.name,
        subtitle: `${o.designation} · ${o.room} (${o.status})`,
        badge: o.status,
        score: sc + 10,
      });
    }
  }

  for (const r of params.rooms) {
    const sc = scoreText(
      `${r.code} ${r.label}`,
      `${r.subtitle} ${r.officerName ?? ''} ${r.floor}`
    );
    if (sc > 0) {
      hits.push({
        id: `room-${r.id}`,
        kind: 'room',
        title: `${r.code} — ${r.label}`,
        subtitle: `${r.floor === 'ground' ? 'Ground Floor' : 'First Floor'} · ${r.subtitle}`,
        badge: 'Tehsil Room',
        score: sc + 6,
      });
    }
  }

  for (const a of params.applications) {
    const sc = scoreText(
      `${a.id} ${a.token} ${a.certName}`,
      `${a.applicantName} ${a.currentStatus} ${a.tehsil}`
    );
    if (sc > 0) {
      hits.push({
        id: `app-${a.id}`,
        kind: 'application',
        title: `${a.id} (${a.token})`,
        subtitle: `${a.certName} · ${a.currentStatus}`,
        badge: `${a.progressPercent}%`,
        score: sc + 12,
        appId: a.id,
      });
    }
  }

  for (const v of params.vaultDocs) {
    const sc = scoreText(
      `${v.title} ${v.fileName}`,
      `${v.category} ${v.notes} ${v.verifiedSource}`
    );
    if (sc > 0) {
      hits.push({
        id: `vault-${v.id}`,
        kind: 'vault',
        title: v.title,
        subtitle: `${v.category} · ${v.verifiedSource} · ${v.fileName}`,
        badge: 'Vault',
        score: sc + 8,
      });
    }
  }

  for (const office of params.offices ?? []) {
    const sc = scoreText(
      `${office.name} ${office.shortName}`,
      `${office.department} ${office.zone} ${office.portalName} ${office.secondaryPortalName ?? ''} ${office.keyServices.join(' ')} bhubaneswar odisha`
    );
    if (sc > 0) {
      hits.push({
        id: `office-${office.id}`,
        kind: 'office',
        title: office.name,
        subtitle: `${office.zone} · ${office.portalName} · Helpline ${office.helpline}`,
        badge: 'BBSR Office',
        score: sc + 13,
        officeId: office.id,
      });
    }
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, 14);
}

export function filterBhubaneswarOffices(
  offices: BhubaneswarOffice[],
  category: BhubaneswarOfficeCategory,
  query: string
): BhubaneswarOffice[] {
  const q = query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  return offices.filter((office) => {
    if (category !== 'all' && office.category !== category) return false;
    if (tokens.length === 0) return true;
    const haystack = [
      office.name,
      office.shortName,
      office.department,
      office.zone,
      office.portalName,
      office.secondaryPortalName ?? '',
      office.helpline,
      office.statutoryCharter,
      ...office.keyServices,
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });
}

export function getOfficesForCertificate(
  offices: BhubaneswarOffice[],
  certId: CertId
): BhubaneswarOffice[] {
  return offices.filter((office) => office.linkedCertIds.includes(certId));
}

export function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistanceMeters(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

export interface EligibilityEvaluation {
  matchedSchemes: WelfareScheme[];
  recommendedCertIds: CertId[];
  estimatedAnnualBenefitInr: number;
}

export function evaluateEligibility(
  profile: EligibilityProfile,
  schemes: WelfareScheme[]
): EligibilityEvaluation {
  const matchedSchemes = schemes.filter((s) => {
    if (profile.annualIncomeLakhs > s.maxIncomeLakhs) return false;
    if (!s.allowedCategories.includes(profile.category)) return false;
    if (s.minAge !== undefined && profile.age < s.minAge) return false;
    if (s.maxAge !== undefined && profile.age > s.maxAge) return false;
    if (s.requiresAgriLand && !profile.ownsAgriLand) return false;
    if (s.requiresDisability && !profile.hasDisability) return false;
    if (s.requiresStudent && !profile.isStudent) return false;
    return true;
  });

  const certSet = new Set<CertId>();
  let totalValue = 0;
  for (const s of matchedSchemes) {
    totalValue += s.estimatedAnnualValueInr;
    s.requiredCertIds.forEach((cid) => certSet.add(cid));
  }

  return {
    matchedSchemes,
    recommendedCertIds: Array.from(certSet),
    estimatedAnnualBenefitInr: totalValue,
  };
}

export function buildGrievanceLetter(input: GrievanceDraftInput): {
  authorityTitle: string;
  statutoryClause: string;
  subject: string;
  body: string;
} {
  const authorityByLevel: Record<1 | 2 | 3, { title: string; clause: string }> = {
    1: {
      title: `Sub-Divisional Magistrate (SDM) / First Designated Officer, ${input.tehsilName || 'District Tehsil'}`,
      clause: 'Section 5 — State Public Service Guarantee Act (Lok Seva Guarantee)',
    },
    2: {
      title: `District Collector & First Appellate Authority, ${input.tehsilName || 'District Headquarters'}`,
      clause: 'Section 6 — Statutory First Appeal (Penalty ₹250/day up to ₹5,000 for officer delay)',
    },
    3: {
      title: 'State Public Service Guarantee Commission & CPGRAMS Nodal Officer',
      clause: 'Section 7 — Second Appeal & Anti-Corruption Vigilance Escalation (Helpline 1064)',
    },
  };

  const target = authorityByLevel[input.escalationLevel];
  const applicant = input.applicantName.trim() || 'Applicant Citizen';
  const appId = input.applicationId.trim() || 'PENDING-TOKEN';
  const subject = `Formal Escalation (${input.issueType}) — ${input.certName} Application ${appId}`;

  const body = [
    `To,`,
    target.title,
    ``,
    `Subject: ${subject}`,
    `Statutory Reference: ${target.clause}`,
    ``,
    `Respected Sir/Madam,`,
    `I, ${applicant}, submitted my application (${appId}) for ${input.certName} at ${input.tehsilName || 'Bhopal Sadar Tehsil'} with complete self-attested documentation and the prescribed statutory fee.`,
    ``,
    `Grievance Details (${input.issueType}):`,
    input.details.trim() ||
      'Application processing has exceeded the notified Lok Seva Guarantee citizen charter timeline without written justification.',
    ``,
    `Relief Requested:`,
    `1. Immediate time-bound disposal and digital issuance of ${input.certName} into DigiLocker.`,
    `2. Accountability review under ${target.clause} against unauthorized delay or tout interference.`,
    ``,
    `Signed,`,
    applicant,
    `Generated via GovEase Citizen Service Portal (Helpline 1915 / Vigilance 1064)`,
  ].join('\n');

  return {
    authorityTitle: target.title,
    statutoryClause: target.clause,
    subject,
    body,
  };
}

