import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGrievanceLetter,
  computeFairBudget,
  computeReadiness,
  evaluateEligibility,
  filterBhubaneswarOffices,
  filterCertificates,
  formatBytes,
  formatDistanceMeters,
  getOfficesForCertificate,
  haversineMeters,
  runUniversalSearch,
} from './goveaseLogic';
import { BHUBANESWAR_OFFICES } from '../data/bhubaneswarOffices';
import {
  computeScrollProgress,
  computeTiltTransform,
  easeOutCubic,
  getNextGuideSection,
} from './motionHelpers';
import {
  CERT_LIST,
  CERTIFICATES,
  INITIAL_APPLICATIONS,
  INITIAL_VAULT_DOCS,
  OFFICERS,
  TEHSIL_ROOMS,
  WELFARE_SCHEMES,
  evaluateSmsCommand,
} from '../data/goveaseData';
import {
  buildCivicSystemInstruction,
  extractSseEvents,
  filterValidCertIds,
  normalizeGeminiContents,
  parseImageDataUrl,
  safeParseModelJson,
} from './aiHelpers';
import {
  computeNextBestAction,
  detectCitizenIntent,
  getCompanionRecommendations,
  predictApprovalReadiness,
} from './civicIntelligence';
import {
  analyzePiiAndThreatsFallback,
  canonicalizeDossierPayload,
  evaluateNativeCivicAuditFallback,
  evaluatePassphraseFallback,
  inspectUntrustedJsonPayload,
  isValidVerhoeffAadhaar,
  SlidingWindowRateLimiter,
} from './securityCore';
import { computeWasmFnv1aFingerprint } from './wasmIntegrity';
import { decryptVaultText, encryptVaultText } from './vaultCrypto';
import {
  assessOfficeVisitWeather,
  computeStatutorySlaDueDate,
  createInitialLearningProfile,
  inferCitizenIntelligence,
  recordLearningEvent,
  TtlResponseCache,
} from './adaptiveLearning';
import { computeOpticalMetricsFromGrayscale } from './documentScanner';

test('computeReadiness returns accurate percentages and guaranteed 1-trip message at 100%', () => {
  const ews = CERTIFICATES.ews;
  const allChecked = Object.fromEntries(ews.documents.map((d) => [d.id, true]));
  const full = computeReadiness(ews, allChecked);
  assert.equal(full.percent, 100);
  assert.equal(full.readyCount, ews.documents.length);
  assert.equal(full.tone, 'emerald');
  assert.match(full.statusLabel, /100% Ready/);

  const noneChecked = Object.fromEntries(ews.documents.map((d) => [d.id, false]));
  const empty = computeReadiness(ews, noneChecked);
  assert.equal(empty.percent, 0);
  assert.equal(empty.tone, 'queued');
});

test('computeFairBudget computes statutory fee, stamps, xerox, and anti-tout savings', () => {
  const ews = CERTIFICATES.ews;
  const budget = computeFairBudget(ews, 2);
  assert.equal(budget.statutoryFee, 30);
  assert.equal(budget.stampTotal, 10);
  assert.equal(budget.xeroxTotal, ews.photocopyCount * 2);
  assert.equal(budget.totalFairCost, 30 + 10 + ews.photocopyCount * 2);
  assert.equal(budget.moneySaved, ews.typicalToutFee - budget.totalFairCost);
});

test('filterCertificates filters cleanly by life-event category and multi-word query', () => {
  const landCerts = filterCertificates(CERT_LIST, 'land-housing', '');
  assert.ok(landCerts.length >= 2);
  assert.ok(landCerts.every((c) => c.category === 'land-housing'));

  const marriageHits = filterCertificates(CERT_LIST, 'all', 'marriage');
  assert.equal(marriageHits.length, 1);
  assert.equal(marriageHits[0].id, 'marriage');
});

