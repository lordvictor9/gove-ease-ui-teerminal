export type NavPath =
  | 'find-certificates'
  | 'bhubaneswar-offices'
  | 'civic-intelligence-hub'
  | 'security-shield'
  | 'ai-civic-copilot'
  | 'welfare-eligibility'
  | 'live-maps-scanner'
  | 'live-officer-tracker'
  | 'tehsil-desk-navigation'
  | 'smart-document-checklist'
  | 'citizen-vault'
  | 'whatsapp-bot'
  | 'sms-gateway'
  | 'sms-fallback-and-feature-phone'
  | 'my-application-tracker';

export type CertId =
  | 'ews'
  | 'caste'
  | 'income'
  | 'mutation'
  | 'senior'
  | 'domicile'
  | 'birth-death'
  | 'marriage'
  | 'obc-ncl'
  | 'character'
  | 'ration'
  | 'udid';

export type LifeEventId =
  | 'all'
  | 'education-youth'
  | 'land-housing'
  | 'family-welfare'
  | 'income-tax';

export type UiThemeLayer = 'tricolor' | 'vivid' | 'high-contrast';
export type UiLayoutMode = 'guided' | 'bento' | 'senior';

export type LanguageCode = 'en' | 'hi' | 'ta' | 'bn' | 'mr' | 'te' | 'kn';

export type BadgeTone = 'emerald' | 'saffron' | 'neutral' | 'error' | 'indigo' | 'teal';

export interface DocumentItem {
  id: string;
  title: string;
  description: string;
  tag: string;
  tagTone: BadgeTone;
  defaultChecked: boolean;
  digiLockerAvailable: boolean;
  copiesNeeded: number;
  stampCost: number;
}

export interface CertificateConfig {
  id: CertId;
  shortName: string;
  pillLabel: string;
  searchTitle: string;
  icon: string;
  category: Exclude<LifeEventId, 'all'>;
  accentGradient: string;
  accentBadgeClass: string;
  statutoryAct: string;
  eligibilitySummary: string;
  rejectionPitfalls: string[];
  statutoryFee: number;
  typicalToutFee: number;
  avgCounterTime: string;
  firstVisitApproval: string;
  slaDays: string;
  shareLink: string;
  dossierPrefix: string;
  defaultToken: string;
  estWaitMins: number;
  photocopyCount: number;
  fairXeroxCost: number;
  roomLabel: string;
  roomCode: string;
  deskLabel: string;
  officerId: string;
  wayfinderHighlight: string;
  documents: DocumentItem[];
  botAuditPoints: string[];
}

export type OfficerStatus = 'PRESENT' | 'IN HEARING' | 'FIELD VISIT' | 'ON LEAVE';

export interface OfficerProfile {
  id: string;
  initials: string;
  name: string;
  designation: string;
  department: string;
  status: OfficerStatus;
  courtHours: string;
  queueCount: number;
  room: string;
  desk: string;
  floor: 'ground' | 'first';
  substitute: string;
  basPunchIn: string;
  avgMinutesPerFile: number;
  certificatesHandled: CertId[];
  helplineExt: string;
}

export interface TehsilRoom {
  id: string;
  code: string;
  label: string;
  subtitle: string;
  floor: 'ground' | 'first';
  category: 'entry' | 'helpdesk' | 'court' | 'records' | 'amenity';
  x: number;
  y: number;
  width: number;
  height: number;
  pinX: number;
  pinY: number;
  walkPath: string;
  walkSteps: string[];
  wheelchairAccessible: boolean;
  estimatedWalkSeconds: number;
  officerName?: string;
  timings: string;
  feeNote: string;
}

export type ApplicationStageStatus = 'completed' | 'active' | 'pending';

export interface ApplicationStage {
  label: string;
  actor: string;
  timestamp: string;
  status: ApplicationStageStatus;
}

export interface TrackedApplication {
  id: string;
  token: string;
  certId: CertId;
  certName: string;
  applicantName: string;
  aadhaarLast4: string;
  tehsil: string;
  submittedDate: string;
  expectedDate: string;
  feePaid: number;
  receiptNo: string;
  currentStatus:
    | 'Approved & Issued'
    | 'SDM Digital Sign'
    | 'Tehsildar Verification'
    | 'Counter Check-In Pending';
  progressPercent: number;
  stages: ApplicationStage[];
}

export interface SosReport {
  caseId: string;
  tehsil: string;
  counter: string;
  amountDemanded: string;
  description: string;
  anonymous: boolean;
  submittedAt: string;
}

export interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text?: string;
  time: string;
  fileName?: string;
  filePreviewUrl?: string;
  isPdf?: boolean;
  report?: {
    clarity: string;
    verdict?: 'PASS' | 'NEEDS_FIX' | 'REJECT_RISK';
    points: string[];
    issues?: string[];
    dossierId: string;
    certName: string;
    wasmHex?: string;
    opticsSummary?: string;
    aiStatusNote?: string;
  };
}

export interface VaultDocument {
  id: string;
  title: string;
  category: 'Identity' | 'Revenue & Land' | 'Income & Caste' | 'Family & Health' | 'Receipt';
  certId?: CertId;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  addedAt: string;
  expiresOn?: string;
  verifiedSource: 'DigiLocker Sync' | 'Citizen Upload' | 'GovEase Receipt';
  notes: string;
  dataUrl?: string;
}

