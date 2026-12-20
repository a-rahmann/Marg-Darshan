import {
  LatLng,
  PlaceCandidate,
  RouteOption,
  RouteStep,
  TransitFilterType,
  TransportMode,
} from '../../types/domain';

interface GeoPlacesCategory {
  Id?: string;
  Name?: string;
  LocalizedName?: string;
  Primary?: boolean;
}

interface GeoPlacesAddress {
  Label?: string;
  Building?: string;
  Street?: string;
  SubDistrict?: string;
  District?: string;
  Locality?: string;
  Region?: { Name?: string };
  PostalCode?: string;
}

interface GeoPlacesItem {
  PlaceId?: string;
  Title?: string;
  Address?: GeoPlacesAddress;
  Position?: [number, number]; // [lng, lat]
  Distance?: number;
  Categories?: GeoPlacesCategory[];
}

interface GeoPlacesSearchResponse {
  ResultItems?: GeoPlacesItem[];
}

export interface GeoPlacesSuggestItem {
  Title?: string;
  SuggestResultItemType?: string;
  Place?: GeoPlacesItem;
}

interface GeoPlacesSuggestResponse {
  ResultItems?: GeoPlacesSuggestItem[];
}

interface GeoRoutesStep {
  Distance?: number;
  Duration?: number;
  GeometryOffset?: number;
  Instruction?: string;
  Type?: string;
  TurnStepDetails?: {
    SteeringDirection?: string;
    TurnIntensity?: string;
  };
}

interface GeoRoutesLegDetails {
  Summary?: {
    Overview?: {
      Distance?: number;
      Duration?: number;
    };
    TravelOnly?: {
      Duration?: number;
    };
  };
  TravelSteps?: GeoRoutesStep[];
}

interface GeoRoutesLeg {
  Geometry?: {
    LineString?: [number, number][]; // [lng, lat]
  };
  PedestrianLegDetails?: GeoRoutesLegDetails;
  VehicleLegDetails?: GeoRoutesLegDetails;
}

interface GeoRoutesRoute {
  Summary?: {
    Distance?: number;
    Duration?: number;
  };
  Legs?: GeoRoutesLeg[];
}

interface GeoRoutesResponse {
  Routes?: GeoRoutesRoute[];
}

const REQUEST_TIMEOUT_MS = 10000;
const DEFAULT_BIAS: LatLng = { latitude: 17.385, longitude: 78.4867 };

function getAwsLocationConfig(): { region: string; apiKey: string } {
  const region = (process.env.EXPO_PUBLIC_AWS_REGION || 'ap-south-1').trim();
  const apiKey = (process.env.EXPO_PUBLIC_AWS_LOCATION_API_KEY || '').trim();
  return { region, apiKey };
}

export function isAmazonLocationKeyConfigured(): boolean {
  return getAwsLocationConfig().apiKey.length > 0;
}

type PostResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; errorMessage: string };

async function postJson<T>(
  url: string,
  body: unknown,
  externalSignal?: AbortSignal
): Promise<PostResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      return { ok: false, status: 0, errorMessage: 'Aborted' };
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const errJson = (await res.json()) as { message?: string; Message?: string };
        msg = errJson.message || errJson.Message || msg;
      } catch {
        // ignore JSON parse failure on error body
      }
      return { ok: false, status: res.status, errorMessage: msg };
    }
    return { ok: true, data: (await res.json()) as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      errorMessage: err instanceof Error ? err.message : 'Network error',
    };
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

function buildFallbackStepInstruction(
  step: GeoRoutesStep,
  destinationLabel: string
): string {
  const steering = step.TurnStepDetails?.SteeringDirection?.toLowerCase() ?? '';
  const type = step.Type?.toLowerCase() ?? '';
  const dist = Math.round(step.Distance ?? 0);
  const goPart = dist > 0 ? ` Go for ${dist} m.` : '';

  if (type === 'arrive') return `Arrive at ${destinationLabel}.`;
  if (type === 'depart') return `Start heading along the route.${goPart}`;
  if (type === 'u-turn' || type === 'uturn') {
    return `Make a U-turn ${steering === 'right' ? 'right' : 'left'}.${goPart}`;
  }
  if (steering === 'left') return `Turn left.${goPart}`;
  if (steering === 'right') return `Turn right.${goPart}`;
  return `Continue straight.${goPart}`;
}

export interface AwsPlacesApiResult {
  places: PlaceCandidate[];
  errorStatus?: number;
  errorMessage?: string;
}

