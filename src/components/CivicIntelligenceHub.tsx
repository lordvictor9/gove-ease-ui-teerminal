import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BHUBANESWAR_OFFICES } from '../data/bhubaneswarOffices';
import { CERT_LIST, CERTIFICATES, GENERATED_IMAGES } from '../data/goveaseData';
import {
  BhubaneswarOffice,
  CertId,
  CivicWikiResult,
  FxRatesResult,
  IfscLookupResult,
  NavPath,
  OsmAddressResult,
  PinCodeLookupResult,
  WeatherAqiResult,
} from '../types';
import {
  assessOfficeVisitWeather,
  CitizenLearningProfile,
  computeStatutorySlaDueDate,
  InferredCitizenIntelligence,
  LearningEvent,
} from '../utils/adaptiveLearning';
import {
  ApiCallTelemetry,
  fetchLiveInrFxRates,
  fetchLiveWeatherAqi,
  lookupBankIfsc,
  lookupCivicWiki,
  lookupIndiaPinCode,
  searchOsmCivicAddress,
} from '../utils/publicApiClient';

interface CivicIntelligenceHubProps {
  learningProfile: CitizenLearningProfile;
  intelligence: InferredCitizenIntelligence;
  selectedCertId: CertId;
  onRecordEvent: (event: LearningEvent) => void;
  onResetLearning: () => void;
  onSelectCertAndOpen: (certId: CertId) => void;
  onLocateQueryOnMap: (query: string, label: string) => void;
  onSelectOfficeAndOpen: (office: BhubaneswarOffice) => void;
  onNavigate: (path: NavPath) => void;
}

type WorkbenchToolId =
  | 'pincode'
  | 'ifsc'
  | 'wiki'
  | 'fx'
  | 'osm'
  | 'sla';

const WEATHER_CITIES = [
  { id: 'bhubaneswar', label: 'Bhubaneswar, Odisha', lat: 20.2961, lng: 85.8245 },
  { id: 'cuttack', label: 'Cuttack, Odisha', lat: 20.4625, lng: 85.883 },
  { id: 'puri', label: 'Puri, Odisha', lat: 19.8135, lng: 85.8312 },
  { id: 'bhopal', label: 'Bhopal, Madhya Pradesh', lat: 23.2599, lng: 77.4126 },
  { id: 'delhi', label: 'New Delhi, NCR', lat: 28.6139, lng: 77.209 },
  { id: 'bengaluru', label: 'Bengaluru, Karnataka', lat: 12.9716, lng: 77.5946 },
] as const;

const PIN_PRESETS = [
  { pin: '751001', label: '751001 · Bhubaneswar GPO' },
  { pin: '751024', label: '751024 · Patia / KIIT' },
  { pin: '751014', label: '751014 · BJB Nagar / Kalpana' },
  { pin: '751007', label: '751007 · Saheed Nagar' },
];

const IFSC_PRESETS = [
  { code: 'SBIN0000041', label: 'SBIN0000041 · SBI Bhubaneswar Main' },
  { code: 'HDFC0000122', label: 'HDFC0000122 · HDFC Janpath BBSR' },
  { code: 'ICIC0000061', label: 'ICIC0000061 · ICICI Bhubaneswar' },
];

const WIKI_PRESETS = [
  'Bhubaneswar Municipal Corporation',
  'DigiLocker',
  'Economically Weaker Section',
  'Right to Information Act, 2005',
  'Ayushman Bharat Yojana',
];

const OSM_PRESETS = [
  'Bhubaneswar Municipal Corporation',
  'Secretariat, Bhubaneswar',
  'Patia, Bhubaneswar',
  'Khandagiri, Bhubaneswar',
];

function parseSlaWorkingDays(slaLabel: string): number {
  const match = slaLabel.match(/\d+/);
  return match ? Math.max(1, Number(match[0])) : 7;
}