test('runUniversalSearch ranks matches across certificates, officers, rooms, apps, and vault docs', () => {
  const hits = runUniversalSearch({
    query: 'Room 04',
    certs: CERT_LIST,
    officers: OFFICERS,
    rooms: TEHSIL_ROOMS,
    applications: INITIAL_APPLICATIONS,
    vaultDocs: INITIAL_VAULT_DOCS,
  });
  assert.ok(hits.length >= 3);
  assert.ok(hits.some((h) => h.kind === 'room'));
  assert.ok(hits.some((h) => h.kind === 'officer'));
  assert.ok(hits.some((h) => h.kind === 'certificate'));

  const tokenHits = runUniversalSearch({
    query: '#B-84',
    certs: CERT_LIST,
    officers: OFFICERS,
    rooms: TEHSIL_ROOMS,
    applications: INITIAL_APPLICATIONS,
    vaultDocs: INITIAL_VAULT_DOCS,
  });
  assert.equal(tokenHits[0].kind, 'application');
  assert.equal(tokenHits[0].appId, 'GE-2025-EWS-9908');
});

test('haversineMeters and formatDistanceMeters compute realistic geospatial distances', () => {
  // Bhopal Sadar to MP Nagar (~4 km)
  const d = haversineMeters(
    { lat: 23.2599, lng: 77.4126 },
    { lat: 23.2313, lng: 77.4326 }
  );
  assert.ok(d > 3000 && d < 5000);
  assert.equal(formatDistanceMeters(420), '420 m');
  assert.equal(formatDistanceMeters(3850), '3.9 km');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(2_621_440), '2.5 MB');
});

