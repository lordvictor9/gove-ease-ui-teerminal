import {
  CivicWikiResult,
  FxRatesResult,
  IfscLookupResult,
  OsmAddressResult,
  PinCodeLookupResult,
  WeatherAqiResult,
} from '../types';
import { TtlResponseCache } from './adaptiveLearning';

export type ApiCallTelemetry = {
  source: 'client-cache' | 'server-cache' | 'live';
  latencyMs: number;
};

type TelemetryCallback = (telemetry: ApiCallTelemetry) => void;

const clientCache = new TtlResponseCache<unknown>(160);

async function fetchCachedJson<T extends { cached?: boolean }>(params: {
  cacheKey: string;
  url: string;
  ttlMs: number;
  onTelemetry?: TelemetryCallback;
}): Promise<{ data: T; source: ApiCallTelemetry['source']; latencyMs: number }> {
  const start = performance.now();
  const cached = clientCache.get(params.cacheKey) as T | undefined;
  if (cached) {
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    params.onTelemetry?.({ source: 'client-cache', latencyMs });
    return { data: { ...cached, cached: true }, source: 'client-cache', latencyMs };
  }

  const resp = await fetch(params.url);
  const body = (await resp.json().catch(() => ({}))) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(body.error || `Request failed (${resp.status}).`);
  }

  const latencyMs = Math.max(1, Math.round(performance.now() - start));
  const source: ApiCallTelemetry['source'] = body.cached ? 'server-cache' : 'live';
  clientCache.set(params.cacheKey, body, params.ttlMs);
  params.onTelemetry?.({ source, latencyMs });
  return { data: body, source, latencyMs };
}

export async function lookupIndiaPinCode(
  pin: string,
  onTelemetry?: TelemetryCallback
): Promise<{ data: PinCodeLookupResult; source: ApiCallTelemetry['source']; latencyMs: number }> {
  const clean = pin.trim();
  return fetchCachedJson<PinCodeLookupResult>({
    cacheKey: `pin:${clean}`,
    url: `/api/public/pincode/${encodeURIComponent(clean)}`,
    ttlMs: 30 * 60 * 1000,
    onTelemetry,
  });
}

export async function lookupBankIfsc(
  ifsc: string,
  onTelemetry?: TelemetryCallback
): Promise<{ data: IfscLookupResult; source: ApiCallTelemetry['source']; latencyMs: number }> {
  const clean = ifsc.trim().toUpperCase();
  return fetchCachedJson<IfscLookupResult>({
    cacheKey: `ifsc:${clean}`,
    url: `/api/public/ifsc/${encodeURIComponent(clean)}`,
    ttlMs: 60 * 60 * 1000,
    onTelemetry,
  });
}

export async function fetchLiveWeatherAqi(params: {
  lat: number;
  lng: number;
  city: string;
  onTelemetry?: TelemetryCallback;
}): Promise<{ data: WeatherAqiResult; source: ApiCallTelemetry['source']; latencyMs: number }> {
  const key = `weather:${params.lat.toFixed(4)}:${params.lng.toFixed(4)}`;
  const url = `/api/public/weather?lat=${encodeURIComponent(params.lat)}&lng=${encodeURIComponent(params.lng)}&city=${encodeURIComponent(params.city)}`;
  return fetchCachedJson<WeatherAqiResult>({
    cacheKey: key,
    url,
    ttlMs: 10 * 60 * 1000,
    onTelemetry: params.onTelemetry,
  });
}

export async function lookupCivicWiki(
  query: string,
  onTelemetry?: TelemetryCallback
): Promise<{ data: CivicWikiResult; source: ApiCallTelemetry['source']; latencyMs: number }> {
  const clean = query.trim();
  return fetchCachedJson<CivicWikiResult>({
    cacheKey: `wiki:${clean.toLowerCase()}`,
    url: `/api/public/civic-wiki?q=${encodeURIComponent(clean)}`,
    ttlMs: 30 * 60 * 1000,
    onTelemetry,
  });
}

export async function fetchLiveInrFxRates(
  amountInr: number,
  onTelemetry?: TelemetryCallback
): Promise<{ data: FxRatesResult; source: ApiCallTelemetry['source']; latencyMs: number }> {
  const safeAmt = Math.max(1, Math.round(amountInr));
  return fetchCachedJson<FxRatesResult>({
    cacheKey: `fx:${safeAmt}`,
    url: `/api/public/fx-inr?amount=${safeAmt}`,
    ttlMs: 30 * 60 * 1000,
    onTelemetry,
  });
}

export async function searchOsmCivicAddress(
  query: string,
  onTelemetry?: TelemetryCallback
): Promise<{ data: OsmAddressResult; source: ApiCallTelemetry['source']; latencyMs: number }> {
  const clean = query.trim();
  return fetchCachedJson<OsmAddressResult>({
    cacheKey: `osm:${clean.toLowerCase()}`,
    url: `/api/public/osm-address?q=${encodeURIComponent(clean)}`,
    ttlMs: 20 * 60 * 1000,
    onTelemetry,
  });
}

export function getClientCacheStats() {
  return clientCache.getStats();
}
