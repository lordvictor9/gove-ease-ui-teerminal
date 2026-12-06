import type { CertId, LanguageCode, NavPath } from '../types';

export interface LearnedSearchEntry {
  query: string;
  ts: number;
}

export interface LearnedLocationMemory {
  pinCode: string;
  postOffice: string;
  district: string;
  state: string;
  updatedAt: number;
}

export interface LearnedBankMemory {
  ifsc: string;
  bank: string;
  branch: string;
  city: string;
  upiReady: boolean;
  updatedAt: number;
}

export interface CitizenLearningProfile {
  version: 1;
  createdAt: number;
  updatedAt: number;
  totalInteractions: number;
  certAffinities: Partial<Record<CertId, number>>;
  officeAffinities: Record<string, number>;
  sectionVisits: Partial<Record<NavPath, number>>;
  docToggleCount: number;
  recentSearches: LearnedSearchEntry[];
  recentWikiTopics: string[];
  preferredLanguage: LanguageCode;
  learnedLocation?: LearnedLocationMemory;
  learnedBank?: LearnedBankMemory;
  apiEfficiency: {
    clientCacheHits: number;
    serverCacheHits: number;
    liveFetches: number;
    totalLatencyMs: number;
    requestCount: number;
  };
}

export type LearningEvent =
  | { type: 'select-cert'; certId: CertId }
  | { type: 'toggle-doc'; certId: CertId; checked: boolean }
  | { type: 'select-office'; officeId: string }
  | { type: 'navigate'; path: NavPath }
  | { type: 'search'; query: string }
  | { type: 'language'; language: LanguageCode }
  | { type: 'learn-location'; location: Omit<LearnedLocationMemory, 'updatedAt'> }
  | { type: 'learn-bank'; bank: Omit<LearnedBankMemory, 'updatedAt'> }
  | { type: 'learn-wiki'; topic: string }
  | {
      type: 'api-call';
      source: 'client-cache' | 'server-cache' | 'live';
      latencyMs: number;
    };

export type CitizenPersonaId =
  | 'student-scholarship'
  | 'land-property'
  | 'family-welfare'
  | 'bhubaneswar-urban'
  | 'general-citizen';

export interface InferredCitizenIntelligence {
  personaId: CitizenPersonaId;
  personaLabel: string;
  personaExplanation: string;
  topCertIds: CertId[];
  personalizedQuickStartIds: CertId[];
  topOfficeId: string | null;
  learningStage: 'New Visitor' | 'Adapting' | 'Personalized';
  signalsObserved: number;
  cacheHitRatePercent: number;
  avgApiLatencyMs: number;
  adaptiveSuggestions: Array<{
    title: string;
    detail: string;
    actionLabel: string;
    certId?: CertId;
    targetPath?: NavPath;
  }>;
  aiMemoryBrief: string;
}

export const LEARNING_STORAGE_KEY = 'govease_learning_memory_v1';

const DEFAULT_POPULAR_CERTS: CertId[] = [
  'ews',
  'caste',
  'income',
  'mutation',
  'domicile',
];

export function createInitialLearningProfile(now = Date.now()): CitizenLearningProfile {
  return {
    version: 1,
    createdAt: now,
    updatedAt: now,
    totalInteractions: 0,
    certAffinities: {},
    officeAffinities: {},
    sectionVisits: {},
    docToggleCount: 0,
    recentSearches: [],
    recentWikiTopics: [],
    preferredLanguage: 'en',
    apiEfficiency: {
      clientCacheHits: 0,
      serverCacheHits: 0,
      liveFetches: 0,
      totalLatencyMs: 0,
      requestCount: 0,
    },
  };
}

/**
 * Pure reducer that ingests real user interactions and verified API lookups
 * to continuously refine the citizen's adaptive profile.
 */