test('evaluateSmsCommand parses offline commands reliably', () => {
  assert.match(evaluateSmsCommand('GOVEASE STATUS GE-2025-EWS-9908'), /#B-84/);
  assert.match(evaluateSmsCommand('GOVEASE FEE'), /Rs\.30 ONLY/);
  assert.match(evaluateSmsCommand('GOVEASE TOKEN INCOME'), /Room 07/);
});

test('evaluateEligibility matches Indian central/state schemes accurately from citizen profile', () => {
  const ruralStudent = evaluateEligibility(
    {
      annualIncomeLakhs: 2.4,
      category: 'OBC',
      age: 20,
      ownsAgriLand: true,
      hasDisability: false,
      isStudent: true,
      residence: 'Rural',
    },
    WELFARE_SCHEMES
  );
  assert.ok(ruralStudent.matchedSchemes.some((s) => s.id === 'post-matric-scholarship'));
  assert.ok(ruralStudent.matchedSchemes.some((s) => s.id === 'pm-kisan'));
  assert.ok(ruralStudent.matchedSchemes.some((s) => s.id === 'ayushman-pmjay'));
  assert.ok(!ruralStudent.matchedSchemes.some((s) => s.id === 'ignoaps-senior-pension'));
  assert.ok(ruralStudent.recommendedCertIds.includes('obc-ncl'));
  assert.ok(ruralStudent.estimatedAnnualBenefitInr >= 100000);
});

test('buildGrievanceLetter routes statutory appeals across 3 UX4G escalation levels', () => {
  const lvl2 = buildGrievanceLetter({
    applicantName: 'Ramesh Patel',
    applicationId: 'GE-2025-EWS-9908',
    certName: 'EWS Certificate',
    tehsilName: 'Bhopal Sadar Tehsil',
    issueType: 'SLA Delay',
    escalationLevel: 2,
    details: 'File pending beyond 7 working days without objection memo.',
  });
  assert.match(lvl2.authorityTitle, /District Collector/);
  assert.match(lvl2.statutoryClause, /₹250\/day/);
  assert.match(lvl2.body, /GE-2025-EWS-9908/);
});

test('parseImageDataUrl validates allowed image/PDF base64 data URLs and rejects invalid input', () => {
  const okJpg = parseImageDataUrl('data:image/jpg;base64,aGVsbG8=');
  assert.deepEqual(okJpg, { mimeType: 'image/jpeg', base64Data: 'aGVsbG8=' });

  const okPdf = parseImageDataUrl('data:application/pdf;base64,JVBERi0xLjQ=');
  assert.deepEqual(okPdf, { mimeType: 'application/pdf', base64Data: 'JVBERi0xLjQ=' });

  assert.equal(parseImageDataUrl('data:text/html;base64,PHNjcmlwdD4='), null);
  assert.equal(parseImageDataUrl('not-a-data-url'), null);
});

test('extractSseEvents parses streamed SSE chunks and retains partial trailing frames', () => {
  const input =
    'data: {"type":"chunk","text":"Namaste "}\n\n' +
    'data: {"type":"chunk","text":"Citizen!"}\n\n' +
    'data: {"type":"chunk","text":"part';
  const { events, remaining } = extractSseEvents(input);
  assert.equal(events.length, 2);
  assert.equal(events[0].text, 'Namaste ');
  assert.equal(events[1].text, 'Citizen!');
  assert.equal(remaining, 'data: {"type":"chunk","text":"part');
});

test('buildCivicSystemInstruction and filterValidCertIds ground AI responses strictly in GovEase data', () => {
  const prompt = buildCivicSystemInstruction({
    activeCertId: 'ews',
    activeCertName: 'EWS Certificate',
    statutoryFee: 30,
    roomLabel: 'Room 04 (SDM Court)',
    slaDays: '7 Working Days',
    readinessPercent: 60,
    missingDocTitles: ['Form-II Self Declaration'],
    language: 'hi',
    applicationsCount: 3,
    vaultDocsCount: 4,
  });
  assert.match(prompt, /Hindi/);
  assert.match(prompt, /₹30/);
  assert.match(prompt, /Form-II Self Declaration/);

  const valid = filterValidCertIds(['ews', 'fake-cert', 'income', 'ews'], ['ews', 'income', 'caste']);
  assert.deepEqual(valid, ['ews', 'income']);
});

test('normalizeGeminiContents strips leading model greetings and merges consecutive same-role turns', () => {
  const normalized = normalizeGeminiContents([
    { role: 'model', text: 'Namaste! Welcome to GovEase AI.' },
    { role: 'user', text: 'What is the fee for EWS?' },
    { role: 'user', text: 'And which room?' },
    { role: 'model', text: 'Official fee is ₹30 in Room 04.' },
    { role: 'user', text: '   ' },
    { role: 'user', text: 'Thanks!' },
  ]);

  assert.equal(normalized.length, 3);
  assert.equal(normalized[0].role, 'user');
  assert.match(normalized[0].parts[0].text, /What is the fee for EWS\?/);
  assert.match(normalized[0].parts[0].text, /And which room\?/);
  assert.equal(normalized[1].role, 'model');
  assert.equal(normalized[2].role, 'user');
  assert.equal(normalized[2].parts[0].text, 'Thanks!');
});

test('safeParseModelJson parses clean JSON and markdown-fenced JSON reliably', () => {
  const clean = safeParseModelJson<{ ok: boolean }>('{"ok": true}');
  assert.equal(clean.ok, true);

  const fenced = safeParseModelJson<{ clarityScore: number }>(
    '```json\n{"clarityScore": 94}\n```'
  );
  assert.equal(fenced.clarityScore, 94);

  assert.throws(() => safeParseModelJson('   '), /empty/);
});

test('detectCitizenIntent maps everyday English & Hinglish needs to certificates, schemes, and SOS shield', () => {
  const bribeHits = detectCitizenIntent('agent demanding 1000 bribe outside gate', CERT_LIST, WELFARE_SCHEMES);
  assert.equal(bribeHits[0].kind, 'sos');
  assert.equal(bribeHits[0].openSos, true);

  const landHits = detectCitizenIntent('zameen namantaran khasra transfer', CERT_LIST, WELFARE_SCHEMES);
  assert.ok(landHits.some((h) => h.certId === 'mutation'));

  const studentHits = detectCitizenIntent('college scholarship fee waiver', CERT_LIST, WELFARE_SCHEMES);
  assert.ok(studentHits.some((h) => h.certId === 'ews'));
  assert.ok(studentHits.some((h) => h.certId === 'income'));
});

test('predictApprovalReadiness and computeNextBestAction adapt dynamically to checklist and officer state', () => {
  const ews = CERTIFICATES.ews;
  const presentOfficer = OFFICERS.find((o) => o.status === 'PRESENT') ?? OFFICERS[0];
  const leaveOfficer = { ...presentOfficer, status: 'ON LEAVE' as const };

  const allChecked = Object.fromEntries(ews.documents.map((d) => [d.id, true]));
  const noneChecked = Object.fromEntries(ews.documents.map((d) => [d.id, false]));

  const readyPred = predictApprovalReadiness({
    cert: ews,
    checkedDocs: allChecked,
    officer: presentOfficer,
  });
  assert.equal(readyPred.score, 99);
  assert.equal(readyPred.label, 'Counter-Ready');

  const riskPred = predictApprovalReadiness({
    cert: ews,
    checkedDocs: noneChecked,
    officer: leaveOfficer,
  });
  assert.ok(riskPred.score < 50);
  assert.equal(riskPred.label, 'High Rejection Risk');

  const leaveAdvice = computeNextBestAction({
    cert: ews,
    checkedDocs: allChecked,
    officer: leaveOfficer,
    isArrived: false,
    applications: INITIAL_APPLICATIONS,
  });
  assert.equal(leaveAdvice.urgency, 'warning');
  assert.equal(leaveAdvice.targetPath, 'live-officer-tracker');

  const readyAdvice = computeNextBestAction({
    cert: ews,
    checkedDocs: allChecked,
    officer: presentOfficer,
    isArrived: false,
    applications: INITIAL_APPLICATIONS,
  });
  assert.equal(readyAdvice.ctaType, 'open-apply');
});

test('getCompanionRecommendations surfaces unlocked welfare schemes and related certificates', () => {
  const rec = getCompanionRecommendations({
    selectedCert: CERTIFICATES.ews,
    allCerts: CERT_LIST,
    allSchemes: WELFARE_SCHEMES,
  });
  assert.ok(rec.unlockedSchemes.length >= 1);
  assert.ok(rec.companionCerts.length >= 1);
  assert.ok(rec.estimatedBenefitInr > 0);
});

test('motionHelpers compute bounded 3D tilt, scroll progress, and cubic ease-out', () => {
  const rect = { left: 100, top: 50, width: 200, height: 100 };
  const center = computeTiltTransform(200, 100, rect, 5);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);
  assert.equal(center.glowX, 50);
  assert.equal(center.glowY, 50);

  const corner = computeTiltTransform(300, 50, rect, 5);
  assert.equal(corner.rotateY, 5);
  assert.equal(corner.rotateX, 5);
  assert.equal(corner.glowX, 100);
  assert.equal(corner.glowY, 0);

  assert.equal(computeScrollProgress(0, 2000, 1000), 0);
  assert.equal(computeScrollProgress(500, 2000, 1000), 0.5);
  assert.equal(computeScrollProgress(1500, 2000, 1000), 1);
  assert.equal(computeScrollProgress(100, 800, 1000), 0);

  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.ok(easeOutCubic(0.5) > 0.8);

  const sections = [
    { id: 'sec-1', label: 'Walkthrough', top: 720 },
    { id: 'sec-2', label: 'Gateways', top: 1450 },
    { id: 'sec-3', label: 'Checklist', top: 2400 },
  ];
  assert.deepEqual(getNextGuideSection(0, sections, 160), {
    id: 'sec-1',
    label: 'Walkthrough',
    direction: 'down',
  });
  assert.deepEqual(getNextGuideSection(800, sections, 160), {
    id: 'sec-2',
    label: 'Gateways',
    direction: 'down',
  });
  assert.deepEqual(getNextGuideSection(2450, sections, 160), {
    id: 'top',
    label: 'Back to Top',
    direction: 'up',
  });
});