export interface SavedMapBookmark {
  id: string;
  /** Stores only Google Place ID + user's own label/note (compliant with GMP ToS). */
  placeId: string;
  userLabel: string;
  userNote: string;
  savedAt: string;
}

export type SocialCategory = 'General' | 'EWS' | 'OBC' | 'SC' | 'ST';
export type ResidenceType = 'Rural' | 'Urban';

export interface EligibilityProfile {
  annualIncomeLakhs: number;
  category: SocialCategory;
  age: number;
  ownsAgriLand: boolean;
  hasDisability: boolean;
  isStudent: boolean;
  residence: ResidenceType;
}

export interface WelfareScheme {
  id: string;
  name: string;
  ministry: string;
  benefitHeadline: string;
  estimatedAnnualValueInr: number;
  summary: string;
  requiredCertIds: CertId[];
  accentGradient: string;
  maxIncomeLakhs: number;
  allowedCategories: SocialCategory[];
  minAge?: number;
  maxAge?: number;
  requiresAgriLand?: boolean;
  requiresDisability?: boolean;
  requiresStudent?: boolean;
  officialPortalLabel: string;
}

export interface GrievanceDraftInput {
  applicantName: string;
  applicationId: string;
  certName: string;
  tehsilName: string;
  issueType: 'SLA Delay' | 'Illegal Fee / Tout Demand' | 'Wrongful Rejection' | 'Officer Absent';
  escalationLevel: 1 | 2 | 3;
  details: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
}

export interface AiDocumentAuditResult {
  detectedDocumentType: string;
  clarityScore: number;
  approvalProbability: number;
  passStatus: 'PASS' | 'NEEDS_FIX' | 'REJECT_RISK';
  extractedFields: Array<{ label: string; value: string }>;
  checksPassed: string[];
  rejectionRisks: string[];
  officerReadySummary: string;
  dossierRef: string;
}

export interface AiLifeEventPlan {
  caseHeadline: string;
  summaryAdvice: string;
  recommendedCertIds: CertId[];
  recommendedSchemeIds: string[];
  stepByStepPlan: string[];
  estimatedTotalStatutoryFeeInr: number;
  antiBriberyTip: string;
}

export interface AiAffidavitDraft {
  documentTitle: string;
  statutoryAuthorityNote: string;
  stampRequirementNote: string;
  bodyText: string;
  submissionChecklist: string[];
}

export type BhubaneswarOfficeCategory =
  | 'all'
  | 'revenue'
  | 'municipal'
  | 'citizen-hub'
  | 'transport-police'
  | 'welfare-health'
  | 'utilities';

export interface BhubaneswarOffice {
  id: string;
  name: string;
  shortName: string;
  department: string;
  category: Exclude<BhubaneswarOfficeCategory, 'all'>;
  zone: string;
  icon: string;
  accentTone: 'navy' | 'saffron' | 'emerald' | 'indigo' | 'teal' | 'plum';
  portalName: string;
  portalUrl: string;
  secondaryPortalName?: string;
  secondaryPortalUrl?: string;
  helpline: string;
  officeWindowNote: string;
  statutoryCharter: string;
  keyServices: string[];
  linkedCertIds: CertId[];
  mapSearchQuery: string;
}

export interface PinCodePostOffice {
  name: string;
  branchType: string;
  deliveryStatus: string;
  circle: string;
  district: string;
  division: string;
  block: string;
  state: string;
}

export interface PinCodeLookupResult {
  pinCode: string;
  count: number;
  district: string;
  state: string;
  postOffices: PinCodePostOffice[];
  cached: boolean;
  source: string;
}

export interface IfscLookupResult {
  ifsc: string;
  bank: string;
  bankCode: string;
  branch: string;
  address: string;
  city: string;
  district: string;
  state: string;
  micr: string;
  upi: boolean;
  neft: boolean;
  rtgs: boolean;
  imps: boolean;
  cached: boolean;
  source: string;
}

export interface WeatherAqiResult {
  cityLabel: string;
  lat: number;
  lng: number;
  temperatureC: number;
  feelsLikeC: number;
  humidityPercent: number;
  windKmh: number;
  weatherCode: number;
  weatherLabel: string;
  rainProbabilityPercent: number;
  usAqi: number;
  pm25: number;
  pm10: number;
  fetchedAt: string;
  cached: boolean;
  source: string;
}

export interface CivicWikiResult {
  query: string;
  title: string;
  description: string;
  extract: string;
  url: string;
  thumbnailUrl?: string;
  relatedTitles: string[];
  cached: boolean;
  source: string;
}

export interface FxRatesResult {
  base: 'INR';
  amountInr: number;
  date: string;
  rates: Record<string, number>;
  converted: Array<{ currency: string; amount: number; rate: number }>;
  cached: boolean;
  source: string;
}

export interface OsmAddressPlace {
  displayName: string;
  type: string;
  category: string;
  lat: number;
  lng: number;
  importance: number;
}

export interface OsmAddressResult {
  query: string;
  places: OsmAddressPlace[];
  cached: boolean;
  source: string;
}