export const CivicIntelligenceHub: React.FC<CivicIntelligenceHubProps> = ({
  learningProfile,
  intelligence,
  selectedCertId,
  onRecordEvent,
  onResetLearning,
  onSelectCertAndOpen,
  onLocateQueryOnMap,
  onSelectOfficeAndOpen,
  onNavigate,
}) => {
  const [activeTool, setActiveTool] = useState<WorkbenchToolId>('pincode');

  // Telemetry callback automatically feeds real cache hits & latencies into the Self-Learning Engine
  const handleTelemetry = useCallback(
    (t: ApiCallTelemetry) => {
      onRecordEvent({
        type: 'api-call',
        source: t.source,
        latencyMs: t.latencyMs,
      });
    },
    [onRecordEvent]
  );

  // 1. Open-Meteo Live Weather & AQI State
  const [weatherCityId, setWeatherCityId] = useState<string>('bhubaneswar');
  const [weatherData, setWeatherData] = useState<WeatherAqiResult | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherMeta, setWeatherMeta] = useState<{
    source: string;
    latencyMs: number;
  } | null>(null);

  const loadWeather = useCallback(
    async (cityId: string) => {
      const city = WEATHER_CITIES.find((c) => c.id === cityId) ?? WEATHER_CITIES[0];
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const res = await fetchLiveWeatherAqi({
          lat: city.lat,
          lng: city.lng,
          city: city.label,
          onTelemetry: handleTelemetry,
        });
        setWeatherData(res.data);
        setWeatherMeta({ source: res.source, latencyMs: res.latencyMs });
      } catch (err) {
        setWeatherError(
          err instanceof Error ? err.message : 'Unable to fetch live weather right now.'
        );
      } finally {
        setWeatherLoading(false);
      }
    },
    [handleTelemetry]
  );

  useEffect(() => {
    void loadWeather(weatherCityId);
  }, [weatherCityId, loadWeather]);

  const weatherAdvisory = useMemo(() => {
    if (!weatherData) return null;
    return assessOfficeVisitWeather({
      temperatureC: weatherData.temperatureC,
      rainProbabilityPercent: weatherData.rainProbabilityPercent,
      usAqi: weatherData.usAqi,
    });
  }, [weatherData]);

  // 2. India Post PIN Code Verifier State
  const [pinInput, setPinInput] = useState(
    learningProfile.learnedLocation?.pinCode ?? '751001'
  );
  const [pinLoading, setPinLoading] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinResult, setPinResult] = useState<PinCodeLookupResult | null>(null);
  const [pinMeta, setPinMeta] = useState<{ source: string; latencyMs: number } | null>(
    null
  );

  const runPinLookup = useCallback(
    async (pinValue: string) => {
      const clean = pinValue.trim();
      setPinInput(clean);
      setPinLoading(true);
      setPinError(null);
      try {
        const res = await lookupIndiaPinCode(clean, handleTelemetry);
        setPinResult(res.data);
        setPinMeta({ source: res.source, latencyMs: res.latencyMs });
        const firstPo = res.data.postOffices[0];
        if (firstPo) {
          onRecordEvent({
            type: 'learn-location',
            location: {
              pinCode: res.data.pinCode,
              postOffice: firstPo.name,
              district: firstPo.district,
              state: firstPo.state,
            },
          });
        }
      } catch (err) {
        setPinResult(null);
        setPinError(err instanceof Error ? err.message : 'PIN lookup failed.');
      } finally {
        setPinLoading(false);
      }
    },
    [handleTelemetry, onRecordEvent]
  );

  // 3. Razorpay Bank IFSC & DBT Verifier State
  const [ifscInput, setIfscInput] = useState(
    learningProfile.learnedBank?.ifsc ?? 'SBIN0000041'
  );
  const [ifscLoading, setIfscLoading] = useState(false);
  const [ifscError, setIfscError] = useState<string | null>(null);
  const [ifscResult, setIfscResult] = useState<IfscLookupResult | null>(null);
  const [ifscMeta, setIfscMeta] = useState<{ source: string; latencyMs: number } | null>(
    null
  );

  const runIfscLookup = useCallback(
    async (codeValue: string) => {
      const clean = codeValue.trim().toUpperCase();
      setIfscInput(clean);
      setIfscLoading(true);
      setIfscError(null);
      try {
        const res = await lookupBankIfsc(clean, handleTelemetry);
        setIfscResult(res.data);
        setIfscMeta({ source: res.source, latencyMs: res.latencyMs });
        onRecordEvent({
          type: 'learn-bank',
          bank: {
            ifsc: res.data.ifsc,
            bank: res.data.bank,
            branch: res.data.branch,
            city: res.data.city || res.data.district,
            upiReady: res.data.upi,
          },
        });
      } catch (err) {
        setIfscResult(null);
        setIfscError(err instanceof Error ? err.message : 'IFSC verification failed.');
      } finally {
        setIfscLoading(false);
      }
    },
    [handleTelemetry, onRecordEvent]
  );

  // 4. Wikimedia Civic Knowledge Explorer State
  const [wikiInput, setWikiInput] = useState('Bhubaneswar Municipal Corporation');
  const [wikiLoading, setWikiLoading] = useState(false);
  const [wikiError, setWikiError] = useState<string | null>(null);
  const [wikiResult, setWikiResult] = useState<CivicWikiResult | null>(null);
  const [wikiMeta, setWikiMeta] = useState<{ source: string; latencyMs: number } | null>(
    null
  );

  const runWikiLookup = useCallback(
    async (topic: string) => {
      const clean = topic.trim();
      setWikiInput(clean);
      setWikiLoading(true);
      setWikiError(null);
      try {
        const res = await lookupCivicWiki(clean, handleTelemetry);
        setWikiResult(res.data);
        setWikiMeta({ source: res.source, latencyMs: res.latencyMs });
        onRecordEvent({ type: 'learn-wiki', topic: res.data.title });
      } catch (err) {
        setWikiResult(null);
        setWikiError(err instanceof Error ? err.message : 'Knowledge lookup failed.');
      } finally {
        setWikiLoading(false);
      }
    },
    [handleTelemetry, onRecordEvent]
  );

  // 5. Frankfurter Live INR Currency Exchange State
  const [fxAmountInr, setFxAmountInr] = useState<number>(800000);
  const [fxLoading, setFxLoading] = useState(false);
  const [fxError, setFxError] = useState<string | null>(null);
  const [fxResult, setFxResult] = useState<FxRatesResult | null>(null);
  const [fxMeta, setFxMeta] = useState<{ source: string; latencyMs: number } | null>(null);

  const runFxLookup = useCallback(
    async (amount: number) => {
      setFxAmountInr(amount);
      setFxLoading(true);
      setFxError(null);
      try {
        const res = await fetchLiveInrFxRates(amount, handleTelemetry);
        setFxResult(res.data);
        setFxMeta({ source: res.source, latencyMs: res.latencyMs });
      } catch (err) {
        setFxError(err instanceof Error ? err.message : 'FX rate lookup failed.');
      } finally {
        setFxLoading(false);
      }
    },
    [handleTelemetry]
  );

  // 6. OpenStreetMap Nominatim Civic Address Lookup State
  const [osmInput, setOsmInput] = useState('Bhubaneswar Municipal Corporation');
  const [osmLoading, setOsmLoading] = useState(false);
  const [osmError, setOsmError] = useState<string | null>(null);
  const [osmResult, setOsmResult] = useState<OsmAddressResult | null>(null);
  const [osmMeta, setOsmMeta] = useState<{ source: string; latencyMs: number } | null>(
    null
  );

  const runOsmLookup = useCallback(
    async (q: string) => {
      const clean = q.trim();
      setOsmInput(clean);
      setOsmLoading(true);
      setOsmError(null);
      try {
        const res = await searchOsmCivicAddress(clean, handleTelemetry);
        setOsmResult(res.data);
        setOsmMeta({ source: res.source, latencyMs: res.latencyMs });
      } catch (err) {
        setOsmResult(null);
        setOsmError(err instanceof Error ? err.message : 'Address lookup failed.');
      } finally {
        setOsmLoading(false);
      }
    },
    [handleTelemetry]
  );

  // 7. Statutory SLA Working-Day Deadline Calculator State
  const [slaCertId, setSlaCertId] = useState<CertId>(selectedCertId);
  const [slaStartDateStr, setSlaStartDateStr] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );

  const slaResult = useMemo(() => {
    const cert = CERTIFICATES[slaCertId];
    const days = parseSlaWorkingDays(cert.slaDays);
    const parsed = new Date(`${slaStartDateStr}T00:00:00Z`);
    const safeStart = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    return {
      cert,
      workingDays: days,
      deadline: computeStatutorySlaDueDate(safeStart, days),
    };
  }, [slaCertId, slaStartDateStr]);

  // Pre-load FX when switching to FX tab and Wiki when switching to Wiki tab if empty
  useEffect(() => {
    if (activeTool === 'fx' && !fxResult && !fxLoading) {
      void runFxLookup(fxAmountInr);
    }
    if (activeTool === 'wiki' && !wikiResult && !wikiLoading) {
      void runWikiLookup(wikiInput);
    }
    if (activeTool === 'osm' && !osmResult && !osmLoading) {
      void runOsmLookup(osmInput);
    }
  }, [
    activeTool,
    fxResult,
    fxLoading,
    fxAmountInr,
    runFxLookup,
    wikiResult,
    wikiLoading,
    wikiInput,
    runWikiLookup,
    osmResult,
    osmLoading,
    osmInput,
    runOsmLookup,
  ]);

  const matchingBbsrOffices = useMemo(() => {
    if (!pinResult) return BHUBANESWAR_OFFICES.slice(0, 3);
    const isOdisha =
      pinResult.state.toLowerCase().includes('odisha') ||
      pinResult.district.toLowerCase().includes('khord');
    if (!isOdisha) return BHUBANESWAR_OFFICES.slice(0, 2);
    const poText = pinResult.postOffices
      .map((p) => `${p.name} ${p.block}`)
      .join(' ')
      .toLowerCase();
    const preferred = BHUBANESWAR_OFFICES.filter((o) => {
      if (poText.includes('patia') && o.id === 'bbsr-rto') return true;
      if (poText.includes('saheed') && o.id === 'bbsr-bmc') return true;
      return o.id === 'bbsr-tehsil' || o.id === 'bbsr-bmc' || o.id === 'bbsr-mo-seba';
    });
    return preferred.slice(0, 3);
  }, [pinResult]);

  const toolTabs: ReadonlyArray<{
    id: WorkbenchToolId;
    label: string;
    apiName: string;
    icon: string;
  }> = [
    { id: 'pincode', label: 'PIN Jurisdiction', apiName: 'India Post API', icon: 'local_post_office' },
    { id: 'ifsc', label: 'Bank IFSC & DBT', apiName: 'Razorpay IFSC API', icon: 'account_balance' },
    { id: 'wiki', label: 'Civic Knowledge', apiName: 'Wikimedia REST API', icon: 'menu_book' },
    { id: 'fx', label: 'INR & Scholarship FX', apiName: 'Frankfurter FX API', icon: 'currency_exchange' },
    { id: 'osm', label: 'Ward Geocoder', apiName: 'OpenStreetMap API', icon: 'pin_drop' },
    { id: 'sla', label: 'SLA Legal Due Date', apiName: 'ORTPSA Working Days', icon: 'event_available' },
  ];

  const sourceLabel = (meta: { source: string; latencyMs: number } | null) => {
    if (!meta) return null;
    const label =
      meta.source === 'client-cache'
        ? 'Instant Client Cache'
        : meta.source === 'server-cache'
          ? 'Fast Server Cache'
          : 'Live Upstream Fetch';
    return `${label} · ${meta.latencyMs} ms`;
  };

  return (
    <div className="w-full bg-surface">
      {/* =====================================================================
          HERO: SELF-LEARNING ENGINE + LIVE OPEN-METEO WEATHER & AQI ADVISOR
      ====================================================================== */}
      <section className="relative w-full bg-ashoka-navy text-white overflow-hidden">
        <img
          src={GENERATED_IMAGES.bgDigitalIndiaDesk}
          alt="GovEase Smart Public APIs and Self-Learning Civic Intelligence Workspace"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-ashoka-navy/95 via-ashoka-navy/90 to-royal-indigo/85 pointer-events-none" />

        <div className="relative z-10 max-w-[1280px] mx-auto px-margin-mobile lg:px-margin py-8 lg:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
            {/* Left 7 Cols: Adaptive Self-Learning Overview */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-marigold-gold">
                  <span>Adaptive Citizen Intelligence</span>
                  <span className="text-white/35" aria-hidden="true">·</span>
                  <span className="text-white/85">6 Live Free Public APIs</span>
                  <span className="text-white/35" aria-hidden="true">·</span>
                  <span className="text-emerald-subtle">Two-Tier TTL Caching</span>
                </div>
                <h1 className="font-display-lg text-[28px] sm:text-[38px] leading-[1.12] font-bold text-white text-balance">
                  Self-Learning Civic Engine &amp; Live Public APIs
                </h1>
                <p className="text-body-sm sm:text-body-md text-white/85 max-w-2xl leading-relaxed">
                  GovEase automatically learns from your certificate checks, Bhubaneswar office visits, PIN code, and bank lookups to personalize shortcuts and ground the AI Copilot—backed by six free, real-time internet APIs with fast caching.
                </p>
              </div>

              {/* Real Observed Learning & Efficiency Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/15">
                <div className="bg-white/8 rounded-xl p-3 border border-white/12">
                  <div className="text-[11px] text-white/70">Learning Status</div>
                  <div className="text-sm font-bold text-white mt-0.5 truncate">
                    {intelligence.learningStage}
                  </div>
                </div>
                <div className="bg-white/8 rounded-xl p-3 border border-white/12">
                  <div className="text-[11px] text-white/70">Signals Learned</div>
                  <div className="text-base font-bold text-marigold-gold mt-0.5 tabular-nums">
                    {intelligence.signalsObserved}
                  </div>
                </div>
                <div className="bg-white/8 rounded-xl p-3 border border-white/12">
                  <div className="text-[11px] text-white/70">Cache Efficiency</div>
                  <div className="text-base font-bold text-emerald-subtle mt-0.5 tabular-nums">
                    {learningProfile.apiEfficiency.requestCount > 0
                      ? `${intelligence.cacheHitRatePercent}% hits`
                      : 'Ready'}
                  </div>
                </div>
                <div className="bg-white/8 rounded-xl p-3 border border-white/12">
                  <div className="text-[11px] text-white/70">Avg API Speed</div>
                  <div className="text-base font-bold text-white mt-0.5 tabular-nums">
                    {learningProfile.apiEfficiency.requestCount > 0
                      ? `${intelligence.avgApiLatencyMs} ms`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* Right 5 Cols: Live Open-Meteo Weather & Air Quality Office-Visit Card */}
            <div className="lg:col-span-5 bg-surface-card text-on-surface rounded-2xl p-5 border border-white/25 shadow-xl flex flex-col justify-between gap-4">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-border-subtle">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-on-surface-variant">
                    Open-Meteo Weather &amp; Air Quality API
                  </div>
                  <h2 className="text-title-md font-bold text-primary leading-snug">
                    Live Office Visit Conditions
                  </h2>
                </div>
                <select
                  aria-label="Select city for live weather and AQI"
                  value={weatherCityId}
                  onChange={(e) => setWeatherCityId(e.target.value)}
                  className="h-9 px-2.5 rounded-lg bg-surface-container-low border border-border-subtle text-xs font-semibold text-primary focus:outline-none focus:ring-2 focus:ring-royal-indigo/30 cursor-pointer"
                >
                  {WEATHER_CITIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label.split(',')[0]}
                    </option>
                  ))}
                </select>
              </div>

              {weatherLoading && !weatherData && (
                <div className="py-6 space-y-2.5 animate-pulse">
                  <div className="h-8 bg-surface-container-low rounded-lg w-1/2" />
                  <div className="h-4 bg-surface-container-low rounded w-3/4" />
                  <div className="h-14 bg-surface-container-low rounded-xl w-full" />
                </div>
              )}

              {weatherError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-error-container/50 text-error text-xs font-medium flex items-center justify-between gap-2"
                >
                  <span>{weatherError}</span>
                  <button
                    type="button"
                    onClick={() => void loadWeather(weatherCityId)}
                    className="px-2.5 py-1 rounded-lg bg-error text-white font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              {weatherData && weatherAdvisory && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-surface-container-low">
                      <span className="text-[11px] text-on-surface-variant block">Temp</span>
                      <span className="text-xl font-bold text-primary tabular-nums">
                        {weatherData.temperatureC}°C
                      </span>
                      <span className="text-[11px] text-on-surface-variant block truncate">
                        {weatherData.weatherLabel}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-surface-container-low">
                      <span className="text-[11px] text-on-surface-variant block">Rain / Hum</span>
                      <span className="text-xl font-bold text-royal-indigo tabular-nums">
                        {weatherData.rainProbabilityPercent}%
                      </span>
                      <span className="text-[11px] text-on-surface-variant block tabular-nums">
                        RH {weatherData.humidityPercent}%
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-surface-container-low">
                      <span className="text-[11px] text-on-surface-variant block">US AQI</span>
                      <span
                        className={`text-xl font-bold tabular-nums ${
                          weatherData.usAqi <= 50
                            ? 'text-emerald-active'
                            : weatherData.usAqi <= 100
                              ? 'text-secondary'
                              : 'text-error'
                        }`}
                      >
                        {weatherData.usAqi}
                      </span>
                      <span className="text-[11px] text-on-surface-variant block truncate">
                        {weatherAdvisory.aqiCategory}
                      </span>
                    </div>
                  </div>

                  <div
                    className={`p-3 rounded-xl border text-xs space-y-1 ${
                      weatherAdvisory.level === 'ideal'
                        ? 'bg-emerald-subtle/50 border-emerald-active/25 text-primary'
                        : weatherAdvisory.level === 'caution'
                          ? 'bg-saffron-subtle/60 border-marigold-gold/40 text-primary'
                          : 'bg-error-container/40 border-error/25 text-primary'
                    }`}
                  >
                    <div className="font-bold">{weatherAdvisory.headline}</div>
                    <p className="text-on-surface-variant leading-relaxed">
                      {weatherAdvisory.recommendation}
                    </p>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                    <span className="tabular-nums">
                      PM2.5: {weatherData.pm25} µg/m³ · Wind: {weatherData.windKmh} km/h
                    </span>
                    {weatherMeta && (
                      <span className="font-mono tabular-nums text-emerald-active font-semibold">
                        {sourceLabel(weatherMeta)}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          MAIN WORKSPACE: SELF-LEARNING MEMORY + 6-API LIVE WORKBENCH
      ====================================================================== */}
      <section className="max-w-[1280px] mx-auto px-margin-mobile lg:px-margin py-8 space-y-8">
        {/* SECTION A: TRANSPARENT SELF-LEARNING MEMORY INSPECTOR */}
        <div
          data-testid="self-learning-panel"
          className="bg-surface-card rounded-2xl border border-border-subtle p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border-subtle">
            <div>
              <div className="text-xs font-semibold text-peacock-teal">
                Automatic On-Device Adaptation · Grounded into AI Copilot
              </div>
              <h2 className="text-headline-sm font-bold text-primary mt-0.5">
                What GovEase Has Learned From Your Data
              </h2>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('ai-civic-copilot')}
                className="px-3.5 py-2 rounded-lg bg-ashoka-navy hover:bg-primary text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                Use Memory in AI Copilot
              </button>
              <button
                type="button"
                onClick={onResetLearning}
                className="px-3.5 py-2 rounded-lg bg-surface-container-low hover:bg-error-container/50 text-on-surface-variant hover:text-error border border-border-subtle text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                Reset Learned Memory
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Inferred Track & Learned Facts */}
            <div className="lg:col-span-5 space-y-3">
              <div className="p-4 rounded-xl bg-surface-container-low/70 border border-border-subtle space-y-1.5">
                <div className="text-xs text-on-surface-variant">Inferred Citizen Track</div>
                <div className="text-title-md font-bold text-primary">
                  {intelligence.personaLabel}
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  {intelligence.personaExplanation}
                </p>
              </div>

              <div className="divide-y divide-border-subtle border border-border-subtle rounded-xl bg-surface text-xs">
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-on-surface-variant">Learned Jurisdiction</span>
                  <span
                    data-testid="learned-jurisdiction-value"
                    className="font-semibold text-primary text-right"
                  >
                    {learningProfile.learnedLocation
                      ? `${learningProfile.learnedLocation.pinCode} · ${learningProfile.learnedLocation.district}, ${learningProfile.learnedLocation.state}`
                      : 'Not verified yet (use PIN tool below)'}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-on-surface-variant">Verified DBT Bank</span>
                  <span
                    data-testid="learned-bank-value"
                    className="font-semibold text-primary text-right"
                  >
                    {learningProfile.learnedBank
                      ? `${learningProfile.learnedBank.bank} (${learningProfile.learnedBank.ifsc})`
                      : 'Not verified yet (use IFSC tool below)'}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-on-surface-variant">API Cache Breakdown</span>
                  <span className="font-mono font-semibold text-emerald-active tabular-nums text-right">
                    {learningProfile.apiEfficiency.clientCacheHits} client ·{' '}
                    {learningProfile.apiEfficiency.serverCacheHits} server ·{' '}
                    {learningProfile.apiEfficiency.liveFetches} live
                  </span>
                </div>
              </div>
            </div>

            {/* Auto-Prioritized Certificates & Adaptive Recommendations */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-primary">
                    Auto-Ranked Quick-Start Certificates
                  </span>
                  <span className="text-on-surface-variant">
                    Re-orders dynamically as you explore
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {intelligence.personalizedQuickStartIds.map((cid, idx) => {
                    const c = CERTIFICATES[cid];
                    const score = learningProfile.certAffinities[cid] ?? 0;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => onSelectCertAndOpen(cid)}
                        className="px-3 py-2 rounded-lg bg-surface-container-low hover:bg-ashoka-navy hover:text-white border border-border-subtle text-xs font-semibold text-primary flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <span className="font-mono text-[11px] opacity-65 tabular-nums">
                          #{idx + 1}
                        </span>
                        <span>{c.shortName}</span>
                        {score > 0 && (
                          <span className="text-[11px] opacity-75 tabular-nums">
                            ({score}pt)
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {intelligence.adaptiveSuggestions.map((sug, i) => (
                  <div
                    key={i}
                    className="p-3.5 rounded-xl bg-surface border border-border-subtle flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-primary">{sug.title}</div>
                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        {sug.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (sug.certId) {
                          onSelectCertAndOpen(sug.certId);
                        } else if (sug.targetPath && sug.targetPath !== 'civic-intelligence-hub') {
                          onNavigate(sug.targetPath);
                        } else if (sug.actionLabel.toLowerCase().includes('ifsc')) {
                          setActiveTool('ifsc');
                        } else if (
                          sug.title.toLowerCase().includes('sla') ||
                          sug.detail.toLowerCase().includes('sla')
                        ) {
                          setActiveTool('sla');
                        } else {
                          setActiveTool('pincode');
                        }
                      }}
                      className="text-xs font-bold text-royal-indigo hover:text-ashoka-navy inline-flex items-center gap-1 self-start cursor-pointer"
                    >
                      <span>
                        {sug.targetPath === 'civic-intelligence-hub' &&
                        sug.title.toLowerCase().includes('sla')
                          ? 'Calculate SLA Deadline'
                          : sug.actionLabel}
                      </span>
                      <span className="material-symbols-outlined text-[15px]">
                        arrow_forward
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION B: 6 FREE PUBLIC INTERNET APIs WORKBENCH */}
        <div className="space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-secondary">
                Zero-Key Open Civic Infrastructure · Cached Server &amp; Browser Proxies
              </div>
              <h2 className="text-headline-md font-bold text-primary mt-0.5">
                Live Free Internet APIs Workbench
              </h2>
            </div>
            <div className="text-xs text-on-surface-variant">
              Every verified lookup is cached for instant repeats and feeds your adaptive profile.
            </div>
          </div>

          {/* Clean Segmented API Tool Switcher */}
          <div
            role="tablist"
            aria-label="Free Public API Tools"
            className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-surface-container-low border border-border-subtle"
          >
            {toolTabs.map((tab) => {
              const active = activeTool === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setActiveTool(tab.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-ashoka-navy text-white shadow-sm'
                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-card'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TOOL 1: INDIA POST LIVE PIN CODE & JURISDICTION VERIFIER */}
          {activeTool === 'pincode' && (
            <div className="bg-surface-card rounded-2xl border border-border-subtle p-5 sm:p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-title-lg font-bold text-primary">
                    India Post PIN Code &amp; Revenue Jurisdiction Verifier
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Fetches live Post Offices, Block, Division, and District from India Post API and links your jurisdiction to Bhubaneswar offices.
                  </p>
                </div>
                {pinMeta && (
                  <span className="text-xs font-mono font-semibold text-emerald-active tabular-nums whitespace-nowrap">
                    {sourceLabel(pinMeta)}
                  </span>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runPinLookup(pinInput);
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <label htmlFor="pin-code-input" className="sr-only">
                  6-digit Indian PIN code
                </label>
                <input
                  id="pin-code-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit PIN (e.g. 751024)"
                  className="flex-1 h-11 px-4 rounded-xl bg-surface-container-low border border-border-subtle text-sm font-mono font-semibold text-primary focus:outline-none focus:ring-2 focus:ring-royal-indigo/30"
                />
                <button
                  type="submit"
                  disabled={pinLoading}
                  className="h-11 px-5 rounded-xl bg-ashoka-navy hover:bg-primary disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {pinLoading ? 'Verifying PIN...' : 'Verify PIN Live'}
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-on-surface-variant font-medium">Bhubaneswar presets:</span>
                {PIN_PRESETS.map((p) => (
                  <button
                    key={p.pin}
                    type="button"
                    onClick={() => void runPinLookup(p.pin)}
                    className="px-3 py-1.5 rounded-lg bg-surface-container-low hover:bg-ashoka-navy hover:text-white text-primary font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {pinError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-error-container/50 text-error text-xs font-semibold"
                >
                  {pinError}
                </div>
              )}

              {pinResult && (
                <div className="space-y-4 pt-2 border-t border-border-subtle">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="font-bold text-primary">
                      PIN {pinResult.pinCode} · {pinResult.district}, {pinResult.state} ({pinResult.count} post offices found)
                    </div>
                    <div className="text-emerald-active font-semibold">
                      Saved automatically to Learned Memory
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-border-subtle rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-container-low text-on-surface-variant">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Post Office</th>
                          <th className="py-2.5 px-3 font-semibold">Type</th>
                          <th className="py-2.5 px-3 font-semibold">Block / Taluk</th>
                          <th className="py-2.5 px-3 font-semibold">Division</th>
                          <th className="py-2.5 px-3 font-semibold">Delivery</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle">
                        {pinResult.postOffices.map((po, i) => (
                          <tr key={`${po.name}-${i}`} className="hover:bg-surface-container-low/40">
                            <td className="py-2.5 px-3 font-semibold text-primary">{po.name}</td>
                            <td className="py-2.5 px-3 text-on-surface-variant">{po.branchType}</td>
                            <td className="py-2.5 px-3 text-on-surface-variant">{po.block}</td>
                            <td className="py-2.5 px-3 text-on-surface-variant">{po.division}</td>
                            <td className="py-2.5 px-3 font-medium text-emerald-active">
                              {po.deliveryStatus}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-primary">
                      Recommended Linked Bhubaneswar Offices for this Jurisdiction
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {matchingBbsrOffices.map((off) => (
                        <div
                          key={off.id}
                          className="p-3.5 rounded-xl bg-surface-container-low/60 border border-border-subtle flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-bold text-primary">{off.shortName}</div>
                            <div className="text-[11px] text-on-surface-variant mt-0.5">
                              {off.zone} · Helpline {off.helpline}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectOfficeAndOpen(off)}
                            className="text-xs font-bold text-royal-indigo hover:underline self-start cursor-pointer"
                          >
                            Link &amp; Open Office →
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TOOL 2: BANK IFSC & DBT PAYOUT VERIFIER */}
          {activeTool === 'ifsc' && (
            <div className="bg-surface-card rounded-2xl border border-border-subtle p-5 sm:p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-title-lg font-bold text-primary">
                    Bank IFSC &amp; Scholarship DBT Readiness Verifier
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Verify your RBI branch details and UPI / NEFT / RTGS / IMPS Direct Benefit Transfer support before applying for scholarships, PM-KISAN, or pensions.
                  </p>
                </div>
                {ifscMeta && (
                  <span className="text-xs font-mono font-semibold text-emerald-active tabular-nums whitespace-nowrap">
                    {sourceLabel(ifscMeta)}
                  </span>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runIfscLookup(ifscInput);
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <label htmlFor="ifsc-code-input" className="sr-only">
                  11-character Indian Bank IFSC code
                </label>
                <input
                  id="ifsc-code-input"
                  type="text"
                  maxLength={11}
                  value={ifscInput}
                  onChange={(e) =>
                    setIfscInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))
                  }
                  placeholder="Enter 11-char IFSC (e.g. SBIN0000041)"
                  className="flex-1 h-11 px-4 rounded-xl bg-surface-container-low border border-border-subtle text-sm font-mono font-semibold text-primary uppercase focus:outline-none focus:ring-2 focus:ring-royal-indigo/30"
                />
                <button
                  type="submit"
                  disabled={ifscLoading}
                  className="h-11 px-5 rounded-xl bg-ashoka-navy hover:bg-primary disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {ifscLoading ? 'Checking RBI Directory...' : 'Verify IFSC Live'}
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-on-surface-variant font-medium">Bhubaneswar branches:</span>
                {IFSC_PRESETS.map((p) => (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => void runIfscLookup(p.code)}
                    className="px-3 py-1.5 rounded-lg bg-surface-container-low hover:bg-ashoka-navy hover:text-white text-primary font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {ifscError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-error-container/50 text-error text-xs font-semibold"
                >
                  {ifscError}
                </div>
              )}

              {ifscResult && (
                <div className="p-5 rounded-xl bg-surface-container-low/60 border border-border-subtle space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono font-bold text-royal-indigo">
                        {ifscResult.ifsc} · MICR {ifscResult.micr}
                      </div>
                      <h4 className="text-title-md font-bold text-primary mt-0.5">
                        {ifscResult.bank} — {ifscResult.branch}
                      </h4>
                      <p className="text-xs text-on-surface-variant mt-1">
                        {ifscResult.address}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-emerald-active">
                      Saved to Learned Memory
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    {[
                      { label: 'UPI Enabled', ok: ifscResult.upi },
                      { label: 'NEFT Transfer', ok: ifscResult.neft },
                      { label: 'RTGS Enabled', ok: ifscResult.rtgs },
                      { label: 'IMPS Instant', ok: ifscResult.imps },
                    ].map((rail) => (
                      <div
                        key={rail.label}
                        className="p-3 rounded-lg bg-surface-card border border-border-subtle flex items-center justify-between"
                      >
                        <span className="font-medium text-primary">{rail.label}</span>
                        <span
                          className={`font-bold ${
                            rail.ok ? 'text-emerald-active' : 'text-error'
                          }`}
                        >
                          {rail.ok ? 'Supported' : 'No'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TOOL 3: WIKIMEDIA LIVE CIVIC & LEGAL KNOWLEDGE EXPLORER */}
          {activeTool === 'wiki' && (
            <div className="bg-surface-card rounded-2xl border border-border-subtle p-5 sm:p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-title-lg font-bold text-primary">
                    Live Civic Acts, Schemes &amp; Institutions Knowledge API
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Instant verified encyclopedic briefings on Indian statutory acts, Bhubaneswar institutions, and national digital schemes via Wikimedia REST API.
                  </p>
                </div>
                {wikiMeta && (
                  <span className="text-xs font-mono font-semibold text-emerald-active tabular-nums whitespace-nowrap">
                    {sourceLabel(wikiMeta)}
                  </span>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runWikiLookup(wikiInput);
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <label htmlFor="wiki-topic-input" className="sr-only">
                  Search Indian civic act, government scheme, or Bhubaneswar institution
                </label>
                <input
                  id="wiki-topic-input"
                  type="text"
                  value={wikiInput}
                  onChange={(e) => setWikiInput(e.target.value)}
                  placeholder="Search DigiLocker, EWS, RTI Act, Bhubaneswar Municipal Corporation..."
                  className="flex-1 h-11 px-4 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-primary focus:outline-none focus:ring-2 focus:ring-royal-indigo/30"
                />
                <button
                  type="submit"
                  disabled={wikiLoading}
                  className="h-11 px-5 rounded-xl bg-ashoka-navy hover:bg-primary disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {wikiLoading ? 'Searching...' : 'Fetch Live Briefing'}
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-on-surface-variant font-medium">Popular civic topics:</span>
                {WIKI_PRESETS.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => void runWikiLookup(topic)}
                    className="px-3 py-1.5 rounded-lg bg-surface-container-low hover:bg-ashoka-navy hover:text-white text-primary font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {topic}
                  </button>
                ))}
              </div>

              {wikiError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-error-container/50 text-error text-xs font-semibold"
                >
                  {wikiError}
                </div>
              )}

              {wikiResult && (
                <div className="p-5 rounded-xl bg-surface-container-low/60 border border-border-subtle space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-on-surface-variant">
                        {wikiResult.description} · {wikiResult.source}
                      </div>
                      <h4 className="text-title-lg font-bold text-primary">
                        {wikiResult.title}
                      </h4>
                    </div>
                    <a
                      href={wikiResult.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-royal-indigo hover:underline whitespace-nowrap shrink-0"
                    >
                      Read Full Source Article ↗
                    </a>
                  </div>

                  <p className="text-body-sm text-on-surface leading-relaxed">
                    {wikiResult.extract}
                  </p>

                  {wikiResult.relatedTitles.length > 0 && (
                    <div className="pt-2 border-t border-border-subtle flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-on-surface-variant font-medium">Related:</span>
                      {wikiResult.relatedTitles.map((rel) => (
                        <button
                          key={rel}
                          type="button"
                          onClick={() => void runWikiLookup(rel)}
                          className="text-royal-indigo hover:underline font-semibold cursor-pointer"
                        >
                          {rel}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TOOL 4: FRANKFURTER LIVE INR EXCHANGE RATES (OVERSEAS SCHOLARSHIPS / NRI) */}
          {activeTool === 'fx' && (
            <div className="bg-surface-card rounded-2xl border border-border-subtle p-5 sm:p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-title-lg font-bold text-primary">
                    Live INR Currency Reference (EWS / Overseas Scholarship / Passport)
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Convert Indian family income thresholds (₹8,00,000 EWS/OBC-NCL limit) or scholarship grants using live ECB reference rates from Frankfurter API.
                  </p>
                </div>
                {fxMeta && (
                  <span className="text-xs font-mono font-semibold text-emerald-active tabular-nums whitespace-nowrap">
                    {sourceLabel(fxMeta)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {[
                  { amount: 800000, label: '₹8,00,000 (EWS / OBC-NCL Cap)' },
                  { amount: 250000, label: '₹2,50,000 (Post-Matric Scholarship)' },
                  { amount: 500000, label: '₹5,00,000 (Ayushman Health Cover)' },
                  { amount: 1500, label: '₹1,500 (Normal Passport Fee)' },
                ].map((preset) => (
                  <button
                    key={preset.amount}
                    type="button"
                    onClick={() => void runFxLookup(preset.amount)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      fxAmountInr === preset.amount
                        ? 'bg-ashoka-navy text-white'
                        : 'bg-surface-container-low hover:bg-surface-container text-primary'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {fxError && (
                <div role="alert" className="p-3.5 rounded-xl bg-error-container/50 text-error text-xs font-semibold">
                  {fxError}
                </div>
              )}

              {fxLoading && !fxResult && (
                <div className="h-24 rounded-xl bg-surface-container-low animate-pulse" />
              )}

              {fxResult && (
                <div className="space-y-3">
                  <div className="text-xs text-on-surface-variant tabular-nums">
                    Converting <strong className="text-primary">₹{fxResult.amountInr.toLocaleString('en-IN')}</strong> · Reference Date: {fxResult.date} ({fxResult.source})
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {fxResult.converted.map((row) => (
                      <div
                        key={row.currency}
                        className="p-4 rounded-xl bg-surface-container-low/70 border border-border-subtle space-y-1"
                      >
                        <div className="text-xs font-bold text-royal-indigo">{row.currency}</div>
                        <div className="text-lg font-bold text-primary tabular-nums">
                          {row.amount.toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </div>
                        <div className="text-[11px] font-mono text-on-surface-variant tabular-nums">
                          1 INR = {row.rate.toFixed(4)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TOOL 5: OPENSTREETMAP NOMINATIM WARD & CIVIC ADDRESS GEOCODER */}
          {activeTool === 'osm' && (
            <div className="bg-surface-card rounded-2xl border border-border-subtle p-5 sm:p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-title-lg font-bold text-primary">
                    OpenStreetMap Civic Ward &amp; Address Geocoder
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Resolve Bhubaneswar civic landmarks, wards, and Tehsil addresses via free OpenStreetMap Nominatim API and jump straight to live Google Maps scanning.
                  </p>
                </div>
                {osmMeta && (
                  <span className="text-xs font-mono font-semibold text-emerald-active tabular-nums whitespace-nowrap">
                    {sourceLabel(osmMeta)}
                  </span>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runOsmLookup(osmInput);
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <label htmlFor="osm-address-input" className="sr-only">
                  Search Bhubaneswar locality or government office address
                </label>
                <input
                  id="osm-address-input"
                  type="text"
                  value={osmInput}
                  onChange={(e) => setOsmInput(e.target.value)}
                  placeholder="Enter locality or landmark in Bhubaneswar..."
                  className="flex-1 h-11 px-4 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-primary focus:outline-none focus:ring-2 focus:ring-royal-indigo/30"
                />
                <button
                  type="submit"
                  disabled={osmLoading}
                  className="h-11 px-5 rounded-xl bg-ashoka-navy hover:bg-primary disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {osmLoading ? 'Resolving...' : 'Resolve Address'}
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-on-surface-variant font-medium">Quick Bhubaneswar landmarks:</span>
                {OSM_PRESETS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void runOsmLookup(q)}
                    className="px-3 py-1.5 rounded-lg bg-surface-container-low hover:bg-ashoka-navy hover:text-white text-primary font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {osmError && (
                <div role="alert" className="p-3.5 rounded-xl bg-error-container/50 text-error text-xs font-semibold">
                  {osmError}
                </div>
              )}

              {osmResult && (
                <div className="divide-y divide-border-subtle border border-border-subtle rounded-xl overflow-hidden">
                  {osmResult.places.length === 0 ? (
                    <div className="p-4 text-xs text-on-surface-variant">
                      No matching OpenStreetMap location found. Try a broader Bhubaneswar landmark name.
                    </div>
                  ) : (
                    osmResult.places.map((p, idx) => (
                      <div
                        key={`${p.lat}-${p.lng}-${idx}`}
                        className="p-4 bg-surface hover:bg-surface-container-low/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="text-xs font-bold text-primary leading-snug">
                            {p.displayName}
                          </div>
                          <div className="text-[11px] font-mono text-on-surface-variant tabular-nums">
                            {p.category} / {p.type} · Lat {p.lat.toFixed(4)}, Lng {p.lng.toFixed(4)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onLocateQueryOnMap(
                              osmResult.query,
                              p.displayName.split(',')[0]
                            )
                          }
                          className="px-3.5 py-2 rounded-lg bg-emerald-subtle text-emerald-active hover:bg-emerald-active hover:text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                        >
                          Scan on Live Map →
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* TOOL 6: STATUTORY SLA WORKING-DAY LEGAL DEADLINE CALCULATOR */}
          {activeTool === 'sla' && (
            <div className="bg-surface-card rounded-2xl border border-border-subtle p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="text-title-lg font-bold text-primary">
                  Statutory SLA Legal Due-Date Calculator (ORTPSA / Lok Seva Guarantee)
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Computes the exact legally guaranteed certificate delivery date by automatically excluding Sundays, 2nd &amp; 4th Saturdays, and Indian/Odisha Gazetted Holidays.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="sla-cert-select" className="text-xs font-semibold text-primary block">
                    Certificate Service
                  </label>
                  <select
                    id="sla-cert-select"
                    value={slaCertId}
                    onChange={(e) => setSlaCertId(e.target.value as CertId)}
                    className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm font-semibold text-primary"
                  >
                    {CERT_LIST.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortName} ({c.slaDays})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="sla-date-input" className="text-xs font-semibold text-primary block">
                    Application Submission Date
                  </label>
                  <input
                    id="sla-date-input"
                    type="date"
                    value={slaStartDateStr}
                    onChange={(e) => setSlaStartDateStr(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm font-mono font-semibold text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-5 rounded-xl bg-surface-container-low/70 border border-border-subtle">
                <div>
                  <div className="text-xs text-on-surface-variant">Guaranteed Legal Delivery Date</div>
                  <div className="text-headline-sm font-bold text-emerald-active mt-1 tabular-nums">
                    {slaResult.deadline.dueDateLabel}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-on-surface-variant">Statutory Window</div>
                  <div className="text-title-md font-bold text-primary mt-1 tabular-nums">
                    {slaResult.deadline.workingDaysCounted} Working Days
                  </div>
                  <div className="text-xs text-on-surface-variant tabular-nums">
                    Skipped {slaResult.deadline.skippedNonWorkingDays} non-working days
                  </div>
                </div>
                <div>
                  <div className="text-xs text-on-surface-variant">If Delayed Beyond Date</div>
                  <div className="text-xs font-semibold text-secondary mt-1 leading-relaxed">
                    File First Appeal under ORTPSA / Lok Seva Guarantee (₹250/day officer accountability).
                  </div>
                </div>
              </div>

              {slaResult.deadline.skippedHolidays.length > 0 && (
                <div className="text-xs text-on-surface-variant">
                  Gazetted holidays excluded in this period:{' '}
                  <strong className="text-primary">
                    {slaResult.deadline.skippedHolidays.join(', ')}
                  </strong>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
