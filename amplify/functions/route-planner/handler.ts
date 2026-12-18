import type { Schema } from '../../data/resource';

interface LatLng {
  latitude: number;
  longitude: number;
}

interface GoogleMoney {
  currencyCode?: string;
  units?: string;
  nanos?: number;
}

interface GoogleStep {
  distanceMeters?: number;
  staticDuration?: string;
  travelMode?: 'WALK' | 'TRANSIT' | 'DRIVE' | 'BICYCLE';
  navigationInstruction?: { instructions?: string };
  startLocation?: { latLng?: LatLng };
  endLocation?: { latLng?: LatLng };
  transitDetails?: {
    stopDetails?: {
      departureStop?: { name?: string };
      arrivalStop?: { name?: string };
      departureTime?: string;
      arrivalTime?: string;
    };
  };
}

interface GoogleRoute {
  description?: string;
  duration?: string;
  distanceMeters?: number;
  polyline?: { encodedPolyline?: string };
  travelAdvisory?: { transitFare?: GoogleMoney };
  legs?: {
    steps?: GoogleStep[];
    travelAdvisory?: { transitFare?: GoogleMoney };
  }[];
}

interface OsmSummary {
  hasSteps: boolean;
  hasWheelchairYes: boolean;
  hasSteepIncline: boolean;
  hasTags: boolean;
}

function parseSeconds(durationStr?: string): number {
  if (!durationStr) return 0;
  const match = /^(\d+)s$/.exec(durationStr.trim());
  return match ? Number(match[1]) : 0;
}

function parseMoney(money?: GoogleMoney): { amount?: number; currency?: string } {
  if (!money || (money.units == null && money.nanos == null)) {
    return {};
  }
  const units = Number(money.units ?? 0);
  const nanos = Number(money.nanos ?? 0) / 1e9;
  const total = Math.round((units + nanos) * 100) / 100;
  return { amount: total, currency: money.currencyCode ?? 'INR' };
}

function formatTimeShort(iso?: string): string | undefined {
  if (!iso) return undefined;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return undefined;
  return dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function queryOsmAccessibility(bounds: {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}): Promise<OsmSummary> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const bbox = `${bounds.minLat},${bounds.minLng},${bounds.maxLat},${bounds.maxLng}`;
    const query = `[out:json][timeout:3];(way["highway"="steps"](${bbox});way["wheelchair"](${bbox});node["wheelchair"](${bbox});way["incline"](${bbox}););out tags 40;`;
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!res.ok) {
      return { hasSteps: false, hasWheelchairYes: false, hasSteepIncline: false, hasTags: false };
    }
    const json = (await res.json()) as {
      elements?: { tags?: Record<string, string> }[];
    };
    const elements = json.elements ?? [];
    let hasSteps = false;
    let hasWheelchairYes = false;
    let hasSteepIncline = false;

    for (const el of elements) {
      const tags = el.tags ?? {};
      if (tags.highway === 'steps') hasSteps = true;
      if (tags.wheelchair === 'yes') hasWheelchairYes = true;
      if (tags.incline && /steep|1[0-9]%|2[0-9]%/i.test(tags.incline)) {
        hasSteepIncline = true;
      }
    }
    return {
      hasSteps,
      hasWheelchairYes,
      hasSteepIncline,
      hasTags: elements.length > 0,
    };
  } catch {
    return { hasSteps: false, hasWheelchairYes: false, hasSteepIncline: false, hasTags: false };
  } finally {
    clearTimeout(timer);
  }
}

async function callComputeRoutes(
  apiKey: string,
  origin: Record<string, unknown>,
  destination: Record<string, unknown>,
  travelMode: 'DRIVE' | 'WALK' | 'TRANSIT',
  preferLessWalking: boolean,
  withAlternatives: boolean
): Promise<{ ok: boolean; routes: GoogleRoute[]; status: number }> {
  const body: Record<string, unknown> = {
    origin,
    destination,
    travelMode,
    polylineQuality: 'OVERVIEW',
    computeAlternativeRoutes: travelMode === 'TRANSIT' ? false : withAlternatives,
  };

  if (travelMode === 'DRIVE') {
    body.routingPreference = 'TRAFFIC_AWARE';
  } else if (travelMode === 'WALK') {
    body.routeModifiers = { avoidIndoor: true };
  } else if (travelMode === 'TRANSIT' && preferLessWalking) {
    body.transitPreferences = { routingPreference: 'LESS_WALKING' };
  }

  const fieldMask = [
    'routes.description',
    'routes.duration',
    'routes.distanceMeters',
    'routes.polyline.encodedPolyline',
    'routes.travelAdvisory.transitFare',
    'routes.legs.travelAdvisory.transitFare',
    'routes.legs.steps.distanceMeters',
    'routes.legs.steps.staticDuration',
    'routes.legs.steps.travelMode',
    'routes.legs.steps.navigationInstruction',
    'routes.legs.steps.startLocation',
    'routes.legs.steps.endLocation',
    'routes.legs.steps.transitDetails',
  ].join(',');

  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': fieldMask,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    return { ok: false, routes: [], status: res.status };
  }
  const data = (await res.json()) as { routes?: GoogleRoute[] };
  return { ok: true, routes: data.routes ?? [], status: res.status };
}