export function formatShortPlaceTitle(
  item: GeoPlacesItem,
  fallbackLabel: string
): string {
  const addr = item.Address;
  const fullLabel = addr?.Label?.trim() || '';
  const rawTitle = item.Title?.trim() || '';

  // For POI searches GeoPlaces returns a crisp POI Title distinct from full Address.Label.
  if (rawTitle && rawTitle !== fullLabel) {
    return rawTitle;
  }

  // For ReverseGeocode, Title often equals full Address.Label; build a concise 2-part title.
  const parts = [
    addr?.Building,
    addr?.Street,
    addr?.SubDistrict,
    addr?.District,
    addr?.Locality,
    addr?.Region?.Name,
  ]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p));

  const uniqueParts: string[] = [];
  for (const part of parts) {
    if (!uniqueParts.some((u) => u.toLowerCase() === part.toLowerCase())) {
      uniqueParts.push(part);
    }
    if (uniqueParts.length >= 2) break;
  }

  if (uniqueParts.length > 0) {
    return uniqueParts.join(', ');
  }
  return rawTitle || fullLabel || fallbackLabel;
}

export function classifyTransitCategory(
  categories?: GeoPlacesCategory[]
): 'BUS' | 'METRO' | 'RAIL' | undefined {
  if (!categories || categories.length === 0) return undefined;
  const ids = categories.map((c) => (c.Id || c.Name || '').toLowerCase());
  if (ids.some((id) => id.includes('commuter_rail') || id.includes('metro') || id.includes('subway'))) {
    return 'METRO';
  }
  if (ids.some((id) => id.includes('train_station') || id.includes('rail'))) {
    return 'RAIL';
  }
  if (ids.some((id) => id.includes('bus_stop') || id.includes('bus_station'))) {
    return 'BUS';
  }
  return undefined;
}

export function mapGeoPlacesItemToCandidate(
  item: GeoPlacesItem,
  fallbackLabel: string,
  idFallback: string
): PlaceCandidate | null {
  if (!Array.isArray(item.Position) || item.Position.length !== 2) {
    return null;
  }
  const [lng, lat] = item.Position;
  const transitKind = classifyTransitCategory(item.Categories);
  const transitBadge =
    transitKind === 'METRO'
      ? 'Metro Station'
      : transitKind === 'RAIL'
        ? 'Railway Station'
        : transitKind === 'BUS'
          ? 'Bus Stop'
          : undefined;
  const primaryCat =
    transitBadge ||
    item.Categories?.find((c) => c.Primary)?.LocalizedName ||
    item.Categories?.find((c) => c.Primary)?.Name ||
    item.Categories?.[0]?.LocalizedName ||
    item.Categories?.[0]?.Name;
  const label = formatShortPlaceTitle(item, fallbackLabel);
  const address = item.Address?.Label?.trim() || item.Title?.trim() || label;
  return {
    id: item.PlaceId || idFallback,
    label,
    address,
    latitude: lat,
    longitude: lng,
    category: primaryCat,
    distanceMeters:
      typeof item.Distance === 'number' ? Math.round(item.Distance) : undefined,
  };
}

export function parseGeoPlacesSuggestResponse(
  items: GeoPlacesSuggestItem[] | undefined,
  fallbackQuery: string
): PlaceCandidate[] {
  if (!items || items.length === 0) return [];
  const candidates: PlaceCandidate[] = [];
  items.forEach((entry, idx) => {
    const place = entry.Place;
    if (!place) return;
    const mapped = mapGeoPlacesItemToCandidate(
      {
        ...place,
        Title: place.Title || entry.Title,
      },
      entry.Title || fallbackQuery,
      `aws-suggest-${idx}`
    );
    if (mapped) {
      candidates.push(mapped);
    }
  });
  return candidates;
}

/**
 * Fast live autocomplete suggestions via Amazon Location GeoPlaces v2/suggest.
 */