test('Bhubaneswar office network filters accurately, links all 12 certificates, and indexes into universal search', () => {
  assert.ok(BHUBANESWAR_OFFICES.length >= 14);
  for (const office of BHUBANESWAR_OFFICES) {
    assert.match(office.portalUrl, /^https:\/\//);
    if (office.secondaryPortalUrl) {
      assert.match(office.secondaryPortalUrl, /^https:\/\//);
    }
    assert.ok(
      office.mapSearchQuery.toLowerCase().includes('bhubaneswar') ||
        office.mapSearchQuery.toLowerCase().includes('khordha')
    );
  }

  for (const cert of CERT_LIST) {
    const linked = getOfficesForCertificate(BHUBANESWAR_OFFICES, cert.id);
    assert.ok(linked.length >= 1, `Expected Bhubaneswar office link for certificate ${cert.id}`);
  }

  const municipal = filterBhubaneswarOffices(BHUBANESWAR_OFFICES, 'municipal', '');
  assert.ok(municipal.some((o) => o.id === 'bbsr-bmc'));
  assert.ok(municipal.some((o) => o.id === 'bbsr-bda'));
  assert.ok(municipal.every((o) => o.category === 'municipal'));

  const rtoHits = filterBhubaneswarOffices(BHUBANESWAR_OFFICES, 'all', 'patia rto');
  assert.equal(rtoHits.length, 1);
  assert.equal(rtoHits[0].id, 'bbsr-rto');

  const searchHits = runUniversalSearch({
    query: 'BMC',
    certs: CERT_LIST,
    officers: OFFICERS,
    rooms: TEHSIL_ROOMS,
    applications: INITIAL_APPLICATIONS,
    vaultDocs: INITIAL_VAULT_DOCS,
    offices: BHUBANESWAR_OFFICES,
  });
  assert.ok(searchHits.some((h) => h.kind === 'office' && h.officeId === 'bbsr-bmc'));
});

test('adaptiveLearning learns automatically from interactions, re-ranks quick-starts, and grounds AI context', () => {
  let profile = createInitialLearningProfile(1000);
  profile = recordLearningEvent(profile, { type: 'select-cert', certId: 'mutation' }, 2000);
  profile = recordLearningEvent(profile, { type: 'toggle-doc', certId: 'mutation', checked: true }, 3000);
  profile = recordLearningEvent(profile, { type: 'select-office', officeId: 'bbsr-tehsil' }, 4000);
  profile = recordLearningEvent(
    profile,
    {
      type: 'learn-location',
      location: {
        pinCode: '751024',
        postOffice: 'Patia',
        district: 'Khorda',
        state: 'Odisha',
      },
    },
    5000
  );
  profile = recordLearningEvent(
    profile,
    {
      type: 'learn-bank',
      bank: {
        ifsc: 'SBIN0000041',
        bank: 'State Bank of India',
        branch: 'Bhubaneswar Main',
        city: 'Bhubaneswar',
        upiReady: true,
      },
    },
    6000
  );
  profile = recordLearningEvent(
    profile,
    { type: 'api-call', source: 'live', latencyMs: 120 },
    6500
  );
  profile = recordLearningEvent(
    profile,
    { type: 'api-call', source: 'client-cache', latencyMs: 2 },
    7000
  );

  const intel = inferCitizenIntelligence(profile);
  assert.equal(intel.personaId, 'land-property');
  assert.equal(intel.personalizedQuickStartIds[0], 'mutation');
  assert.equal(intel.learningStage, 'Adapting');
  assert.equal(intel.cacheHitRatePercent, 50);
  assert.equal(intel.avgApiLatencyMs, 61);
  assert.match(intel.aiMemoryBrief, /751024/);
  assert.match(intel.aiMemoryBrief, /SBIN0000041/);

  const groundedPrompt = buildCivicSystemInstruction({
    activeCertId: 'mutation',
    activeCertName: 'Land Mutation',
    statutoryFee: 30,
    roomLabel: 'Room 09',
    slaDays: '30 Working Days',
    readinessPercent: 80,
    missingDocTitles: [],
    language: 'en',
    applicationsCount: 3,
    vaultDocsCount: 4,
    activeOfficeName: 'Bhubaneswar Tehsil Office (Kalpana Square)',
    learnedProfileBrief: intel.aiMemoryBrief,
  });
  assert.match(groundedPrompt, /Bhubaneswar Tehsil Office/);
  assert.match(groundedPrompt, /751024/);
});

test('TtlResponseCache enforces TTL expiry, LRU eviction, and accurate hit-rate stats', () => {
  const cache = new TtlResponseCache<string>(2);
  cache.set('a', 'alpha', 5000, 1000);
  cache.set('b', 'beta', 5000, 1000);
  assert.equal(cache.get('a', 2000), 'alpha'); // Hit (refreshes 'a')
  cache.set('c', 'gamma', 5000, 2500); // Evicts oldest 'b'
  assert.equal(cache.get('b', 3000), undefined); // Miss
  assert.equal(cache.get('a', 7000), undefined); // Expired miss
  assert.equal(cache.get('c', 3000), 'gamma'); // Hit

  const stats = cache.getStats();
  assert.equal(stats.hits, 2);
  assert.equal(stats.misses, 2);
  assert.equal(stats.hitRatePercent, 50);
});

test('computeStatutorySlaDueDate skips Sundays, 2nd/4th Saturdays, and Gazetted Holidays', () => {
  // Start Aug 13, 2026 (Thu): Aug 14 (Fri=1), Aug 15 (Sat=Independence Day), Aug 16 (Sun), Aug 17 (Mon=2), Aug 18 (Tue=3)
  const result = computeStatutorySlaDueDate(new Date('2026-08-13T00:00:00Z'), 3);
  assert.equal(result.dueDateIso, '2026-08-18');
  assert.equal(result.workingDaysCounted, 3);
  assert.ok(result.skippedHolidays.includes('Independence Day'));
});

test('assessOfficeVisitWeather adapts office-visit guidance for heat, rain, AQI, and ideal weather', () => {
  assert.equal(
    assessOfficeVisitWeather({ temperatureC: 40, rainProbabilityPercent: 10, usAqi: 60 }).level,
    'alert'
  );
  assert.equal(
    assessOfficeVisitWeather({ temperatureC: 29, rainProbabilityPercent: 75, usAqi: 50 }).level,
    'caution'
  );
  assert.equal(
    assessOfficeVisitWeather({ temperatureC: 27, rainProbabilityPercent: 15, usAqi: 42 }).level,
    'ideal'
  );
});

test('SlidingWindowRateLimiter enforces limits and recovers after window expiry', () => {
  const limiter = new SlidingWindowRateLimiter(2, 1000, 10);
  const t0 = 10_000;
  assert.equal(limiter.consume('ip-1', t0).allowed, true);
  assert.equal(limiter.consume('ip-1', t0 + 100).allowed, true);
  const blocked = limiter.consume('ip-1', t0 + 200);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSec >= 1);
  // After sliding window expires
  assert.equal(limiter.consume('ip-1', t0 + 1200).allowed, true);
});

test('inspectUntrustedJsonPayload blocks prototype pollution, null bytes, and excessive nesting', () => {
  const polluted = JSON.parse('{"__proto__":{"admin":true}}');
  assert.equal(inspectUntrustedJsonPayload(polluted).safe, false);
  assert.equal(inspectUntrustedJsonPayload({ note: 'hello\u0000world' }).safe, false);
  let deep: Record<string, unknown> = { ok: true };
  for (let i = 0; i < 14; i++) deep = { nested: deep };
  assert.equal(inspectUntrustedJsonPayload(deep).safe, false);
  assert.equal(inspectUntrustedJsonPayload({ certId: 'ews', fee: 30 }).safe, true);
});

test('Verhoeff Aadhaar check, PII redactor, threat scanner, and passphrase auditor work deterministically', () => {
  assert.equal(isValidVerhoeffAadhaar('234123412346'), true);
  assert.equal(isValidVerhoeffAadhaar('234123412345'), false);

  const scan = analyzePiiAndThreatsFallback(
    'Aadhaar 234123412346 PAN ABCDE1234F phone 9876543210 <script>alert(1)</script>'
  );
  assert.equal(scan.riskLevel, 'critical');
  assert.equal(scan.piiCount, 3);
  assert.equal(scan.threatCount, 1);
  assert.ok(scan.redactedText.includes('XXXX-XXXX-2346'));
  assert.ok(scan.redactedText.includes('XXXXX1234X'));
  assert.ok(!scan.redactedText.includes('234123412346'));

  const weak = evaluatePassphraseFallback('password123');
  assert.equal(weak.nistCompliant, false);
  const strong = evaluatePassphraseFallback('Kalinga!49#SecureVault');
  assert.equal(strong.grade, 'Strong');
  assert.equal(strong.nistCompliant, true);
});

test('computeWasmFnv1aFingerprint executes in native WebAssembly WASM-32 runtime', () => {
  const fp = computeWasmFnv1aFingerprint('GovEase-Bhubaneswar-2026');
  assert.equal(fp.runtime, 'WebAssembly (WASM-32)');
  assert.equal(fp.hex, '2406541d');
  assert.equal(fp.byteLength, 24);
});

test('AES-256-GCM vault encryption round-trips cleanly and rejects wrong passphrase or tampering', async () => {
  const secretJson = JSON.stringify({ doc: 'EWS Certificate', fee: 30 });
  const env = await encryptVaultText(secretJson, 'Bbsr#Vault2026!', 15_000);
  assert.equal(env.cipher, 'AES-256-GCM');
  const recovered = await decryptVaultText(env, 'Bbsr#Vault2026!');
  assert.equal(recovered, secretJson);

  await assert.rejects(() => decryptVaultText(env, 'WrongPassphrase99!'));
  const tampered = { ...env, ciphertextBase64: env.ciphertextBase64.slice(0, -4) + 'AAAA' };
  await assert.rejects(() => decryptVaultText(tampered, 'Bbsr#Vault2026!'));
});

test('canonicalizeDossierPayload serializes deterministic fields for HMAC sealing', () => {
  const a = canonicalizeDossierPayload({
    dossierId: ' EWS-751001 ',
    certName: 'EWS Certificate',
    applicantName: 'Subham Mohanty',
    officeName: 'Bhubaneswar Tehsil Office',
    statutoryFeeInr: 30,
    issuedAt: '2026-12-06T00:00:00Z',
  });
  const b = canonicalizeDossierPayload({
    dossierId: 'EWS-751001',
    certName: 'EWS Certificate',
    applicantName: 'Subham Mohanty',
    officeName: 'Bhubaneswar Tehsil Office',
    statutoryFeeInr: 30,
    issuedAt: '2026-12-06T00:00:00Z',
  });
  assert.equal(a, b);
});

test('evaluateNativeCivicAuditFallback matches compiled C++17 native engine scores and 64-bit hashes', () => {
  const res = evaluateNativeCivicAuditFallback({
    certName: 'EWS Certificate',
    officeName: 'Bhubaneswar Tehsil Office',
    officerStatus: 'PRESENT',
    docsReady: 4,
    docsTotal: 5,
    statutoryFee: 30,
    typicalToutFee: 480,
    queueCount: 6,
  });
  assert.equal(res.ok, true);
  assert.equal(res.readinessScore, 87);
  assert.equal(res.clearanceTier, 'Nearly Ready — Verify Final Stamp');
  assert.equal(res.predictedWaitMins, 16);
  assert.equal(res.citizenSavingsInr, 450);
  assert.equal(res.savingsPercent, 94);
  assert.equal(res.fnv1a64, '3af97e91d5640554');
  assert.equal(res.djb2_64, '89b91b6b3ea3ea1c');
});

test('computeOpticalMetricsFromGrayscale flags flat blurry frames as REJECT_RISK', () => {
  const w = 800;
  const h = 600;
  const flatGray = new Uint8Array(w * h).fill(180);
  const report = computeOpticalMetricsFromGrayscale(flatGray, w, h);
  assert.equal(report.verdict, 'REJECT_RISK');
  assert.ok(report.sharpnessScore < 15);
  assert.ok(report.issues.some((i) => /blur|blank/i.test(i)));
});

test('computeOpticalMetricsFromGrayscale detects dark under-exposed photos', () => {
  const w = 800;
  const h = 600;
  const dark = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      dark[y * w + x] = (x + y) % 7 === 0 ? 45 : 22;
    }
  }
  const report = computeOpticalMetricsFromGrayscale(dark, w, h);
  assert.ok(report.brightnessScore < 50);
  assert.ok(report.issues.some((i) => /dark|under-exposed/i.test(i)));
});

