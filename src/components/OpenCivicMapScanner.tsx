import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BHUBANESWAR_OFFICE_CATEGORIES,
  BHUBANESWAR_OFFICES,
} from '../data/bhubaneswarOffices';
import { GENERATED_IMAGES, INDIA_CITY_PRESETS } from '../data/goveaseData';
import {
  BhubaneswarOfficeCategory,
  NavPath,
  SavedMapBookmark,
} from '../types';
import { formatDistanceMeters, haversineMeters } from '../utils/goveaseLogic';
import { searchOsmCivicAddress } from '../utils/publicApiClient';

export interface OpenCivicMapScannerProps {
  bookmarks: SavedMapBookmark[];
  pendingOfficeQuery?: { query: string; label: string } | null;
  onClearPendingOfficeQuery?: () => void;
  onSaveBookmark: (bookmark: SavedMapBookmark) => Promise<void>;
  onDeleteBookmark: (id: string) => Promise<void>;
  onNavigate: (path: NavPath) => void;
}

interface RadarOfficeItem {
  id: string;
  name: string;
  subtitle: string;
  address: string;
  categoryLabel: string;
  categoryKey: Exclude<BhubaneswarOfficeCategory, 'all'> | 'osm';
  lat: number;
  lng: number;
  distanceMeters: number;
  helpline?: string;
  officeWindowNote?: string;
  portalName?: string;
  portalUrl?: string;
  source: 'verified-directory' | 'osm-live';
}

const BBSR_COORDINATES: Record<string, { lat: number; lng: number }> = {
  'bbsr-tehsil': { lat: 20.2569, lng: 85.8436 },
  'bbsr-sub-collector': { lat: 20.2644, lng: 85.8431 },
  'khordha-collectorate': { lat: 20.1862, lng: 85.6223 },
  'bbsr-sub-registrar': { lat: 20.261, lng: 85.8442 },
  'bbsr-bmc': { lat: 20.2856, lng: 85.8458 },
  'bbsr-bda': { lat: 20.2738, lng: 85.8398 },
  'bbsr-mo-seba': { lat: 20.2961, lng: 85.8245 },
  'bbsr-lok-seva-bhawan': { lat: 20.2689, lng: 85.8321 },
  'bbsr-rto': { lat: 20.2995, lng: 85.8342 },
  'bbsr-police': { lat: 20.2932, lng: 85.8434 },
  'bbsr-passport': { lat: 20.2797, lng: 85.8141 },
  'bbsr-food-supplies': { lat: 20.2821, lng: 85.8415 },
  'bbsr-ssepd-health': { lat: 20.2584, lng: 85.8247 },
  'bbsr-utilities': { lat: 20.2904, lng: 85.8469 },
};

const RADIUS_OPTIONS = [
  { meters: 2500, label: '2.5 km' },
  { meters: 5000, label: '5 km' },
  { meters: 10000, label: '10 km' },
  { meters: 30000, label: 'All City (30 km)' },
];