export async function suggestPlacesWithAwsApiKey(
  query: string,
  near?: LatLng | null,
  signal?: AbortSignal,
  language?: 'en' | 'hi' | 'te'
): Promise<AwsPlacesApiResult> {
  const trimmed = query.trim();
  const { region, apiKey } = getAwsLocationConfig();
  if (!trimmed || !apiKey) return { places: [] };

  const anchor = near ?? DEFAULT_BIAS;
  const url = `https://places.geo.${region}.amazonaws.com/v2/suggest?key=${encodeURIComponent(
    apiKey
  )}`;

  const res = await postJson<GeoPlacesSuggestResponse>(
    url,
    {
      QueryText: trimmed,
      BiasPosition: [anchor.longitude, anchor.latitude],
      AdditionalFeatures: ['Core'],
      MaxResults: 6,
      ...(language ? { Language: language } : {}),
    },
    signal
  );

  if (!res.ok) {
    return { places: [], errorStatus: res.status, errorMessage: res.errorMessage };
  }

  return {
    places: parseGeoPlacesSuggestResponse(res.data?.ResultItems, trimmed),
  };
}

/**
 * Searches real places directly via Amazon Location Service GeoPlaces v2.
 */
export async function searchPlacesWithAwsApiKey(
  query: string,
  near?: LatLng | null,
  signal?: AbortSignal,
  language?: 'en' | 'hi' | 'te'
): Promise<AwsPlacesApiResult> {
  const trimmed = query.trim();
  const { region, apiKey } = getAwsLocationConfig();
  if (!trimmed || !apiKey) return { places: [] };

  const anchor = near ?? DEFAULT_BIAS;
  const url = `https://places.geo.${region}.amazonaws.com/v2/search-text?key=${encodeURIComponent(
    apiKey
  )}`;

  const res = await postJson<GeoPlacesSearchResponse>(
    url,
    {
      QueryText: trimmed,
      BiasPosition: [anchor.longitude, anchor.latitude],
      MaxResults: 8,
      ...(language ? { Language: language } : {}),
    },
    signal
  );

  if (!res.ok) {
    return { places: [], errorStatus: res.status, errorMessage: res.errorMessage };
  }

  const items = res.data?.ResultItems ?? [];
  const places = items
    .map((item, idx) =>
      mapGeoPlacesItemToCandidate(
        item,
        trimmed,
        `aws-place-${idx}-${item.Position?.[1]?.toFixed(4) ?? '0'}-${item.Position?.[0]?.toFixed(4) ?? '0'}`
      )
    )
    .filter((p): p is PlaceCandidate => p !== null);

  return { places };
}

const TRANSIT_CATEGORY_MAP: Record<TransitFilterType, string[]> = {
  ALL: ['bus_stop', 'bus_station', 'train_station', 'commuter_rail_station'],
  BUS: ['bus_stop', 'bus_station'],
  METRO: ['commuter_rail_station'],
  RAIL: ['train_station'],
};

/**
 * Finds nearby public transport stops (bus stops, metro & railway stations)
 * via Amazon Location GeoPlaces v2/search-nearby.
 */
export async function searchNearbyTransitStopsWithAwsApiKey(
  coord: LatLng,
  filterType: TransitFilterType = 'ALL',
  radiusMeters = 3000
): Promise<AwsPlacesApiResult> {
  const { region, apiKey } = getAwsLocationConfig();
  if (!apiKey) return { places: [] };

  const url = `https://places.geo.${region}.amazonaws.com/v2/search-nearby?key=${encodeURIComponent(
    apiKey
  )}`;

  const res = await postJson<GeoPlacesSearchResponse>(url, {
    QueryPosition: [coord.longitude, coord.latitude],
    QueryRadius: radiusMeters,
    Filter: {
      IncludeCategories: TRANSIT_CATEGORY_MAP[filterType],
    },
    MaxResults: 15,
  });

  if (!res.ok) {
    return { places: [], errorStatus: res.status, errorMessage: res.errorMessage };
  }

  const items = res.data?.ResultItems ?? [];
  const places = items
    .map((item, idx) =>
      mapGeoPlacesItemToCandidate(
        item,
        'Transit Stop',
        `aws-transit-${idx}-${item.Position?.[1]?.toFixed(4) ?? '0'}-${item.Position?.[0]?.toFixed(4) ?? '0'}`
      )
    )
    .filter((p): p is PlaceCandidate => p !== null);

  return { places };
}

/**
 * Resolves a map tap to the nearest POI within 25m first (like Google Maps),
 * falling back to street/address reverse-geocoding if no POI is right under the tap.
 */