export function recordLearningEvent(
  profile: CitizenLearningProfile,
  event: LearningEvent,
  now = Date.now()
): CitizenLearningProfile {
  const next: CitizenLearningProfile = {
    ...profile,
    updatedAt: now,
    certAffinities: { ...profile.certAffinities },
    officeAffinities: { ...profile.officeAffinities },
    sectionVisits: { ...profile.sectionVisits },
    recentSearches: [...profile.recentSearches],
    recentWikiTopics: [...profile.recentWikiTopics],
    apiEfficiency: { ...profile.apiEfficiency },
  };

  switch (event.type) {
    case 'select-cert': {
      next.totalInteractions += 1;
      next.certAffinities[event.certId] = (next.certAffinities[event.certId] ?? 0) + 3;
      break;
    }
    case 'toggle-doc': {
      next.totalInteractions += 1;
      next.docToggleCount += 1;
      next.certAffinities[event.certId] =
        (next.certAffinities[event.certId] ?? 0) + (event.checked ? 2 : 1);
      break;
    }
    case 'select-office': {
      next.totalInteractions += 1;
      next.officeAffinities[event.officeId] =
        (next.officeAffinities[event.officeId] ?? 0) + 3;
      break;
    }
    case 'navigate': {
      next.totalInteractions += 1;
      next.sectionVisits[event.path] = (next.sectionVisits[event.path] ?? 0) + 1;
      break;
    }
    case 'search': {
      const clean = event.query.trim().slice(0, 80);
      if (clean.length >= 2) {
        next.totalInteractions += 1;
        const filtered = next.recentSearches.filter(
          (s) => s.query.toLowerCase() !== clean.toLowerCase()
        );
        next.recentSearches = [{ query: clean, ts: now }, ...filtered].slice(0, 10);
      }
      break;
    }
    case 'language': {
      next.preferredLanguage = event.language;
      next.totalInteractions += 1;
      break;
    }
    case 'learn-location': {
      next.totalInteractions += 1;
      next.learnedLocation = { ...event.location, updatedAt: now };
      break;
    }
    case 'learn-bank': {
      next.totalInteractions += 1;
      next.learnedBank = { ...event.bank, updatedAt: now };
      break;
    }
    case 'learn-wiki': {
      const topic = event.topic.trim().slice(0, 80);
      if (topic) {
        next.totalInteractions += 1;
        next.recentWikiTopics = [
          topic,
          ...next.recentWikiTopics.filter(
            (t) => t.toLowerCase() !== topic.toLowerCase()
          ),
        ].slice(0, 8);
      }
      break;
    }
    case 'api-call': {
      next.apiEfficiency.requestCount += 1;
      next.apiEfficiency.totalLatencyMs += Math.max(0, Math.round(event.latencyMs));
      if (event.source === 'client-cache') next.apiEfficiency.clientCacheHits += 1;
      else if (event.source === 'server-cache') next.apiEfficiency.serverCacheHits += 1;
      else next.apiEfficiency.liveFetches += 1;
      break;
    }
  }

  return next;
}

/**
 * Infers citizen persona, re-ranked certificate priorities, efficiency statistics,
 * and grounded AI memory context strictly from real recorded signals.
 */