export const handler: Schema['planRoutes']['functionHandler'] = async (event) => {
  const apiKey = process.env.GOOGLE_MAPS_SERVER_API_KEY;
  if (!apiKey) {
    return {
      status: 'UNCONFIGURED_API_KEY',
      message:
        'GOOGLE_MAPS_SERVER_API_KEY is not configured in AWS Lambda. Set it via Amplify Secrets or environment config.',
      routesJson: JSON.stringify([]),
      placesJson: JSON.stringify([]),
    };
  }

  const {
    action = 'ROUTES',
    queryText,
    originText,
    destinationText,
    originLat,
    originLng,
    destinationLat,
    destinationLng,
    transportMode,
    preferLessWalking = false,
  } = event.arguments;

  // 1. Place search via Google Places API (New)
  if (action === 'SEARCH_PLACES') {
    const searchQuery = (queryText ?? destinationText).trim();
    if (!searchQuery) {
      return {
        status: 'OK',
        message: 'Empty query',
        placesJson: JSON.stringify([]),
        routesJson: JSON.stringify([]),
      };
    }

    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.location',
      },
      body: JSON.stringify({
        textQuery: searchQuery,
        maxResultCount: 6,
      }),
    });

    if (!res.ok) {
      return {
        status: 'PROVIDER_ERROR',
        message: `Places API returned HTTP ${res.status}`,
        placesJson: JSON.stringify([]),
        routesJson: JSON.stringify([]),
      };
    }

    const payload = (await res.json()) as {
      places?: {
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: LatLng;
      }[];
    };

    const places = (payload.places ?? [])
      .filter((p) => p.location?.latitude != null && p.location?.longitude != null)
      .map((p, idx) => ({
        id: p.id ?? `place-${idx}`,
        label: p.displayName?.text ?? p.formattedAddress ?? searchQuery,
        address: p.formattedAddress ?? '',
        latitude: p.location?.latitude ?? 0,
        longitude: p.location?.longitude ?? 0,
      }));

    return {
      status: 'OK',
      message: `Found ${places.length} place matches.`,
      placesJson: JSON.stringify(places),
      routesJson: JSON.stringify([]),
    };
  }

  // 2. Route calculation via Google Routes API v2
  const origin =
    originLat != null && originLng != null
      ? { location: { latLng: { latitude: originLat, longitude: originLng } } }
      : { address: originText };

  const destination =
    destinationLat != null && destinationLng != null
      ? { location: { latLng: { latitude: destinationLat, longitude: destinationLng } } }
      : { address: destinationText };

  const modesToQuery: ('DRIVE' | 'WALK' | 'TRANSIT')[] =
    transportMode === 'MULTIMODAL'
      ? ['TRANSIT', 'DRIVE']
      : transportMode === 'DRIVE' || transportMode === 'WALK' || transportMode === 'TRANSIT'
        ? [transportMode]
        : ['TRANSIT'];

  const modeResponses = await Promise.all(
    modesToQuery.map(async (mode) => ({
      mode,
      res: await callComputeRoutes(
        apiKey,
        origin,
        destination,
        mode,
        Boolean(preferLessWalking),
        true
      ),
    }))
  );

  // Best-effort OSM Overpass check when coordinates are known
  let osmSummary: OsmSummary = {
    hasSteps: false,
    hasWheelchairYes: false,
    hasSteepIncline: false,
    hasTags: false,
  };
  if (
    originLat != null &&
    originLng != null &&
    destinationLat != null &&
    destinationLng != null
  ) {
    const pad = 0.004;
    osmSummary = await queryOsmAccessibility({
      minLat: Math.min(originLat, destinationLat) - pad,
      minLng: Math.min(originLng, destinationLng) - pad,
      maxLat: Math.max(originLat, destinationLat) + pad,
      maxLng: Math.max(originLng, destinationLng) + pad,
    });
  }

  const normalizedRoutes: Record<string, unknown>[] = [];
  let routeCounter = 0;

  for (const { mode, res } of modeResponses) {
    if (!res.ok) continue;
    for (const r of res.routes) {
      routeCounter += 1;
      const allSteps = (r.legs ?? []).flatMap((leg) => leg.steps ?? []);
      let walkingMeters = 0;
      let transitLegs = 0;
      let instructionMentionsStairs = false;
      let firstDep: string | undefined;
      let lastArr: string | undefined;

      const normalizedSteps = allSteps.map((st, idx) => {
        const text = st.navigationInstruction?.instructions ?? 'Continue along route';
        const isWalk = st.travelMode === 'WALK' || mode === 'WALK';
        if (isWalk) walkingMeters += st.distanceMeters ?? 0;
        if (st.travelMode === 'TRANSIT') transitLegs += 1;
        if (/\b(stairs|staircase|stairway|footbridge|steps)\b/i.test(text)) {
          instructionMentionsStairs = true;
        }
        const dep = formatTimeShort(st.transitDetails?.stopDetails?.departureTime);
        const arr = formatTimeShort(st.transitDetails?.stopDetails?.arrivalTime);
        if (dep && !firstDep) firstDep = dep;
        if (arr) lastArr = arr;

        return {
          id: `step-${routeCounter}-${idx}`,
          instruction: text,
          distanceMeters: st.distanceMeters ?? 0,
          durationSeconds: parseSeconds(st.staticDuration),
          travelMode:
            st.travelMode === 'TRANSIT'
              ? 'TRANSIT'
              : st.travelMode === 'DRIVE'
                ? 'DRIVE'
                : 'WALK',
          hasStairs: /\b(stairs|staircase|stairway|footbridge|steps)\b/i.test(text)
            ? true
            : null,
          hasSlope: osmSummary.hasSteepIncline ? true : null,
          stopName:
            st.transitDetails?.stopDetails?.arrivalStop?.name ??
            st.transitDetails?.stopDetails?.departureStop?.name,
          latitude: st.startLocation?.latLng?.latitude,
          longitude: st.startLocation?.latLng?.longitude,
        };
      });

      const hasKnownStairs = instructionMentionsStairs
        ? true
        : osmSummary.hasSteps
          ? true
          : osmSummary.hasWheelchairYes
            ? false
            : null;

      const accessibilityStatus =
        hasKnownStairs === true || osmSummary.hasSteepIncline
          ? 'NOT_ACCESSIBLE'
          : osmSummary.hasWheelchairYes
            ? 'ACCESSIBLE'
            : 'UNKNOWN';

      const fareObj =
        r.travelAdvisory?.transitFare ?? r.legs?.[0]?.travelAdvisory?.transitFare;
      const parsedFare = parseMoney(fareObj);
      const durationMin = Math.max(1, Math.round(parseSeconds(r.duration) / 60));

      normalizedRoutes.push({
        id: `google-${mode.toLowerCase()}-${routeCounter}`,
        summary:
          r.description ||
          `${mode === 'WALK' ? 'Walking' : mode === 'DRIVE' ? 'Driving' : 'Transit'} route to ${destinationText}`,
        transportMode: transportMode === 'MULTIMODAL' ? 'MULTIMODAL' : mode,
        durationMinutes: durationMin,
        totalDistanceMeters: r.distanceMeters ?? 0,
        walkingDistanceMeters: walkingMeters,
        departureText: firstDep ? `Departs ${firstDep}` : 'Depart now',
        arrivalText: lastArr ? `Arrives ${lastArr}` : `Est. ${durationMin} min`,
        transfers: mode === 'TRANSIT' ? Math.max(0, transitLegs - 1) : 0,
        accessibilityStatus,
        hasKnownStairs,
        hasKnownSteepSlopes: osmSummary.hasSteepIncline ? true : null,
        surfaceCondition: osmSummary.hasTags
          ? osmSummary.hasWheelchairYes
            ? 'OpenStreetMap wheelchair tags found along corridor'
            : 'Limited OpenStreetMap surface tags; verify surroundings'
          : 'Accessibility surface data unknown',
        fareAmountInr: parsedFare.amount,
        fareCurrency: parsedFare.currency,
        fareStatus: parsedFare.amount != null ? 'VERIFIED' : 'UNAVAILABLE',
        encodedPolyline: r.polyline?.encodedPolyline,
        recommendationReason: '',
        isDevelopmentFallback: false,
        steps: normalizedSteps,
      });
    }
  }

  return {
    status: 'OK',
    message: `Returned ${normalizedRoutes.length} route(s) from Google Routes API v2.`,
    routesJson: JSON.stringify(normalizedRoutes),
    placesJson: JSON.stringify([]),
  };
};