export async function reverseGeocodeWithAwsApiKey(
  coord: LatLng
): Promise<PlaceCandidate | null> {
  const { region, apiKey } = getAwsLocationConfig();
  if (!apiKey) return null;

  const nearbyUrl = `https://places.geo.${region}.amazonaws.com/v2/search-nearby?key=${encodeURIComponent(
    apiKey
  )}`;
  const nearbyRes = await postJson<GeoPlacesSearchResponse>(nearbyUrl, {
    QueryPosition: [coord.longitude, coord.latitude],
    QueryRadius: 25,
    MaxResults: 5,
  });

  const sortedNearby = (nearbyRes.ok ? nearbyRes.data?.ResultItems ?? [] : [])
    .slice()
    .sort((a, b) => (a.Distance ?? 999) - (b.Distance ?? 999));
  const nearbyItem = sortedNearby[0];
  if (nearbyItem) {
    const mappedPoi = mapGeoPlacesItemToCandidate(
      nearbyItem,
      'Selected Place',
      `aws-poi-${coord.latitude.toFixed(5)}-${coord.longitude.toFixed(5)}`
    );
    if (mappedPoi) {
      return mappedPoi;
    }
  }

  const url = `https://places.geo.${region}.amazonaws.com/v2/reverse-geocode?key=${encodeURIComponent(
    apiKey
  )}`;

  const res = await postJson<GeoPlacesSearchResponse>(url, {
    QueryPosition: [coord.longitude, coord.latitude],
    MaxResults: 1,
  });

  const item = res.ok ? res.data?.ResultItems?.[0] : undefined;
  if (!item) return null;

  const mapped = mapGeoPlacesItemToCandidate(
    item,
    'Selected Location',
    `aws-rev-${coord.latitude.toFixed(5)}-${coord.longitude.toFixed(5)}`
  );
  if (mapped) {
    return {
      ...mapped,
      category: mapped.category || 'Selected Location',
    };
  }

  const label = formatShortPlaceTitle(item, 'Selected Location');
  return {
    id: item.PlaceId || `aws-rev-${coord.latitude.toFixed(5)}-${coord.longitude.toFixed(5)}`,
    label,
    address: item.Address?.Label || item.Title || label,
    latitude: coord.latitude,
    longitude: coord.longitude,
    category: 'Selected Location',
  };
}

export interface AwsRoutesApiResult {
  routes: RouteOption[];
  errorStatus?: number;
  errorMessage?: string;
}

/**
 * Calculates real road/pedestrian geometry and turn-by-turn steps directly
 * from Amazon Location Service GeoRoutes v2.
 */
