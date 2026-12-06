import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { BHUBANESWAR_OFFICES } from '../data/bhubaneswarOffices';
import { GENERATED_IMAGES, INDIA_CITY_PRESETS } from '../data/goveaseData';
import { NavPath, SavedMapBookmark } from '../types';
import { formatDistanceMeters, haversineMeters } from '../utils/goveaseLogic';

interface LiveMapsScannerProps {
  bookmarks: SavedMapBookmark[];
  focusedPlaceId: string | null;
  onClearFocusedPlaceId: () => void;
  pendingOfficeQuery?: { query: string; label: string } | null;
  onClearPendingOfficeQuery?: () => void;
  onSaveBookmark: (bookmark: SavedMapBookmark) => Promise<void>;
  onDeleteBookmark: (id: string) => Promise<void>;
  onNavigate: (path: NavPath) => void;
}

interface ScannedPlace {
  id: string;
  name: string;
  address: string;
  location: { lat: number; lng: number };
  rating?: number | null;
  userRatingCount?: number | null;
  categoryLabel: string;
  googleMapsURI?: string | null;
  phone?: string | null;
  openNow?: boolean | null;
  distanceMeters: number;
}

interface RadarCategory {
  id: string;
  label: string;
  icon: string;
  mode: 'text' | 'nearby';
  textQuery: string;
  primaryTypes: string[];
  pinBg: string;
  pinBorder: string;
  badgeClass: string;
}

const RADAR_CATEGORIES: RadarCategory[] = [
  {
    id: 'tehsil',
    label: 'Tehsil & Collectorate',
    icon: 'account_balance',
    mode: 'text',
    textQuery: 'Tehsil Office OR SDM Office OR Collectorate',
    primaryTypes: ['local_government_office', 'city_hall'],
    pinBg: '#0A2540',
    pinBorder: '#FFFFFF',
    badgeClass: 'bg-ashoka-navy/10 text-ashoka-navy',
  },
  {
    id: 'csc',
    label: 'Lok Seva / CSC / e-Mitra',
    icon: 'support_agent',
    mode: 'text',
    textQuery: 'Lok Seva Kendra OR Common Service Centre OR Jan Seva Kendra',
    primaryTypes: ['local_government_office'],
    pinBg: '#E65100',
    pinBorder: '#FFFFFF',
    badgeClass: 'bg-saffron-subtle text-saffron-accent',
  },
  {
    id: 'gov-nearby',
    label: 'All Govt Offices (Nearby)',
    icon: 'corporate_fare',
    mode: 'nearby',
    textQuery: 'Government Office',
    primaryTypes: ['local_government_office', 'city_hall', 'courthouse'],
    pinBg: '#3730A3',
    pinBorder: '#FFFFFF',
    badgeClass: 'bg-royal-indigo/10 text-royal-indigo',
  },
  {
    id: 'post-aadhaar',
    label: 'Post Office & Aadhaar',
    icon: 'local_post_office',
    mode: 'nearby',
    textQuery: 'India Post Office Aadhaar',
    primaryTypes: ['post_office'],
    pinBg: '#0F766E',
    pinBorder: '#FFFFFF',
    badgeClass: 'bg-peacock-teal/10 text-peacock-teal',
  },
  {
    id: 'bank-stamp',
    label: 'Banks & e-Stamp',
    icon: 'savings',
    mode: 'nearby',
    textQuery: 'State Bank of India OR e-Stamp',
    primaryTypes: ['bank'],
    pinBg: '#1B5E20',
    pinBorder: '#FFFFFF',
    badgeClass: 'bg-emerald-subtle text-emerald-active',
  },
  {
    id: 'hospital-udid',
    label: 'District Hospital / UDID',
    icon: 'local_hospital',
    mode: 'nearby',
    textQuery: 'Government District Hospital',
    primaryTypes: ['hospital'],
    pinBg: '#7E22CE',
    pinBorder: '#FFFFFF',
    badgeClass: 'bg-lotus-plum/10 text-lotus-plum',
  },
];

const RADIUS_OPTIONS = [
  { meters: 1500, label: '1.5 km' },
  { meters: 3500, label: '3.5 km' },
  { meters: 7000, label: '7 km' },
  { meters: 12000, label: '12 km' },
];

type MapTypeId = 'roadmap' | 'satellite' | 'hybrid' | 'terrain';

function detectQuotaError(err: unknown): boolean {
  const msg = String(err ?? '').toUpperCase();
  return (
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVERQUOTAMAPERROR') ||
    msg.includes('QUOTA') ||
    msg.includes('429')
  );
}

interface ScannerInnerProps {
  bookmarks: SavedMapBookmark[];
  focusedPlaceId: string | null;
  onClearFocusedPlaceId: () => void;
  pendingOfficeQuery?: { query: string; label: string } | null;
  onClearPendingOfficeQuery?: () => void;
  onSaveBookmark: (bookmark: SavedMapBookmark) => Promise<void>;
  onDeleteBookmark: (id: string) => Promise<void>;
  onNavigate: (path: NavPath) => void;
}