export function inferCitizenIntelligence(
  profile: CitizenLearningProfile
): InferredCitizenIntelligence {
  const certEntries = (Object.entries(profile.certAffinities) as Array<[CertId, number]>)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);

  const topCertIds = certEntries.map(([id]) => id).slice(0, 5);

  const personalizedQuickStartIds: CertId[] = [];
  for (const id of [...topCertIds, ...DEFAULT_POPULAR_CERTS]) {
    if (!personalizedQuickStartIds.includes(id)) {
      personalizedQuickStartIds.push(id);
    }
    if (personalizedQuickStartIds.length >= 5) break;
  }

  const officeEntries = Object.entries(profile.officeAffinities)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);
  const topOfficeId = officeEntries[0]?.[0] ?? null;

  // Compute real category affinity scores from certificate interactions
  const studentScore =
    (profile.certAffinities.ews ?? 0) +
    (profile.certAffinities['obc-ncl'] ?? 0) +
    (profile.certAffinities.caste ?? 0) +
    (profile.certAffinities.income ?? 0) * 0.6;
  const landScore =
    (profile.certAffinities.mutation ?? 0) * 1.6 +
    (profile.certAffinities.domicile ?? 0) +
    (profile.officeAffinities['bbsr-tehsil'] ?? 0) +
    (profile.officeAffinities['bbsr-sub-registrar'] ?? 0) +
    (profile.officeAffinities['bbsr-bda'] ?? 0);
  const familyScore =
    (profile.certAffinities.senior ?? 0) +
    (profile.certAffinities['birth-death'] ?? 0) +
    (profile.certAffinities.marriage ?? 0) +
    (profile.certAffinities.ration ?? 0) +
    (profile.certAffinities.udid ?? 0);
  const urbanScore =
    (profile.officeAffinities['bbsr-bmc'] ?? 0) * 1.4 +
    (profile.officeAffinities['bbsr-rto'] ?? 0) +
    (profile.officeAffinities['bbsr-utilities'] ?? 0) +
    (profile.learnedLocation?.district.toLowerCase().includes('khord') ? 4 : 0);

  let personaId: CitizenPersonaId = 'general-citizen';
  let personaLabel = 'General Citizen Explorer';
  let personaExplanation =
    'Interact with certificates, Bhubaneswar offices, or live PIN/IFSC verifiers so GovEase adapts automatically to your needs.';

  const maxScore = Math.max(studentScore, landScore, familyScore, urbanScore);
  if (maxScore >= 3) {
    if (studentScore >= landScore && studentScore >= familyScore && studentScore >= urbanScore) {
      personaId = 'student-scholarship';
      personaLabel = 'Education & Scholarship Track';
      personaExplanation =
        'Prioritizing EWS, Income, OBC-NCL, and scholarship DBT verification based on your recent activity.';
    } else if (landScore >= familyScore && landScore >= urbanScore) {
      personaId = 'land-property';
      personaLabel = 'Land, Revenue & Property Track';
      personaExplanation =
        'Prioritizing Land Mutation (Bhulekh RoR), Domicile, and Sub-Registrar workflows based on your selections.';
    } else if (familyScore >= urbanScore) {
      personaId = 'family-welfare';
      personaLabel = 'Family, Senior & Welfare Track';
      personaExplanation =
        'Prioritizing Civil Registry, Ration Card, Senior Citizen, and UDID workflows from your session data.';
    } else {
      personaId = 'bhubaneswar-urban';
      personaLabel = 'Bhubaneswar Urban Services Track';
      personaExplanation =
        'Prioritizing BMC, BDA, RTO, and Khordha jurisdiction services matched to your Bhubaneswar activity.';
    }
  }

  const learningStage: InferredCitizenIntelligence['learningStage'] =
    profile.totalInteractions >= 6
      ? 'Personalized'
      : profile.totalInteractions >= 2
        ? 'Adapting'
        : 'New Visitor';

  const { clientCacheHits, serverCacheHits, requestCount, totalLatencyMs } =
    profile.apiEfficiency;
  const totalCacheHits = clientCacheHits + serverCacheHits;
  const cacheHitRatePercent =
    requestCount > 0 ? Math.round((totalCacheHits / requestCount) * 100) : 0;
  const avgApiLatencyMs =
    requestCount > 0 ? Math.round(totalLatencyMs / requestCount) : 0;

  const adaptiveSuggestions: InferredCitizenIntelligence['adaptiveSuggestions'] = [];

  if (!profile.learnedLocation) {
    adaptiveSuggestions.push({
      title: 'Auto-detect your jurisdiction via PIN Code',
      detail: 'Verify your 6-digit Indian PIN code (e.g. 751001) to link your exact Post Office, Block, and Tehsil.',
      actionLabel: 'Verify PIN Code',
      targetPath: 'civic-intelligence-hub',
    });
  } else {
    adaptiveSuggestions.push({
      title: `Jurisdiction synced: ${profile.learnedLocation.postOffice} (${profile.learnedLocation.pinCode})`,
      detail: `${profile.learnedLocation.district}, ${profile.learnedLocation.state} is linked across your office directory and AI copilot.`,
      actionLabel: 'Open Linked Offices',
      targetPath: 'bhubaneswar-offices',
    });
  }

  if (personaId === 'student-scholarship' && !profile.learnedBank) {
    adaptiveSuggestions.push({
      title: 'Verify bank IFSC for Scholarship DBT payout',
      detail: 'Confirm your bank branch supports UPI/NEFT/IMPS before submitting scholarship or EWS forms.',
      actionLabel: 'Check Bank IFSC',
      targetPath: 'civic-intelligence-hub',
    });
  } else if (personaId === 'land-property') {
    adaptiveSuggestions.push({
      title: 'Prepare Land Mutation & Bhulekh RoR papers',
      detail: 'Review certified sale deed & Khasra checklist to clear Bhubaneswar Tehsil in one visit.',
      actionLabel: 'Open Mutation Guide',
      certId: 'mutation',
    });
  } else if (personaId === 'family-welfare') {
    adaptiveSuggestions.push({
      title: 'Check eligible Central & Odisha welfare schemes',
      detail: 'Calculate combined annual household benefits for your family profile.',
      actionLabel: 'Check Welfare Schemes',
      targetPath: 'welfare-eligibility',
    });
  } else {
    adaptiveSuggestions.push({
      title: 'Check live Bhubaneswar weather & SLA deadline',
      detail: 'Plan your counter trip around real-time weather, AQI, and statutory working days.',
      actionLabel: 'Open Live APIs Hub',
      targetPath: 'civic-intelligence-hub',
    });
  }

  const memoryParts: string[] = [`Inferred Focus: ${personaLabel}`];
  if (topCertIds.length > 0) {
    memoryParts.push(`Frequently checked services: ${topCertIds.slice(0, 3).join(', ')}`);
  }
  if (profile.learnedLocation) {
    memoryParts.push(
      `Citizen PIN/Jurisdiction: ${profile.learnedLocation.pinCode} (${profile.learnedLocation.postOffice}, ${profile.learnedLocation.district}, ${profile.learnedLocation.state})`
    );
  }
  if (profile.learnedBank) {
    memoryParts.push(
      `Verified DBT Bank: ${profile.learnedBank.bank} ${profile.learnedBank.branch} (${profile.learnedBank.ifsc}, UPI: ${profile.learnedBank.upiReady ? 'Yes' : 'No'})`
    );
  }
  if (profile.recentSearches.length > 0) {
    memoryParts.push(
      `Recent citizen queries: ${profile.recentSearches
        .slice(0, 3)
        .map((s) => s.query)
        .join('; ')}`
    );
  }

  return {
    personaId,
    personaLabel,
    personaExplanation,
    topCertIds,
    personalizedQuickStartIds,
    topOfficeId,
    learningStage,
    signalsObserved: profile.totalInteractions,
    cacheHitRatePercent,
    avgApiLatencyMs,
    adaptiveSuggestions: adaptiveSuggestions.slice(0, 3),
    aiMemoryBrief: memoryParts.join(' | '),
  };
}

