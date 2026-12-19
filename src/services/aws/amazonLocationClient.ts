import {
  LatLng,
  PlaceCandidate,
  RouteOption,
  RouteStep,
  TransportMode,
} from '../../types/domain';

interface GeoPlacesCategory {
  Id?: string;
  Name?: string;
  LocalizedName?: string;
  Primary?: boolean;
}

interface GeoPlacesItem {
  PlaceId?: string;
  Title?: string;
  Address?: { Label?: string };
  Position?: [number, number]; // [lng, lat]
  Categories?: GeoPlacesCategory[];
}

interface GeoPlacesSearchResponse {
  ResultItems?: GeoPlacesItem[];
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

async function postJson<T>(url: string, body: unknown): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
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
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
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

/**
 * Searches real places directly via Amazon Location Service GeoPlaces v2.
 */
export async function searchPlacesWithAwsApiKey(
  query: string,
  near?: LatLng | null
): Promise<PlaceCandidate[]> {
  const trimmed = query.trim();
  const { region, apiKey } = getAwsLocationConfig();
  if (!trimmed || !apiKey) return [];

  const anchor = near ?? DEFAULT_BIAS;
  const url = `https://places.geo.${region}.amazonaws.com/v2/search-text?key=${encodeURIComponent(
    apiKey
  )}`;

  const data = await postJson<GeoPlacesSearchResponse>(url, {
    QueryText: trimmed,
    BiasPosition: [anchor.longitude, anchor.latitude],
    MaxResults: 8,
  });

  const items = data?.ResultItems ?? [];
  return items
    .filter((item) => Array.isArray(item.Position) && item.Position.length === 2)
    .map((item, idx) => {
      const [lng, lat] = item.Position!;
      const primaryCat =
        item.Categories?.find((c) => c.Primary)?.LocalizedName ||
        item.Categories?.find((c) => c.Primary)?.Name ||
        item.Categories?.[0]?.Name;
      return {
        id: item.PlaceId || `aws-place-${idx}-${lat.toFixed(4)}-${lng.toFixed(4)}`,
        label: item.Title || trimmed,
        address: item.Address?.Label || item.Title || trimmed,
        latitude: lat,
        longitude: lng,
        category: primaryCat,
      };
    });
}

/**
 * Reverse-geocodes GPS coordinates using Amazon Location Service GeoPlaces v2.
 */
export async function reverseGeocodeWithAwsApiKey(
  coord: LatLng
): Promise<PlaceCandidate | null> {
  const { region, apiKey } = getAwsLocationConfig();
  if (!apiKey) return null;

  const url = `https://places.geo.${region}.amazonaws.com/v2/reverse-geocode?key=${encodeURIComponent(
    apiKey
  )}`;

  const data = await postJson<GeoPlacesSearchResponse>(url, {
    QueryPosition: [coord.longitude, coord.latitude],
    MaxResults: 1,
  });

  const item = data?.ResultItems?.[0];
  if (!item) return null;
  const primaryCat =
    item.Categories?.find((c) => c.Primary)?.LocalizedName ||
    item.Categories?.[0]?.Name;

  return {
    id: item.PlaceId || `aws-rev-${coord.latitude.toFixed(5)}-${coord.longitude.toFixed(5)}`,
    label: item.Title || 'Pinned Location',
    address:
      item.Address?.Label ||
      `${coord.latitude.toFixed(5)}, ${coord.longitude.toFixed(5)}`,
    latitude: item.Position?.[1] ?? coord.latitude,
    longitude: item.Position?.[0] ?? coord.longitude,
    category: primaryCat || 'Pinned Location',
  };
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
}): Promise<RouteOption[]> {
  const { origin, destination, destinationLabel, transportMode } = params;
  const { region, apiKey } = getAwsLocationConfig();
  if (!apiKey) return [];

  const isWalking = transportMode === 'WALK';
  const travelMode = isWalking ? 'Pedestrian' : 'Car';
  const url = `https://routes.geo.${region}.amazonaws.com/v2/routes?key=${encodeURIComponent(
    apiKey
  )}`;

  const data = await postJson<GeoRoutesResponse>(url, {
    Origin: [origin.longitude, origin.latitude],
    Destination: [destination.longitude, destination.latitude],
    TravelMode: travelMode,
    LegGeometryFormat: 'Simple',
    LegAdditionalFeatures: ['Summary', 'TravelStepInstructions'],
    MaxAlternatives: 2,
  });

  const rawRoutes = data?.Routes ?? [];
  if (rawRoutes.length === 0) return [];

  const now = new Date();
  const fmtTime = (d: Date) =>
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return rawRoutes.slice(0, 3).map((route, rIdx): RouteOption => {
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
      Math.round(details?.Summary?.Overview?.Distance ?? 0)
    );
    const totalDurationSeconds = Math.max(
      1,
      Math.round(details?.Summary?.Overview?.Duration ?? 60)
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
        latitude: destination.latitude,
        longitude: destination.longitude,
      });
    }

    const modeTitle = isWalking
      ? 'Walking path'
      : transportMode === 'DRIVE'
        ? 'Driving route'
        : 'Road route (transit pending)';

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
      surfaceCondition: 'Amazon Location GeoRoutes road geometry (stair/ramp tags pending)',
      fareAmountInr: isWalking ? 0 : undefined,
      fareStatus: isWalking ? 'VERIFIED' : 'UNAVAILABLE',
      recommendationReason: '',
      isDevelopmentFallback: false,
      polylinePoints,
      steps,
    };
  });
}
