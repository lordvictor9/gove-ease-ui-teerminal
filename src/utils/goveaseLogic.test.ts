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
  CERT_LIST,
  CERTIFICATES,
  INITIAL_APPLICATIONS,
  INITIAL_VAULT_DOCS,
  OFFICERS,
  TEHSIL_ROOMS,
  WELFARE_SCHEMES,
  evaluateSmsCommand,
} from '../data/goveaseData';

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