const LiveMapsScannerInner: React.FC<ScannerInnerProps> = ({
  bookmarks,
  focusedPlaceId,
  onClearFocusedPlaceId,
  pendingOfficeQuery,
  onClearPendingOfficeQuery,
  onSaveBookmark,
  onDeleteBookmark,
  onNavigate,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const mapsLib = useMapsLibrary('maps');

  const [selectedCityId, setSelectedCityId] = useState<string>('bhubaneswar');
  const [scanPoint, setScanPoint] = useState<{ lat: number; lng: number }>(
    INDIA_CITY_PRESETS[0].center
  );
  const [radiusMeters, setRadiusMeters] = useState<number>(3500);
  const [activeCategoryId, setActiveCategoryId] = useState<string>('tehsil');
  const [mapTypeId, setMapTypeId] = useState<MapTypeId>('roadmap');
  const [customQuery, setCustomQuery] = useState<string>('');
  const [travelMode, setTravelMode] = useState<'DRIVING' | 'WALKING'>('DRIVING');

  const [places, setPlaces] = useState<ScannedPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<ScannedPlace | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanTimestamp, setScanTimestamp] = useState<string>('');
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  // Route summary state
  const [routeSummary, setRouteSummary] = useState<{
    placeName: string;
    distanceText: string;
    durationText: string;
    mode: 'DRIVING' | 'WALKING';
  } | null>(null);
  const [isRouting, setIsRouting] = useState<boolean>(false);

  // Bookmark composer state
  const [bookmarkNote, setBookmarkNote] = useState<string>('');
  const [bookmarkFeedback, setBookmarkFeedback] = useState<string | null>(null);

  // Imperative overlay refs (never leak or trigger loops)
  const circleRef = useRef<google.maps.Circle | null>(null);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const autocompleteHostRef = useRef<HTMLDivElement | null>(null);
  const scanRequestIdRef = useRef<number>(0);

  const activeCategory = useMemo(
    () => RADAR_CATEGORIES.find((c) => c.id === activeCategoryId) ?? RADAR_CATEGORIES[0],
    [activeCategoryId]
  );

  const clearRoutePolylines = useCallback(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    setRouteSummary(null);
  }, []);

  // Draw / update radar circle imperatively
  useEffect(() => {
    if (!map || !mapsLib) return;
    if (!circleRef.current) {
      circleRef.current = new mapsLib.Circle({
        map,
        center: scanPoint,
        radius: radiusMeters,
        strokeColor: '#E65100',
        strokeOpacity: 0.85,
        strokeWeight: 2,
        fillColor: '#E65100',
        fillOpacity: 0.1,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter(scanPoint);
      circleRef.current.setRadius(radiusMeters);
      circleRef.current.setMap(map);
    }
    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
      }
    };
  }, [map, mapsLib, scanPoint.lat, scanPoint.lng, radiusMeters]);

  // Cleanup polylines on unmount
  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  const executeLiveScan = useCallback(
    async (
      center: { lat: number; lng: number },
      radius: number,
      category: RadarCategory,
      overrideText?: string
    ) => {
      if (!placesLib) return;
      const reqId = ++scanRequestIdRef.current;
      setIsScanning(true);
      setScanError(null);
      clearRoutePolylines();

      try {
        const fields = [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'rating',
          'userRatingCount',
          'primaryTypeDisplayName',
          'googleMapsURI',
          'nationalPhoneNumber',
        ];

        const queryText = (overrideText ?? '').trim();
        let rawPlaces: google.maps.places.Place[] = [];

        if (queryText.length > 0 || category.mode === 'text') {
          const textToSearch = queryText.length > 0 ? queryText : category.textQuery;
          const res = await placesLib.Place.searchByText({
            textQuery: textToSearch,
            fields,
            locationBias: {
              center,
              radius,
            },
            maxResultCount: 16,
            language: 'en',
            region: 'IN',
          });
          rawPlaces = res.places ?? [];
        } else {
          const res = await placesLib.Place.searchNearby({
            fields,
            locationRestriction: {
              center,
              radius,
            },
            includedPrimaryTypes: category.primaryTypes,
            maxResultCount: 16,
            language: 'en',
            region: 'IN',
          });
          rawPlaces = res.places ?? [];
        }

        if (reqId !== scanRequestIdRef.current) return;

        const mapped: ScannedPlace[] = rawPlaces
          .filter((p) => p.location != null)
          .map((p) => {
            const loc = {
              lat: p.location!.lat(),
              lng: p.location!.lng(),
            };
            return {
              id: p.id || `${loc.lat.toFixed(5)},${loc.lng.toFixed(5)}`,
              name: p.displayName || 'Civic Service Center',
              address: p.formattedAddress || 'Address available on Google Maps',
              location: loc,
              rating: p.rating ?? null,
              userRatingCount: p.userRatingCount ?? null,
              categoryLabel: p.primaryTypeDisplayName || category.label,
              googleMapsURI: p.googleMapsURI ?? null,
              phone: p.nationalPhoneNumber ?? null,
              distanceMeters: haversineMeters(center, loc),
            };
          })
          .sort((a, b) => a.distanceMeters - b.distanceMeters);

        setPlaces(mapped);
        setSelectedPlace(mapped[0] ?? null);
        setScanTimestamp(
          new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
      } catch (err) {
        if (reqId !== scanRequestIdRef.current) return;
        if (detectQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setScanError(
            'Daily Google Maps demo quota reached. Switch to your own Google Cloud API key to continue live scanning.'
          );
        } else {
          setScanError(
            'Live Places scan could not complete for this coordinate. Click another area or expand the radar radius.'
          );
        }
        setPlaces([]);
      } finally {
        if (reqId === scanRequestIdRef.current) {
          setIsScanning(false);
        }
      }
    },
    [placesLib, clearRoutePolylines]
  );

  // Trigger scan whenever scanPoint, radius, or category changes once placesLib loads
  useEffect(() => {
    if (!placesLib || pendingOfficeQuery) return;
    void executeLiveScan(scanPoint, radiusMeters, activeCategory, customQuery);
    // Primitive dependencies only; customQuery is triggered explicitly via form submit or category change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placesLib, scanPoint.lat, scanPoint.lng, radiusMeters, activeCategoryId]);

  // Execute live Bhubaneswar office search when routed from Bhubaneswar Offices Hub or Certificate Hub
  useEffect(() => {
    if (!placesLib || !pendingOfficeQuery) return;
    const bbsr = INDIA_CITY_PRESETS[0];
    setSelectedCityId(bbsr.id);
    setScanPoint(bbsr.center);
    setRadiusMeters(12000);
    setCustomQuery(pendingOfficeQuery.query);
    map?.panTo(bbsr.center);
    map?.setZoom(12);
    void executeLiveScan(bbsr.center, 12000, activeCategory, pendingOfficeQuery.query);
    onClearPendingOfficeQuery?.();
  }, [placesLib, pendingOfficeQuery, map, activeCategory, executeLiveScan, onClearPendingOfficeQuery]);

  // Mount new PlaceAutocompleteElement imperatively (CF8 compliant)
  useEffect(() => {
    if (!placesLib || !autocompleteHostRef.current) return;
    const host = autocompleteHostRef.current;
    host.innerHTML = '';

    const PlaceAutocompleteCtor = (
      placesLib as unknown as {
        PlaceAutocompleteElement?: new (opts?: Record<string, unknown>) => HTMLElement;
      }
    ).PlaceAutocompleteElement;

    if (!PlaceAutocompleteCtor) return;

    const autocompleteEl = new PlaceAutocompleteCtor({
      includedRegionCodes: ['in'],
    });
    autocompleteEl.style.width = '100%';
    autocompleteEl.style.display = 'block';
    host.appendChild(autocompleteEl);

    const handleSelect = async (event: Event) => {
      try {
        const ev = event as unknown as {
          placePrediction?: { toPlace: () => google.maps.places.Place };
          place?: google.maps.places.Place;
        };
        const placeObj = ev.placePrediction?.toPlace
          ? ev.placePrediction.toPlace()
          : ev.place;
        if (!placeObj) return;
        await placeObj.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'id'],
        });
        if (placeObj.location) {
          const nextCenter = {
            lat: placeObj.location.lat(),
            lng: placeObj.location.lng(),
          };
          setScanPoint(nextCenter);
          map?.panTo(nextCenter);
          map?.setZoom(14);
        }
      } catch (err) {
        if (detectQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      }
    };

    autocompleteEl.addEventListener('gmp-select', handleSelect);
    autocompleteEl.addEventListener('gmp-placeselect', handleSelect);

    return () => {
      autocompleteEl.removeEventListener('gmp-select', handleSelect);
      autocompleteEl.removeEventListener('gmp-placeselect', handleSelect);
      host.innerHTML = '';
    };
  }, [placesLib, map]);

  // Focus a saved bookmark placeId live from Places API (New) when navigated from Citizen Vault
  useEffect(() => {
    if (!focusedPlaceId || !placesLib) return;
    let cancelled = false;
    const loadSavedPlace = async () => {
      try {
        const placeObj = new placesLib.Place({ id: focusedPlaceId });
        await placeObj.fetchFields({
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'rating',
            'userRatingCount',
            'primaryTypeDisplayName',
            'googleMapsURI',
            'nationalPhoneNumber',
          ],
        });
        if (cancelled || !placeObj.location) return;
        const loc = { lat: placeObj.location.lat(), lng: placeObj.location.lng() };
        const hydrated: ScannedPlace = {
          id: placeObj.id || focusedPlaceId,
          name: placeObj.displayName || 'Bookmarked Civic Office',
          address: placeObj.formattedAddress || 'India',
          location: loc,
          rating: placeObj.rating ?? null,
          userRatingCount: placeObj.userRatingCount ?? null,
          categoryLabel: placeObj.primaryTypeDisplayName || 'Saved Location',
          googleMapsURI: placeObj.googleMapsURI ?? null,
          phone: placeObj.nationalPhoneNumber ?? null,
          distanceMeters: 0,
        };
        setScanPoint(loc);
        map?.panTo(loc);
        map?.setZoom(15);
        setSelectedPlace(hydrated);
        onClearFocusedPlaceId();
      } catch (err) {
        if (detectQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onClearFocusedPlaceId();
      }
    };
    void loadSavedPlace();
    return () => {
      cancelled = true;
    };
  }, [focusedPlaceId, placesLib, map, onClearFocusedPlaceId]);

  const handleCitySelect = (cityId: string) => {
    const city = INDIA_CITY_PRESETS.find((c) => c.id === cityId);
    if (!city) return;
    setSelectedCityId(city.id);
    setCustomQuery('');
    setScanPoint(city.center);
    map?.panTo(city.center);
    map?.setZoom(13);
  };

  const handleUseMyGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('Browser GPS unavailable on this device.');
      return;
    }
    setGpsStatus('Requesting GPS lock...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setSelectedCityId('gps');
        setScanPoint(coords);
        map?.panTo(coords);
        map?.setZoom(14);
        setGpsStatus(
          `Locked (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
        );
      },
      () => {
        setGpsStatus('GPS permission denied — click any point on the map instead.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleComputeRoute = async (
    target: ScannedPlace,
    modeOverride?: 'DRIVING' | 'WALKING'
  ) => {
    if (!routesLib || !map) return;
    const mode = modeOverride ?? travelMode;
    setIsRouting(true);
    clearRoutePolylines();

    try {
      const RouteCtor = (
        routesLib as unknown as {
          Route: {
            computeRoutes: (req: Record<string, unknown>) => Promise<{
              routes?: Array<{
                distanceMeters?: number;
                durationMillis?: number;
                viewport?: google.maps.LatLngBounds;
                createPolylines: (
                  opts?: Record<string, unknown>
                ) => google.maps.Polyline[];
              }>;
            }>;
          };
        }
      ).Route;

      const result = await RouteCtor.computeRoutes({
        origin: scanPoint,
        destination: target.location,
        travelMode: mode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });

      const primary = result.routes?.[0];
      if (!primary) {
        setScanError('No direct route returned between scan origin and this office.');
        return;
      }

      const lines = primary.createPolylines({
        polylineOptions: {
          strokeColor: mode === 'WALKING' ? '#1B5E20' : '#E65100',
          strokeOpacity: 0.92,
          strokeWeight: 5,
        },
      });
      lines.forEach((line) => line.setMap(map));
      polylinesRef.current = lines;

      if (primary.viewport) {
        map.fitBounds(primary.viewport, 60);
      }

      const distText = formatDistanceMeters(
        primary.distanceMeters ?? target.distanceMeters
      );
      const mins = Math.max(
        1,
        Math.round((primary.durationMillis ?? 0) / 60000)
      );
      setRouteSummary({
        placeName: target.name,
        distanceText: distText,
        durationText: `${mins} min`,
        mode,
      });
    } catch (err) {
      if (detectQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setScanError('Live route computation unavailable for this pair.');
    } finally {
      setIsRouting(false);
    }
  };

  const handleBookmarkSelected = async (place: ScannedPlace) => {
    const label = bookmarkNote.trim()
      ? `${place.name} — ${bookmarkNote.trim()}`
      : place.name;
    const entry: SavedMapBookmark = {
      id: `bm-${Date.now()}`,
      placeId: place.id,
      userLabel: label,
      userNote: bookmarkNote.trim() || `Saved from ${activeCategory.label} radar`,
      savedAt: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    };
    await onSaveBookmark(entry);
    setBookmarkNote('');
    setBookmarkFeedback(`Saved Place ID to Citizen Vault`);
    window.setTimeout(() => setBookmarkFeedback(null), 3000);
  };

  const handleCustomSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeLiveScan(scanPoint, radiusMeters, activeCategory, customQuery);
  };

  return (
    <div className="flex flex-col w-full">
      {/* Architectural Aerial Hero Strip */}
      <section className="relative overflow-hidden bg-gradient-to-r from-ashoka-navy via-royal-indigo to-peacock-teal text-white">
        <img
          src={GENERATED_IMAGES.civicMapAerial}
          alt="Aerial view of Indian district administrative complex"
          className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity pointer-events-none"
        />
        <div className="relative max-w-[1280px] mx-auto px-margin-mobile lg:px-margin py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm text-xs font-bold tracking-wider uppercase mb-2.5 border border-white/20">
              <span className="w-2 h-2 rounded-full bg-marigold-gold animate-pulse" />
              Live Google Maps Civic Radar • Point &amp; Click Scanner
            </div>
            <h1 className="text-headline-lg font-headline-lg text-white leading-tight">
              Real-Time Civic Office Scanner &amp; Route Planner
            </h1>
            <p className="text-body-md text-white/85 mt-1.5">
              Click anywhere on the interactive map to drop a live radar pin and scan real
              Tehsil courts, Lok Seva Kendras, India Post Aadhaar centers, e-Stamp banks, and
              District Hospitals with live Routes API navigation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleUseMyGps}
              className="px-4 py-2.5 rounded-xl bg-saffron-accent hover:bg-secondary text-white font-semibold text-label-md flex items-center gap-2 shadow-lg transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">my_location</span>
              Scan Near My GPS
            </button>
            <button
              type="button"
              onClick={() => onNavigate('bhubaneswar-offices')}
              className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-label-md border border-white/25 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">account_balance</span>
              Bhubaneswar Offices (14)
            </button>
          </div>
        </div>
      </section>

      {/* Main Radar Workspace */}
      <section className="max-w-[1280px] mx-auto w-full px-margin-mobile lg:px-margin py-6 space-y-5">
        {/* Top Control Ribbon: City Switcher + PlaceAutocomplete + Custom Radar Query */}
        <div className="bg-surface-card rounded-2xl p-4 sm:p-5 border border-border-subtle shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-label-sm uppercase tracking-wider text-on-surface-variant font-bold mr-1">
                Jump to City:
              </span>
              {INDIA_CITY_PRESETS.map((city) => {
                const active = selectedCityId === city.id;
                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => handleCitySelect(city.id)}
                    className={
                      active
                        ? 'px-3 py-1.5 rounded-lg bg-ashoka-navy text-white text-label-sm font-bold shadow-sm transition-all cursor-pointer'
                        : 'px-3 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface text-label-sm font-semibold transition-all cursor-pointer'
                    }
                  >
                    {city.name}
                  </button>
                );
              })}
            </div>

            {gpsStatus && (
              <span className="text-label-sm text-peacock-teal font-semibold bg-peacock-teal/10 px-3 py-1 rounded-full">
                {gpsStatus}
              </span>
            )}
          </div>

          {/* Bhubaneswar Prototype Quick-Office Live Places Scan Strip */}
          <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-border-subtle/70">
            <span className="text-[11px] uppercase tracking-wider text-emerald-active font-bold mr-1 inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">account_balance</span>
              Bhubaneswar Prototype Offices:
            </span>
            {BHUBANESWAR_OFFICES.slice(0, 9).map((office) => (
              <button
                key={office.id}
                type="button"
                onClick={() => {
                  const bbsr = INDIA_CITY_PRESETS[0];
                  setSelectedCityId(bbsr.id);
                  setScanPoint(bbsr.center);
                  setRadiusMeters(12000);
                  setCustomQuery(office.mapSearchQuery);
                  map?.panTo(bbsr.center);
                  map?.setZoom(12);
                  void executeLiveScan(
                    bbsr.center,
                    12000,
                    activeCategory,
                    office.mapSearchQuery
                  );
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-subtle/75 hover:bg-emerald-active hover:text-white text-ashoka-navy border border-emerald-active/20 text-[11px] font-semibold transition-colors cursor-pointer"
              >
                {office.shortName}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
            {/* Official Places API (New) PlaceAutocompleteElement */}
            <div className="lg:col-span-5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant mb-1">
                Jump to Any Indian Locality (Google Places Autocomplete)
              </label>
              <div
                ref={autocompleteHostRef}
                className="min-h-[42px] rounded-xl bg-surface-container-low border border-border-subtle px-2 py-1"
              />
            </div>

            {/* Custom Civic Keyword Radar */}
            <form onSubmit={handleCustomSearchSubmit} className="lg:col-span-5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant mb-1">
                Live Radar Keyword Filter (Around Clicked Pin)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customQuery}
                  onChange={(e) => setCustomQuery(e.target.value)}
                  placeholder="e.g., Sub Registrar, Patwari, Passport Seva, Notary..."
                  className="flex-1 h-[42px] px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-royal-indigo/30"
                />
                <button
                  type="submit"
                  className="px-4 h-[42px] rounded-xl bg-royal-indigo hover:bg-ashoka-navy text-white text-label-md font-bold transition-colors shrink-0 cursor-pointer"
                >
                  Scan
                </button>
              </div>
            </form>

            {/* Radius Selector */}
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-on-surface-variant mb-1">
                Radar Radius
              </label>
              <select
                aria-label="Radar Scan Radius"
                value={radiusMeters}
                onChange={(e) => setRadiusMeters(Number(e.target.value))}
                className="w-full h-[42px] px-3 rounded-xl bg-surface-container-low border border-border-subtle text-label-md font-semibold text-on-surface cursor-pointer"
              >
                {RADIUS_OPTIONS.map((r) => (
                  <option key={r.meters} value={r.meters}>
                    {r.label} radius
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Category Radar Pills & Map Layer Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-border-subtle">
            <div className="flex flex-wrap items-center gap-2">
              {RADAR_CATEGORIES.map((cat) => {
                const isActive = cat.id === activeCategoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCategoryId(cat.id);
                      setCustomQuery('');
                    }}
                    className={
                      isActive
                        ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-saffron-accent to-marigold-gold text-white text-label-sm font-bold shadow-sm transition-all cursor-pointer'
                        : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-low hover:bg-surface-container text-on-surface text-label-sm font-semibold transition-all cursor-pointer'
                    }
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {cat.icon}
                    </span>
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded-xl border border-border-subtle">
              {(['roadmap', 'satellite', 'hybrid', 'terrain'] as MapTypeId[]).map(
                (layer) => (
                  <button
                    key={layer}
                    type="button"
                    onClick={() => setMapTypeId(layer)}
                    className={
                      mapTypeId === layer
                        ? 'px-2.5 py-1 rounded-lg bg-ashoka-navy text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer'
                        : 'px-2.5 py-1 rounded-lg text-on-surface-variant hover:text-on-surface text-[11px] font-semibold uppercase tracking-wider cursor-pointer'
                    }
                  >
                    {layer}
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        {/* Main Split Layout: Interactive Google Map (8 cols) + Live Scanned Results & Route Console (4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Interactive Map Canvas */}
          <div className="lg:col-span-8 bg-surface-card rounded-2xl border border-border-subtle shadow-md overflow-hidden">
            {/* Map HUD Strip */}
            <div className="px-4 py-2.5 bg-surface-container-low border-b border-border-subtle flex flex-wrap items-center justify-between gap-2 text-label-sm">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-saffron-accent">
                  touch_app
                </span>
                <span className="font-semibold text-primary">
                  Point-and-Click Active:
                </span>
                <span className="text-on-surface-variant">
                  Click anywhere on the map to move radar target ({scanPoint.lat.toFixed(4)},{' '}
                  {scanPoint.lng.toFixed(4)})
                </span>
              </div>
              <div className="flex items-center gap-2">
                {isScanning ? (
                  <span className="inline-flex items-center gap-1.5 text-royal-indigo font-bold">
                    <span className="w-2 h-2 rounded-full bg-royal-indigo animate-ping" />
                    Scanning live places...
                  </span>
                ) : (
                  <span className="text-emerald-active font-bold">
                    {places.length} live offices found
                    {scanTimestamp ? ` • ${scanTimestamp}` : ''}
                  </span>
                )}
              </div>
            </div>

            {/* Explicit Height GoogleMap Container (CF2 + CF9 + Mandatory Attribution Override) */}
            <div className="relative w-full h-[560px] min-h-[520px]">
              <GoogleMap
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                defaultCenter={INDIA_CITY_PRESETS[0].center}
                defaultZoom={13}
                mapTypeId={mapTypeId}
                gestureHandling="greedy"
                disableDefaultUI={false}
                onClick={(e) => {
                  const latLng = e.detail.latLng;
                  if (latLng) {
                    setScanPoint({ lat: latLng.lat, lng: latLng.lng });
                  }
                }}
              >
                {/* Saffron Point-and-Click Radar Origin Marker */}
                <AdvancedMarker
                  position={scanPoint}
                  title="Active Radar Scan Center (Click anywhere to move)"
                >
                  <div className="flex flex-col items-center">
                    <div className="px-2 py-0.5 rounded-full bg-saffron-accent text-white text-[10px] font-extrabold shadow-md uppercase tracking-wider mb-1 whitespace-nowrap">
                      Radar Pin
                    </div>
                    <div className="w-5 h-5 rounded-full bg-saffron-accent border-3 border-white shadow-lg ring-4 ring-saffron-accent/30" />
                  </div>
                </AdvancedMarker>

                {/* Live Scanned Civic Office Markers */}
                {places.map((place, index) => {
                  const isSelected = selectedPlace?.id === place.id;
                  return (
                    <AdvancedMarker
                      key={place.id}
                      position={place.location}
                      title={place.name}
                      onClick={() => setSelectedPlace(place)}
                    >
                      <Pin
                        background={isSelected ? '#1B5E20' : activeCategory.pinBg}
                        borderColor="#FFFFFF"
                        glyphColor="#FFFFFF"
                        glyphText={String(index + 1)}
                        scale={isSelected ? 1.25 : 1.0}
                      />
                    </AdvancedMarker>
                  );
                })}

                {/* Active Place InfoWindow */}
                {selectedPlace && (
                  <InfoWindow
                    position={selectedPlace.location}
                    onCloseClick={() => setSelectedPlace(null)}
                  >
                    <div className="max-w-[270px] p-1 text-on-surface">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-royal-indigo">
                        {selectedPlace.categoryLabel}
                      </div>
                      <h3 className="text-sm font-bold text-primary mt-0.5 leading-snug">
                        {selectedPlace.name}
                      </h3>
                      <p className="text-xs text-on-surface-variant mt-1">
                        {selectedPlace.address}
                      </p>
                      <div className="flex items-center gap-3 mt-2 text-xs font-semibold">
                        <span className="text-saffron-accent">
                          {formatDistanceMeters(selectedPlace.distanceMeters)} away
                        </span>
                        {selectedPlace.rating != null && (
                          <span className="text-emerald-active">
                            ★ {selectedPlace.rating.toFixed(1)} (
                            {selectedPlace.userRatingCount ?? 0})
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        <button
                          type="button"
                          onClick={() => void handleComputeRoute(selectedPlace)}
                          className="px-2.5 py-1 rounded bg-ashoka-navy text-white text-xs font-bold cursor-pointer"
                        >
                          Draw Route
                        </button>
                        {selectedPlace.googleMapsURI && (
                          <a
                            href={selectedPlace.googleMapsURI}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded bg-surface-container-low text-primary text-xs font-semibold border border-border-subtle"
                          >
                            Open Google Maps ↗
                          </a>
                        )}
                      </div>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>

              {/* Floating Live Route Banner */}
              {routeSummary && (
                <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-md bg-ashoka-navy/95 text-white rounded-xl p-3.5 shadow-2xl border border-white/15 backdrop-blur-md">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-marigold-gold">
                        Live Google Routes API • {routeSummary.mode}
                      </div>
                      <div className="text-label-md font-bold mt-0.5">
                        {routeSummary.placeName}
                      </div>
                      <div className="text-body-sm text-white/85 mt-1 flex items-center gap-3">
                        <span className="font-bold text-white">
                          {routeSummary.distanceText}
                        </span>
                        <span>•</span>
                        <span className="font-bold text-marigold-gold">
                          ETA {routeSummary.durationText}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={clearRoutePolylines}
                      aria-label="Clear Route"
                      className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Scanned Offices Feed + Route & Bookmark Inspector */}
          <div className="lg:col-span-4 space-y-4">
            {/* Selected Place Inspector & Bookmark Composer */}
            {selectedPlace && (
              <div className="bg-surface-card rounded-2xl p-4 border-2 border-royal-indigo/25 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${activeCategory.badgeClass}`}
                    >
                      {selectedPlace.categoryLabel}
                    </span>
                    <h2 className="text-title-md font-title-md text-primary mt-1">
                      {selectedPlace.name}
                    </h2>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-saffron-subtle text-saffron-accent text-label-sm font-bold shrink-0">
                    {formatDistanceMeters(selectedPlace.distanceMeters)}
                  </span>
                </div>

                <p className="text-body-sm text-on-surface-variant">
                  {selectedPlace.address}
                </p>

                {selectedPlace.phone && (
                  <div className="text-label-sm text-primary font-semibold flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-peacock-teal">
                      call
                    </span>
                    {selectedPlace.phone}
                  </div>
                )}

                {/* Route Mode Toggle + Compute Route */}
                <div className="flex items-center gap-2 pt-1">
                  <div className="flex rounded-lg bg-surface-container-low p-0.5 border border-border-subtle">
                    <button
                      type="button"
                      onClick={() => {
                        setTravelMode('DRIVING');
                        void handleComputeRoute(selectedPlace, 'DRIVING');
                      }}
                      className={
                        travelMode === 'DRIVING'
                          ? 'px-2.5 py-1.5 rounded-md bg-ashoka-navy text-white text-xs font-bold flex items-center gap-1 cursor-pointer'
                          : 'px-2.5 py-1.5 rounded-md text-on-surface-variant text-xs font-semibold flex items-center gap-1 cursor-pointer'
                      }
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        directions_car
                      </span>
                      Drive
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTravelMode('WALKING');
                        void handleComputeRoute(selectedPlace, 'WALKING');
                      }}
                      className={
                        travelMode === 'WALKING'
                          ? 'px-2.5 py-1.5 rounded-md bg-emerald-active text-white text-xs font-bold flex items-center gap-1 cursor-pointer'
                          : 'px-2.5 py-1.5 rounded-md text-on-surface-variant text-xs font-semibold flex items-center gap-1 cursor-pointer'
                      }
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        directions_walk
                      </span>
                      Walk
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isRouting}
                    onClick={() => void handleComputeRoute(selectedPlace)}
                    className="flex-1 py-2 px-3 rounded-lg bg-saffron-accent hover:bg-secondary text-white text-label-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[16px]">route</span>
                    {isRouting ? 'Routing...' : 'Compute Live Route'}
                  </button>
                </div>

                {/* ToS-Compliant Place ID Bookmarking into IndexedDB Vault */}
                <div className="pt-2.5 border-t border-border-subtle space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                    Save Place ID to Citizen Vault
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={bookmarkNote}
                      onChange={(e) => setBookmarkNote(e.target.value)}
                      placeholder="Add personal note (e.g., EWS Counter 2)..."
                      className="flex-1 h-9 px-2.5 rounded-lg bg-surface-container-low border border-border-subtle text-xs text-on-surface"
                    />
                    <button
                      type="button"
                      onClick={() => void handleBookmarkSelected(selectedPlace)}
                      className="px-3 h-9 rounded-lg bg-emerald-active hover:bg-emerald-active/90 text-white text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        bookmark_add
                      </span>
                      Save
                    </button>
                  </div>
                  {bookmarkFeedback && (
                    <div className="text-xs text-emerald-active font-semibold">
                      ✓ {bookmarkFeedback}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Scanned Places Feed */}
            <div className="bg-surface-card rounded-2xl border border-border-subtle shadow-sm overflow-hidden">
              <div className="px-4 py-3 bg-surface-container-low border-b border-border-subtle flex items-center justify-between">
                <h3 className="text-title-sm font-title-md text-primary flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-saffron-accent">
                    radar
                  </span>
                  Live Scanned Results ({places.length})
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    void executeLiveScan(
                      scanPoint,
                      radiusMeters,
                      activeCategory,
                      customQuery
                    )
                  }
                  className="text-xs font-bold text-royal-indigo hover:underline cursor-pointer"
                >
                  Re-Scan
                </button>
              </div>

              {scanError && (
                <div className="p-3.5 m-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                  {scanError}
                </div>
              )}

              <div className="divide-y divide-border-subtle max-h-[340px] overflow-y-auto">
                {places.length === 0 && !isScanning && !scanError ? (
                  <div className="p-5 text-center text-body-sm text-on-surface-variant">
                    No live places found within {formatDistanceMeters(radiusMeters)}. Click a
                    busier district center or expand radius to 7–12 km.
                  </div>
                ) : (
                  places.map((place, idx) => {
                    const isSelected = selectedPlace?.id === place.id;
                    return (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => {
                          setSelectedPlace(place);
                          map?.panTo(place.location);
                        }}
                        className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-royal-indigo/8 border-l-4 border-l-royal-indigo'
                            : 'hover:bg-surface-container-low'
                        }`}
                      >
                        <span className="w-6 h-6 rounded-full bg-ashoka-navy text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-label-md font-bold text-primary truncate">
                            {place.name}
                          </div>
                          <div className="text-xs text-on-surface-variant line-clamp-2 mt-0.5">
                            {place.address}
                          </div>
                          <div className="flex items-center gap-2.5 mt-1 text-[11px] font-semibold">
                            <span className="text-saffron-accent">
                              {formatDistanceMeters(place.distanceMeters)}
                            </span>
                            {place.rating != null && (
                              <span className="text-emerald-active">
                                ★ {place.rating.toFixed(1)}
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

            {/* Saved Vault Place ID Bookmarks Strip */}
            {bookmarks.length > 0 && (
              <div className="bg-surface-card rounded-2xl p-4 border border-border-subtle shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-label-md font-bold text-primary flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[17px] text-emerald-active">
                      bookmarks
                    </span>
                    Saved Place IDs ({bookmarks.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('citizen-vault')}
                    className="text-xs font-bold text-royal-indigo hover:underline cursor-pointer"
                  >
                    Manage in Vault
                  </button>
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-surface-container-low text-xs"
                    >
                      <span className="truncate font-semibold text-primary">
                        {bm.userLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDeleteBookmark(bm.id)}
                        aria-label={`Remove ${bm.userLabel}`}
                        className="text-on-surface-variant hover:text-error cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">
                          delete
                        </span>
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

export const LiveMapsScanner: React.FC<LiveMapsScannerProps> = (props) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  if (!apiKey) {
    return (
      <div className="max-w-[960px] mx-auto px-margin-mobile lg:px-margin py-12">
        <div className="bg-surface-card rounded-2xl p-8 border border-border-subtle shadow-md text-center space-y-3">
          <span className="material-symbols-outlined text-[42px] text-saffron-accent">
            map
          </span>
          <h2 className="text-headline-md font-headline-md text-primary">
            Google Maps API Key Required for Live Civic Radar
          </h2>
          <p className="text-body-md text-on-surface-variant max-w-lg mx-auto">
            Configure <code className="font-mono text-primary">VITE_GOOGLE_MAPS_API_KEY</code>{' '}
            in your environment to enable real-time point-and-click Google Maps scanning,
            Places Autocomplete, and Routes API navigation.
          </p>
        </div>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} language="en" region="IN">
      <LiveMapsScannerInner {...props} />
    </APIProvider>
  );
};