function buildOsmEmbedUrl(lat: number, lng: number, zoomDelta: number): string {
  const safeDelta = Math.min(0.18, Math.max(0.004, zoomDelta));
  const left = (lng - safeDelta * 1.45).toFixed(5);
  const bottom = (lat - safeDelta).toFixed(5);
  const right = (lng + safeDelta * 1.45).toFixed(5);
  const top = (lat + safeDelta).toFixed(5);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${left}%2C${bottom}%2C${right}%2C${top}&layer=mapnik&marker=${lat.toFixed(5)}%2C${lng.toFixed(5)}`;
}

export const OpenCivicMapScanner: React.FC<OpenCivicMapScannerProps> = ({
  bookmarks,
  pendingOfficeQuery,
  onClearPendingOfficeQuery,
  onSaveBookmark,
  onDeleteBookmark,
  onNavigate,
}) => {
  const defaultCity = INDIA_CITY_PRESETS[0];
  const [selectedCityId, setSelectedCityId] = useState<string>(defaultCity.id);
  const [scanPoint, setScanPoint] = useState<{ lat: number; lng: number }>(defaultCity.center);
  const [radiusMeters, setRadiusMeters] = useState<number>(10000);
  const [activeCategory, setActiveCategory] = useState<BhubaneswarOfficeCategory>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [zoomDelta, setZoomDelta] = useState<number>(0.016);

  const [osmPlaces, setOsmPlaces] = useState<RadarOfficeItem[]>([]);
  const [isSearchingOsm, setIsSearchingOsm] = useState<boolean>(false);
  const [osmStatus, setOsmStatus] = useState<string | null>(null);
  const [osmError, setOsmError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [selectedOfficeId, setSelectedOfficeId] = useState<string>('bbsr-tehsil');
  const [savingId, setSavingId] = useState<string | null>(null);

  const activeCity = useMemo(
    () => INDIA_CITY_PRESETS.find((c) => c.id === selectedCityId) ?? defaultCity,
    [selectedCityId, defaultCity]
  );

  // Verified Bhubaneswar directory items with live Haversine distance from current scanPoint
  const bhubaneswarRadarItems = useMemo<RadarOfficeItem[]>(() => {
    return BHUBANESWAR_OFFICES.map((office) => {
      const coords = BBSR_COORDINATES[office.id] ?? { lat: 20.2961, lng: 85.8245 };
      const dist = Math.round(haversineMeters(scanPoint, coords));
      return {
        id: office.id,
        name: office.name,
        subtitle: office.department,
        address: office.zone,
        categoryLabel:
          BHUBANESWAR_OFFICE_CATEGORIES.find((c) => c.id === office.category)?.label ??
          'Govt Office',
        categoryKey: office.category,
        lat: coords.lat,
        lng: coords.lng,
        distanceMeters: dist,
        helpline: office.helpline,
        officeWindowNote: office.officeWindowNote,
        portalName: office.portalName,
        portalUrl: office.portalUrl,
        source: 'verified-directory' as const,
      };
    }).sort((a, b) => a.distanceMeters - b.distanceMeters);
  }, [scanPoint]);

  const displayedItems = useMemo<RadarOfficeItem[]>(() => {
    if (osmPlaces.length > 0) {
      return [...osmPlaces]
        .map((p) => ({
          ...p,
          distanceMeters: Math.round(haversineMeters(scanPoint, { lat: p.lat, lng: p.lng })),
        }))
        .sort((a, b) => a.distanceMeters - b.distanceMeters);
    }
    return bhubaneswarRadarItems.filter((item) => {
      const catOk = activeCategory === 'all' || item.categoryKey === activeCategory;
      const distOk = item.distanceMeters <= radiusMeters;
      return catOk && distOk;
    });
  }, [osmPlaces, bhubaneswarRadarItems, activeCategory, radiusMeters, scanPoint]);

  const selectedOffice = useMemo<RadarOfficeItem>(() => {
    const fromDisplayed = displayedItems.find((i) => i.id === selectedOfficeId);
    if (fromDisplayed) return fromDisplayed;
    const fromAllBbsr = bhubaneswarRadarItems.find((i) => i.id === selectedOfficeId);
    if (fromAllBbsr) return fromAllBbsr;
    return displayedItems[0] ?? bhubaneswarRadarItems[0];
  }, [displayedItems, bhubaneswarRadarItems, selectedOfficeId]);

  const runLiveOsmScan = useCallback(
    async (queryText: string, centerOverride?: { lat: number; lng: number }) => {
      const trimmed = queryText.trim();
      if (!trimmed) {
        setOsmPlaces([]);
        setOsmStatus(null);
        setOsmError(null);
        return;
      }

      // First check if query directly matches one of the verified Bhubaneswar offices
      const normalized = trimmed.toLowerCase();
      const localMatch = bhubaneswarRadarItems.find(
        (o) =>
          o.name.toLowerCase().includes(normalized) ||
          o.address.toLowerCase().includes(normalized) ||
          normalized.includes(o.id.replace('bbsr-', ''))
      );

      setIsSearchingOsm(true);
      setOsmError(null);
      setOsmStatus(null);

      try {
        const { data, latencyMs, source } = await searchOsmCivicAddress(trimmed);
        const refCenter = centerOverride ?? scanPoint;
        if (data.places && data.places.length > 0) {
          const mapped: RadarOfficeItem[] = data.places.map((p, idx) => {
            const parts = p.displayName.split(',');
            const shortTitle = parts[0]?.trim() || trimmed;
            const addr = parts.slice(1).join(',').trim() || p.displayName;
            return {
              id: `osm-${idx}-${p.lat.toFixed(4)}-${p.lng.toFixed(4)}`,
              name: shortTitle,
              subtitle: `${p.category || 'Civic'} · ${p.type || 'Location'} (OpenStreetMap India)`,
              address: addr,
              categoryLabel: 'Live OSM Pin',
              categoryKey: 'osm',
              lat: p.lat,
              lng: p.lng,
              distanceMeters: Math.round(haversineMeters(refCenter, { lat: p.lat, lng: p.lng })),
              source: 'osm-live',
            };
          });
          setOsmPlaces(mapped);
          setSelectedOfficeId(mapped[0].id);
          setZoomDelta(0.012);
          setOsmStatus(
            `Found ${mapped.length} live civic pin${mapped.length === 1 ? '' : 's'} via OpenStreetMap (${source}, ${latencyMs} ms).`
          );
        } else if (localMatch) {
          setOsmPlaces([]);
          setSelectedOfficeId(localMatch.id);
          setZoomDelta(0.012);
          setOsmStatus(`Pinned verified directory office: ${localMatch.name}.`);
        } else {
          setOsmPlaces([]);
          setOsmError(
            `No OpenStreetMap pins matched "${trimmed}". Try adding the city name (e.g., "Tehsil Office Bhopal" or "Collectorate Bhubaneswar").`
          );
        }
      } catch (err) {
        if (localMatch) {
          setOsmPlaces([]);
          setSelectedOfficeId(localMatch.id);
          setOsmStatus(`Pinned verified directory office: ${localMatch.name}.`);
        } else {
          setOsmError(
            err instanceof Error
              ? err.message
              : 'Live OpenStreetMap search failed. Showing verified directory offices.'
          );
        }
      } finally {
        setIsSearchingOsm(false);
      }
    },
    [bhubaneswarRadarItems, scanPoint]
  );

  // Consume deep-link queries sent from Bhubaneswar Offices Hub or Certificate Hub
  useEffect(() => {
    if (!pendingOfficeQuery) return;
    const q = pendingOfficeQuery.query;
    setSearchQuery(q);
    const lowerQ = q.toLowerCase();
    const matched = bhubaneswarRadarItems.find(
      (item) =>
        item.name.toLowerCase().includes(lowerQ) ||
        lowerQ.includes(item.name.split('(')[0].trim().toLowerCase()) ||
        item.address.toLowerCase().includes(lowerQ)
    );
    if (matched) {
      setOsmPlaces([]);
      setSelectedCityId('bhubaneswar');
      setScanPoint({ lat: matched.lat, lng: matched.lng });
      setRadiusMeters(30000);
      setActiveCategory('all');
      setSelectedOfficeId(matched.id);
      setZoomDelta(0.01);
      setOsmStatus(`Located verified office: ${matched.name}`);
    } else {
      void runLiveOsmScan(q);
    }
    onClearPendingOfficeQuery?.();
  }, [pendingOfficeQuery, bhubaneswarRadarItems, onClearPendingOfficeQuery, runLiveOsmScan]);

  const handleSelectCity = (cityId: string) => {
    const preset = INDIA_CITY_PRESETS.find((c) => c.id === cityId);
    if (!preset) return;
    setSelectedCityId(preset.id);
    setScanPoint(preset.center);
    setZoomDelta(0.02);
    setGpsStatus(null);
    if (preset.id === 'bhubaneswar') {
      setOsmPlaces([]);
      setSearchQuery('');
      setActiveCategory('all');
      setOsmStatus('Switched to verified Bhubaneswar 14-Office Civic Directory.');
      setSelectedOfficeId('bbsr-tehsil');
    } else {
      const cityQuery = `Collectorate ${preset.name}`;
      setSearchQuery(cityQuery);
      void runLiveOsmScan(cityQuery, preset.center);
    }
  };

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('GPS is unavailable in this browser. Pick a city preset or search directly.');
      return;
    }
    setGpsStatus('Acquiring GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setScanPoint(coords);
        setZoomDelta(0.014);
        setRadiusMeters(30000);
        setGpsStatus(
          `GPS locked (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}) · Distances recalculated.`
        );
      },
      () => {
        setGpsStatus('Location permission denied. Using selected city center.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSaveOfficeToVault = async (office: RadarOfficeItem) => {
    setSavingId(office.id);
    try {
      await onSaveBookmark({
        id: `bm-${Date.now()}`,
        placeId: office.id,
        userLabel: office.name,
        userNote: `${office.address}${office.helpline ? ` · Helpline: ${office.helpline}` : ''}`,
        savedAt: new Date().toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      });
    } finally {
      setSavingId(null);
    }
  };

  const mapLat = selectedOffice?.lat ?? scanPoint.lat;
  const mapLng = selectedOffice?.lng ?? scanPoint.lng;
  const mapEmbedUrl = useMemo(
    () => buildOsmEmbedUrl(mapLat, mapLng, zoomDelta),
    [mapLat, mapLng, zoomDelta]
  );

  const isSelectedBookmarked = bookmarks.some(
    (b) => b.placeId === selectedOffice?.id || b.userLabel === selectedOffice?.name
  );

  return (
    <div className="w-full pb-12" data-testid="open-civic-map-scanner">
      {/* Sovereign Obsidian Hero Header */}
      <section className="relative overflow-hidden bg-[#0C1424] text-white border-b border-white/10">
        <img
          src={GENERATED_IMAGES.civicMapAerial}
          alt="Civic radar backdrop of Indian government districts"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0C1424]/95 via-[#0C1424]/85 to-[#0C1424]/70" />
        <div className="relative z-10 max-w-[1320px] mx-auto px-margin-mobile lg:px-margin py-8 lg:py-10 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-xs font-bold text-emerald-200 uppercase tracking-wider">
                <span className="material-symbols-outlined text-[15px]">radar</span>
                <span>Live OpenStreetMap Civic Radar · Zero-Key Pan-India Scanner</span>
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-white">
                Live Government Office & Tehsil Map Scanner
              </h1>
              <p className="text-sm sm:text-base text-white/80 leading-relaxed">
                Locate verified Tehsils, Sub-Collector courts, BMC counters, Mo Seba Kendras, and
                any Indian civic office with live OpenStreetMap pinpointing, Haversine distance
                sorting, and one-tap directions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleUseMyGps}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]">my_location</span>
                <span>Use My GPS</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('bhubaneswar-offices')}
                className="px-4 py-2.5 rounded-xl bg-[#C26D1F] hover:bg-[#a95b17] text-white text-xs font-bold flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]">account_balance</span>
                <span>14 Bhubaneswar Offices</span>
              </button>
            </div>
          </div>

          {/* Search & City Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runLiveOsmScan(searchQuery);
              }}
              className="lg:col-span-6 flex items-center gap-2 bg-white/10 border border-white/20 rounded-xl p-1.5 backdrop-blur-md"
            >
              <span className="material-symbols-outlined text-[20px] text-white/70 pl-2">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder='Search any office in India (e.g. "Tehsil Office Bhopal", "BMC Satya Nagar")...'
                data-testid="osm-radar-search-input"
                className="flex-1 bg-transparent text-sm text-white placeholder:text-white/55 focus:outline-none px-1 py-1.5"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setOsmPlaces([]);
                    setOsmStatus(null);
                    setOsmError(null);
                  }}
                  className="px-2 py-1 text-xs text-white/70 hover:text-white cursor-pointer"
                  aria-label="Clear map search"
                >
                  ✕
                </button>
              )}
              <button
                type="submit"
                disabled={isSearchingOsm}
                data-testid="osm-radar-search-btn"
                className="px-4 py-2 rounded-lg bg-[#047857] hover:bg-[#065f46] text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]">
                  {isSearchingOsm ? 'progress_activity' : 'travel_explore'}
                </span>
                <span>{isSearchingOsm ? 'Scanning...' : 'Scan Map'}</span>
              </button>
            </form>

            <div className="lg:col-span-6 flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-white/10 border border-white/15 rounded-xl px-3 py-2">
                <span className="material-symbols-outlined text-[16px] text-amber-300">
                  location_city
                </span>
                <select
                  aria-label="Select Indian City"
                  value={selectedCityId}
                  onChange={(e) => handleSelectCity(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
                >
                  {INDIA_CITY_PRESETS.map((city) => (
                    <option key={city.id} value={city.id} className="text-slate-900">
                      {city.name}, {city.state}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 bg-white/10 border border-white/15 rounded-xl p-1">
                {RADIUS_OPTIONS.map((r) => (
                  <button
                    key={r.meters}
                    type="button"
                    onClick={() => {
                      setRadiusMeters(r.meters);
                      setOsmPlaces([]);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      radiusMeters === r.meters && osmPlaces.length === 0
                        ? 'bg-white text-[#0C1424]'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {gpsStatus && (
            <div className="text-xs text-emerald-200 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[15px]">gps_fixed</span>
              <span>{gpsStatus}</span>
            </div>
          )}
        </div>
      </section>

      {/* Main Content Grid */}
      <section className="max-w-[1320px] mx-auto px-margin-mobile lg:px-margin mt-6 space-y-5">
        {/* Category Filter Bar */}
        <div className="flex flex-wrap items-center gap-2">
          {BHUBANESWAR_OFFICE_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id && osmPlaces.length === 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setActiveCategory(cat.id);
                  setOsmPlaces([]);
                  setOsmError(null);
                  setSelectedCityId('bhubaneswar');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0C1424] text-white border-[#0C1424] shadow-sm'
                    : 'bg-surface-card text-primary border-border-subtle hover:border-[#C26D1F]/50'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {(osmStatus || osmError) && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
              osmError
                ? 'bg-error-container/30 border-error/30 text-error'
                : 'bg-emerald-subtle/50 border-emerald-active/25 text-emerald-active'
            }`}
            data-testid="osm-radar-status"
          >
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px]">
                {osmError ? 'warning' : 'verified'}
              </span>
              <span>{osmError ?? osmStatus}</span>
            </div>
            {osmPlaces.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOsmPlaces([]);
                  setOsmStatus(null);
                  setSearchQuery('');
                }}
                className="underline font-bold cursor-pointer shrink-0"
              >
                Back to Verified Directory
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 cols: Interactive OpenStreetMap Viewport + Selected Office Action Card */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-surface-card rounded-2xl border border-border-subtle shadow-lg overflow-hidden">
              <div className="px-4 py-3 bg-[#FAF8F4] border-b border-border-subtle flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-active shrink-0" />
                  <span className="text-xs font-bold text-primary truncate">
                    Pinned: {selectedOffice?.name ?? activeCity.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoomDelta((z) => Math.max(0.004, z * 0.65))}
                    className="px-2.5 py-1 rounded-lg bg-white border border-border-subtle text-xs font-bold text-primary hover:bg-surface-container-low cursor-pointer"
                    title="Zoom in map"
                  >
                    + Zoom
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomDelta((z) => Math.min(0.12, z * 1.45))}
                    className="px-2.5 py-1 rounded-lg bg-white border border-border-subtle text-xs font-bold text-primary hover:bg-surface-container-low cursor-pointer"
                    title="Zoom out map"
                  >
                    − Out
                  </button>
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${mapLat}&mlon=${mapLng}#map=16/${mapLat}/${mapLng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-[#0C1424] text-white text-xs font-bold hover:opacity-90"
                  >
                    Full Map ↗
                  </a>
                </div>
              </div>

              <div className="relative w-full h-[380px] sm:h-[430px] bg-slate-100">
                <iframe
                  title={`OpenStreetMap pin for ${selectedOffice?.name ?? activeCity.name}`}
                  src={mapEmbedUrl}
                  className="w-full h-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  data-testid="osm-interactive-iframe"
                />
              </div>

              {/* Selected Office Dossier Strip */}
              {selectedOffice && (
                <div
                  className="p-5 bg-surface-card border-t border-border-subtle space-y-3"
                  data-testid="selected-office-panel"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#C26D1F]">
                        <span>{selectedOffice.categoryLabel}</span>
                        <span>·</span>
                        <span className="font-mono">
                          {formatDistanceMeters(selectedOffice.distanceMeters)} away
                        </span>
                      </div>
                      <h2 className="font-serif text-xl font-semibold text-primary">
                        {selectedOffice.name}
                      </h2>
                      <p className="text-xs text-on-surface-variant">{selectedOffice.subtitle}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-surface-container-low text-[11px] font-mono text-primary font-semibold">
                      {selectedOffice.lat.toFixed(4)}°N, {selectedOffice.lng.toFixed(4)}°E
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-border-subtle">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                        Address / Zone
                      </span>
                      <span className="text-primary font-semibold">{selectedOffice.address}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-[#FAF8F4] border border-border-subtle">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                        Desk Hours & Helpline
                      </span>
                      <span className="text-primary font-semibold">
                        {selectedOffice.helpline
                          ? `Helpline ${selectedOffice.helpline}`
                          : 'Verified Public Civic Location'}
                        {selectedOffice.officeWindowNote
                          ? ` · ${selectedOffice.officeWindowNote}`
                          : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${selectedOffice.lat},${selectedOffice.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065f46] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
                    >
                      <span className="material-symbols-outlined text-[16px]">directions</span>
                      <span>Turn-by-Turn Directions ↗</span>
                    </a>
                    {selectedOffice.portalUrl && (
                      <a
                        href={selectedOffice.portalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-2.5 rounded-xl bg-[#0C1424] hover:bg-primary text-white text-xs font-bold flex items-center gap-1.5 transition-all"
                      >
                        <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                        <span>{selectedOffice.portalName || 'Official Portal'}</span>
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={savingId === selectedOffice.id || isSelectedBookmarked}
                      onClick={() => void handleSaveOfficeToVault(selectedOffice)}
                      className="px-4 py-2.5 rounded-xl bg-surface-container-low hover:bg-surface-container-high border border-border-subtle text-primary text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-65"
                    >
                      <span className="material-symbols-outlined text-[16px] text-[#C26D1F]">
                        {isSelectedBookmarked ? 'bookmark_added' : 'bookmark_add'}
                      </span>
                      <span>
                        {isSelectedBookmarked
                          ? 'Saved in Citizen Vault'
                          : savingId === selectedOffice.id
                            ? 'Saving...'
                            : 'Save Office to Vault'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right 5 cols: Ranked Nearby Offices List + Saved Vault Bookmarks */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-surface-card rounded-2xl border border-border-subtle shadow-lg overflow-hidden">
              <div className="px-4 py-3.5 bg-[#0C1424] text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-amber-300">
                    near_me
                  </span>
                  <span className="text-xs font-bold tracking-wide">
                    {osmPlaces.length > 0
                      ? `Live OSM Results (${displayedItems.length})`
                      : `Verified Civic Offices (${displayedItems.length})`}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-white/75">Sorted by Distance</span>
              </div>

              <div
                className="divide-y divide-border-subtle max-h-[480px] overflow-y-auto"
                data-testid="osm-radar-results-list"
              >
                {displayedItems.length === 0 ? (
                  <div className="p-6 text-center space-y-2.5">
                    <span className="material-symbols-outlined text-[32px] text-on-surface-variant">
                      radar
                    </span>
                    <p className="text-sm font-semibold text-primary">
                      No verified offices inside this radius
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      Expand the radar radius to 10 km or 30 km, or search any Indian city above.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRadiusMeters(30000)}
                      className="px-4 py-2 rounded-xl bg-[#0C1424] text-white text-xs font-bold cursor-pointer"
                    >
                      Show All City Offices
                    </button>
                  </div>
                ) : (
                  displayedItems.map((office, idx) => {
                    const isSelected = selectedOffice?.id === office.id;
                    return (
                      <button
                        key={office.id}
                        type="button"
                        onClick={() => {
                          setSelectedOfficeId(office.id);
                          setZoomDelta(0.01);
                        }}
                        className={`w-full text-left p-4 flex items-start gap-3 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#FAF8F4] border-l-4 border-l-[#C26D1F]'
                            : 'hover:bg-surface-container-low/60'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                            isSelected
                              ? 'bg-[#C26D1F] text-white'
                              : 'bg-[#0C1424] text-white'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-primary truncate">
                            {office.name}
                          </div>
                          <div className="text-xs text-on-surface-variant line-clamp-2 mt-0.5">
                            {office.address}
                          </div>
                          <div className="flex flex-wrap items-center gap-2.5 mt-1.5 text-[11px] font-semibold">
                            <span className="text-[#C26D1F] font-mono">
                              {formatDistanceMeters(office.distanceMeters)}
                            </span>
                            <span className="text-emerald-active">{office.categoryLabel}</span>
                            {office.helpline && (
                              <span className="text-on-surface-variant font-mono">
                                ☎ {office.helpline}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {bookmarks.length > 0 && (
              <div className="bg-surface-card rounded-2xl p-4 border border-border-subtle shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-label-md font-bold text-primary flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[17px] text-emerald-active">
                      bookmarks
                    </span>
                    Saved Offices ({bookmarks.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('citizen-vault')}
                    className="text-xs font-bold text-[#C26D1F] hover:underline cursor-pointer"
                  >
                    Open Vault
                  </button>
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-surface-container-low text-xs"
                    >
                      <span className="truncate font-semibold text-primary">{bm.userLabel}</span>
                      <button
                        type="button"
                        onClick={() => void onDeleteBookmark(bm.id)}
                        aria-label={`Remove ${bm.userLabel}`}
                        className="text-on-surface-variant hover:text-error cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">delete</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
