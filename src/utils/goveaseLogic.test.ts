import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGrievanceLetter,
  computeFairBudget,
  computeReadiness,
  evaluateEligibility,
  filterCertificates,
  formatBytes,
  formatDistanceMeters,
  haversineMeters,
  runUniversalSearch,
} from './goveaseLogic';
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