test('computeOpticalMetricsFromGrayscale passes crisp high-contrast synthetic document bitmap', () => {
  const w = 800;
  const h = 600;
  const paper = new Uint8Array(w * h).fill(232);
  // Draw crisp synthetic text lines & borders across the page
  for (let y = 40; y < h - 40; y++) {
    for (let x = 60; x < w - 60; x++) {
      const isInk = (x % 14 < 7 && y % 22 < 5) || x === 60 || x === w - 61;
      if (isInk) {
        paper[y * w + x] = 28;
      }
    }
  }
  const report = computeOpticalMetricsFromGrayscale(paper, w, h);
  assert.equal(report.verdict, 'PASS');
  assert.ok(report.sharpnessScore >= 65);
  assert.ok(report.contrastScore >= 85);
  assert.ok(report.overallClarityScore >= 76);
  assert.equal(report.issues.length, 0);
});

test('computeOpticalMetricsFromGrayscale rejects tiny low-resolution thumbnails', () => {
  const w = 160;
  const h = 120;
  const tiny = new Uint8Array(w * h).fill(230);
  for (let y = 10; y < h - 10; y += 8) {
    for (let x = 10; x < w - 10; x += 4) {
      tiny[y * w + x] = 20;
    }
  }
  const report = computeOpticalMetricsFromGrayscale(tiny, w, h);
  assert.equal(report.verdict, 'REJECT_RISK');
  assert.ok(report.issues.some((i) => /Low resolution thumbnail/i.test(i)));
});