export function loadLearningProfile(): CitizenLearningProfile {
  try {
    const raw = window.localStorage.getItem(LEARNING_STORAGE_KEY);
    if (!raw) return createInitialLearningProfile();
    const parsed = JSON.parse(raw) as Partial<CitizenLearningProfile>;
    if (parsed && parsed.version === 1) {
      const base = createInitialLearningProfile();
      return {
        ...base,
        ...parsed,
        certAffinities: parsed.certAffinities ?? {},
        officeAffinities: parsed.officeAffinities ?? {},
        sectionVisits: parsed.sectionVisits ?? {},
        recentSearches: Array.isArray(parsed.recentSearches)
          ? parsed.recentSearches.slice(0, 10)
          : [],
        recentWikiTopics: Array.isArray(parsed.recentWikiTopics)
          ? parsed.recentWikiTopics.slice(0, 8)
          : [],
        apiEfficiency: {
          ...base.apiEfficiency,
          ...(parsed.apiEfficiency ?? {}),
        },
      };
    }
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return createInitialLearningProfile();
}

export function saveLearningProfile(profile: CitizenLearningProfile): void {
  try {
    window.localStorage.setItem(LEARNING_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage write errors
  }
}

export function clearLearningProfile(): CitizenLearningProfile {
  try {
    window.localStorage.removeItem(LEARNING_STORAGE_KEY);
  } catch {
    // Ignore
  }
  return createInitialLearningProfile();
}

/**
 * Bounded, deterministic TTL cache used by both server API proxies and client requests
 * to eliminate redundant upstream network traffic and achieve sub-10ms repeat reads.
 */
export class TtlResponseCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();
  private hits = 0;
  private misses = 0;

  private readonly maxEntries: number;

  constructor(maxEntries = 200) {
    this.maxEntries = maxEntries;
  }

  get(key: string, now = Date.now()): T | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      this.misses += 1;
      return undefined;
    }
    // Refresh recency for LRU behavior
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number, now = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAt: now + Math.max(1000, ttlMs) });
  }

  getStats(): { entries: number; hits: number; misses: number; hitRatePercent: number } {
    const total = this.hits + this.misses;
    return {
      entries: this.store.size,
      hits: this.hits,
      misses: this.misses,
      hitRatePercent: total > 0 ? Math.round((this.hits / total) * 100) : 0,
    };
  }
}

/**
 * Official Gazetted Indian & Odisha Government Office Holidays (MM-DD) used for
 * exact statutory Lok Seva / ORTPSA SLA working-day calculation.
 */
export const INDIA_ODISHA_HOLIDAYS_MMDD: ReadonlyArray<{ mmdd: string; name: string }> = [
  { mmdd: '01-26', name: 'Republic Day' },
  { mmdd: '04-01', name: 'Utkal Divas (Odisha Day)' },
  { mmdd: '04-14', name: 'Dr. B. R. Ambedkar Jayanti / Pana Sankranti' },
  { mmdd: '05-01', name: 'May Day' },
  { mmdd: '08-15', name: 'Independence Day' },
  { mmdd: '10-02', name: 'Gandhi Jayanti' },
  { mmdd: '12-25', name: 'Christmas Day' },
];