export async function computeRoutesWithAwsApiKey(params: {
  origin: LatLng;
  destination: LatLng;
  originLabel: string;
  destinationLabel: string;
  transportMode: TransportMode;
  language?: 'en' | 'hi' | 'te';
}): Promise<AwsRoutesApiResult> {
  const { origin, destination, destinationLabel, transportMode, language } = params;
  const { region, apiKey } = getAwsLocationConfig();
  if (!apiKey) return { routes: [] };

  const isWalking = transportMode === 'WALK';
  const isTransit = transportMode === 'TRANSIT' || transportMode === 'MULTIMODAL';
  const travelMode = isWalking ? 'Pedestrian' : 'Car';
  const url = `https://routes.geo.${region}.amazonaws.com/v2/routes?key=${encodeURIComponent(
    apiKey
  )}`;

  const [res, originStopsRes, destStopsRes] = await Promise.all([
    postJson<GeoRoutesResponse>(url, {
      Origin: [origin.longitude, origin.latitude],
      Destination: [destination.longitude, destination.latitude],
      TravelMode: travelMode,
      LegGeometryFormat: 'Simple',
      LegAdditionalFeatures: ['Summary', 'TravelStepInstructions'],
      MaxAlternatives: 2,
      ...(language ? { Languages: [language] } : {}),
    }),
    isTransit
      ? searchNearbyTransitStopsWithAwsApiKey(origin, 'ALL', 1500)
      : Promise.resolve<AwsPlacesApiResult>({ places: [] }),
    isTransit
      ? searchNearbyTransitStopsWithAwsApiKey(destination, 'ALL', 1500)
      : Promise.resolve<AwsPlacesApiResult>({ places: [] }),
  ]);

  if (!res.ok) {
    return { routes: [], errorStatus: res.status, errorMessage: res.errorMessage };
  }

  const nearestBoarding = originStopsRes.places[0];
  const nearestAlighting = destStopsRes.places[0];
  const rawRoutes = res.data?.Routes ?? [];
  if (rawRoutes.length === 0) return { routes: [] };

  const now = new Date();
  const fmtTime = (d: Date) =>
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const routes = rawRoutes.slice(0, 3).map((route, rIdx): RouteOption => {
    const leg = route.Legs?.[0];
    const details = isWalking
      ? leg?.PedestrianLegDetails
      : leg?.VehicleLegDetails;
    const rawLine = leg?.Geometry?.LineString ?? [];
    const polylinePoints: LatLng[] = rawLine.map(([lng, lat]) => ({
      latitude: lat,
      longitude: lng,
    }));

    const totalDistanceMeters = Math.max(
      1,
      Math.round(
        route.Summary?.Distance ?? details?.Summary?.Overview?.Distance ?? 0
      )
    );
    const totalDurationSeconds = Math.max(
      1,
      Math.round(
        route.Summary?.Duration ??
          details?.Summary?.Overview?.Duration ??
          details?.Summary?.TravelOnly?.Duration ??
          60
      )
    );
    const durationMinutes = Math.max(1, Math.round(totalDurationSeconds / 60));
    const arrival = new Date(now.getTime() + totalDurationSeconds * 1000);

    const rawSteps = details?.TravelSteps ?? [];
    const steps: RouteStep[] = rawSteps.map((s, sIdx) => {
      const offset =
        typeof s.GeometryOffset === 'number' &&
        s.GeometryOffset >= 0 &&
        s.GeometryOffset < polylinePoints.length
          ? s.GeometryOffset
          : undefined;
      const point = offset != null ? polylinePoints[offset] : undefined;
      return {
        id: `aws-r${rIdx}-s${sIdx}`,
        instruction:
          s.Instruction?.trim() ||
          buildFallbackStepInstruction(s, destinationLabel),
        distanceMeters: Math.max(0, Math.round(s.Distance ?? 0)),
        durationSeconds: Math.max(0, Math.round(s.Duration ?? 0)),
        travelMode: isWalking
          ? 'WALK'
          : transportMode === 'DRIVE'
            ? 'DRIVE'
            : 'TRANSIT',
        hasStairs: null,
        hasSlope: null,
        stopName:
          isTransit && sIdx === 0 && nearestBoarding
            ? `${nearestBoarding.label}${nearestBoarding.distanceMeters != null ? ` (${nearestBoarding.distanceMeters}m)` : ''}`
            : undefined,
        latitude: point?.latitude,
        longitude: point?.longitude,
      };
    });

    const lastInstruction = steps[steps.length - 1]?.instruction.toLowerCase() ?? '';
    if (!lastInstruction.includes('arrive')) {
      steps.push({
        id: `aws-r${rIdx}-arrive`,
        instruction: `Arrive at ${destinationLabel}.`,
        distanceMeters: 0,
        durationSeconds: 0,
        travelMode: 'WALK',
        hasStairs: null,
        hasSlope: null,
        stopName:
          isTransit && nearestAlighting
            ? `${nearestAlighting.label}${nearestAlighting.distanceMeters != null ? ` (${nearestAlighting.distanceMeters}m)` : ''}`
            : undefined,
        latitude: destination.latitude,
        longitude: destination.longitude,
      });
    }

    const modeTitle = isWalking
      ? 'Walking path'
      : transportMode === 'DRIVE'
        ? 'Driving route'
        : nearestBoarding
          ? `Transit corridor via ${nearestBoarding.label}`
          : 'Transit corridor (road geometry)';

    return {
      id: `aws-georoutes-${rIdx}`,
      summary: `${modeTitle} ${rIdx === 0 ? '(Primary)' : `(Alt ${rIdx})`} to ${destinationLabel}`,
      transportMode,
      durationMinutes,
      totalDistanceMeters,
      walkingDistanceMeters: isWalking
        ? totalDistanceMeters
        : Math.min(180, Math.round(totalDistanceMeters * 0.05)),
      departureText: `Dep: ${fmtTime(now)}`,
      arrivalText: `Arr: ${fmtTime(arrival)}`,
      transfers: 0,
      accessibilityStatus: 'UNKNOWN',
      hasKnownStairs: null,
      hasKnownSteepSlopes: null,
      surfaceCondition: isTransit
        ? 'Amazon Location road corridor & nearby transit stops (schedules unavailable)'
        : 'Amazon Location GeoRoutes road geometry (stair/ramp tags pending)',
      fareAmountInr: isWalking ? 0 : undefined,
      fareStatus: isWalking ? 'VERIFIED' : 'UNAVAILABLE',
      recommendationReason: '',
      isDevelopmentFallback: false,
      polylinePoints,
      steps,
    };
  });

  return { routes };
}