export interface SlaDeadlineResult {
  startDateIso: string;
  dueDateIso: string;
  dueDateLabel: string;
  workingDaysCounted: number;
  skippedNonWorkingDays: number;
  skippedHolidays: string[];
}

/**
 * Calculates the exact statutory SLA due date for an Indian government office
 * application, skipping Sundays, 2nd & 4th Saturdays, and Gazetted Holidays.
 */
export function computeStatutorySlaDueDate(
  startDate: Date,
  workingDaysRequired: number
): SlaDeadlineResult {
  const safeDays = Math.max(1, Math.min(90, Math.round(workingDaysRequired)));
  const holidayMap = new Map(INDIA_ODISHA_HOLIDAYS_MMDD.map((h) => [h.mmdd, h.name]));
  const cursor = new Date(
    Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate())
  );
  const startDateIso = cursor.toISOString().slice(0, 10);

  let counted = 0;
  let skipped = 0;
  const skippedHolidays: string[] = [];

  while (counted < safeDays) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const dayOfWeek = cursor.getUTCDay(); // 0 = Sun, 6 = Sat
    const dayOfMonth = cursor.getUTCDate();
    const mm = String(cursor.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(cursor.getUTCDate()).padStart(2, '0');
    const mmdd = `${mm}-${dd}`;
    const holidayName = holidayMap.get(mmdd);

    const isSunday = dayOfWeek === 0;
    const satWeekIndex = Math.ceil(dayOfMonth / 7);
    const isSecondOrFourthSat = dayOfWeek === 6 && (satWeekIndex === 2 || satWeekIndex === 4);

    if (isSunday || isSecondOrFourthSat || holidayName) {
      skipped += 1;
      if (holidayName && !skippedHolidays.includes(holidayName)) {
        skippedHolidays.push(holidayName);
      }
      continue;
    }

    counted += 1;
  }

  const dueDateIso = cursor.toISOString().slice(0, 10);
  const dueDateLabel = cursor.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return {
    startDateIso,
    dueDateIso,
    dueDateLabel,
    workingDaysCounted: counted,
    skippedNonWorkingDays: skipped,
    skippedHolidays,
  };
}

export interface WeatherVisitAdvisory {
  level: 'ideal' | 'caution' | 'alert';
  headline: string;
  recommendation: string;
  aqiCategory: string;
}

/**
 * Generates an actionable Tehsil / Government Office visit advisory from real
 * Open-Meteo temperature, rain probability, and US AQI telemetry.
 */
export function assessOfficeVisitWeather(params: {
  temperatureC: number;
  rainProbabilityPercent: number;
  usAqi: number;
}): WeatherVisitAdvisory {
  const { temperatureC, rainProbabilityPercent, usAqi } = params;

  const aqiCategory =
    usAqi <= 50
      ? 'Good'
      : usAqi <= 100
        ? 'Moderate'
        : usAqi <= 150
          ? 'Unhealthy for Sensitive Groups'
          : 'Poor';

  if (temperatureC >= 38) {
    return {
      level: 'alert',
      headline: 'High Heat Advisory — Visit Early Morning (9:30–11:15 AM)',
      recommendation:
        'Peak afternoon heat is expected. Complete document checks online and book an early morning e-Token to avoid outdoor queues.',
      aqiCategory,
    };
  }
  if (rainProbabilityPercent >= 60) {
    return {
      level: 'caution',
      headline: 'Rain Likely — Carry Waterproof Document Folder',
      recommendation:
        'Keep originals inside a sealed folder or show verified DigiLocker copies at counters to prevent wet paper damage.',
      aqiCategory,
    };
  }
  if (usAqi > 150) {
    return {
      level: 'caution',
      headline: 'Elevated Air Quality Index — Minimize Outdoor Wait',
      recommendation:
        'Use pre-verified e-Token check-in and online e-District Odisha submission where available, especially for senior citizens.',
      aqiCategory,
    };
  }
  return {
    level: 'ideal',
    headline: 'Good Conditions for In-Person Counter Visit',
    recommendation:
      'Comfortable travel conditions. Morning counter hours (10:00 AM–1:00 PM) typically have the shortest Tehsil & BMC queues.',
    aqiCategory,
  };
}
