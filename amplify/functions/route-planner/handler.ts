import {
  GeoPlacesClient,
  GeocodeCommand,
  SearchTextCommand,
} from '@aws-sdk/client-geo-places';
import {
  CalculateRoutesCommand,
  GeoRoutesClient,
  type Route,
  type RouteLeg,
  type RouteTravelMode,
} from '@aws-sdk/client-geo-routes';
import type { Schema } from '../../data/resource';

interface LatLng {
  latitude: number;
  longitude: number;
}

interface OsmSummary {
  hasSteps: boolean;
  hasWheelchairYes: boolean;
  hasSteepIncline: boolean;
  hasTags: boolean;
}

const REGION =
  process.env.AWS_LOCATION_REGION || process.env.AWS_REGION || 'ap-south-1';

const placesClient = new GeoPlacesClient({ region: REGION });
const routesClient = new GeoRoutesClient({ region: REGION });

function formatTimeShort(iso?: string): string | undefined {
  if (!iso) return undefined;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return undefined;
  return dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function resolvePosition(
  places: GeoPlacesClient,
  text: string,
  lat?: number | null,
  lng?: number | null
): Promise<[number, number] | null> {
  if (lat != null && lng != null) {
    return [lng, lat];
  }
  const clean = text.trim();
  if (!clean) return null;

  const res = await places.send(
    new GeocodeCommand({
      QueryText: clean,
      MaxResults: 1,
    })
  );
  const pos = res.ResultItems?.[0]?.Position;
  if (pos && pos.length >= 2) {
    return [pos[0], pos[1]];
  }
  return null;
}

async function queryOsmAccessibility(bounds: {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}): Promise<OsmSummary> {
  const emptySummary: OsmSummary = {
    hasSteps: false,
    hasWheelchairYes: false,
    hasSteepIncline: false,
    hasTags: false,
  };
  if (process.env.ENABLE_OSM_ENRICHMENT !== 'true') {
    return emptySummary;
  }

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
      return emptySummary;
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
    // Optional enrichment must never block Amazon Location route responses.
    return emptySummary;
  } finally {
    clearTimeout(timer);
  }
}

function extractStepsFromLeg(
  leg: RouteLeg,
  routeCounter: number,
  legIndex: number,
  legLine: LatLng[]
) {
  const steps: {
    id: string;
    instruction: string;
    distanceMeters: number;
    durationSeconds: number;
    travelMode: 'WALK' | 'TRANSIT' | 'DRIVE';
    hasStairs: boolean | null;
    hasSlope: boolean | null;
    stopName?: string;
    latitude?: number;
    longitude?: number;
  }[] = [];

  const pushStep = (
    instruction: string | undefined,
    distance: number | undefined,
    duration: number | undefined,
    travelMode: 'WALK' | 'TRANSIT' | 'DRIVE',
    geometryOffset?: number,
    stopName?: string
  ) => {
    const cleanText = instruction?.trim() || 'Continue along route';
    const point =
      geometryOffset != null && legLine[geometryOffset]
        ? legLine[geometryOffset]
        : legLine[0];
    steps.push({
      id: `step-${routeCounter}-${legIndex}-${steps.length}`,
      instruction: cleanText,
      distanceMeters: Math.round(distance ?? 0),
      durationSeconds: Math.round(duration ?? 0),
      travelMode,
      hasStairs: /\b(stairs|staircase|stairway|footbridge|steps)\b/i.test(cleanText)
        ? true
        : null,
      hasSlope: null,
      stopName,
      latitude: point?.latitude,
      longitude: point?.longitude,
    });
  };

  if (leg.PedestrianLegDetails) {
    const d = leg.PedestrianLegDetails;
    for (const s of d.TravelSteps ?? []) {
      pushStep(s.Instruction, s.Distance, s.Duration, 'WALK', s.GeometryOffset);
    }
    for (const s of d.AfterTravelSteps ?? []) {
      pushStep(s.Instruction, 0, s.Duration, 'WALK');
    }
  }

  if (leg.VehicleLegDetails) {
    const d = leg.VehicleLegDetails;
    for (const s of d.TravelSteps ?? []) {
      pushStep(s.Instruction, s.Distance, s.Duration, 'DRIVE', s.GeometryOffset);
    }
    for (const s of d.AfterTravelSteps ?? []) {
      pushStep(s.Instruction, 0, s.Duration, 'DRIVE');
    }
  }

  if (leg.TransitLegDetails) {
    const d = leg.TransitLegDetails;
    for (const s of d.BeforeTravelSteps ?? []) {
      pushStep(s.Instruction, 0, s.Duration, 'WALK');
    }
    const stopName = d.Arrival?.Place?.Name ?? d.Departure?.Place?.Name;
    if ((d.TravelSteps ?? []).length > 0) {
      for (const s of d.TravelSteps ?? []) {
        pushStep(
          s.Instruction ?? (stopName ? `Ride transit toward ${stopName}` : 'Ride transit'),
          s.Distance,
          s.Duration,
          'TRANSIT',
          s.GeometryOffset,
          stopName
        );
      }
    } else {
      pushStep(
        stopName ? `Take transit to ${stopName}` : 'Take transit leg',
        d.Summary?.Overview?.Distance,
        d.Summary?.Overview?.Duration ?? d.Summary?.TravelOnly?.Duration,
        'TRANSIT',
        0,
        stopName
      );
    }
    for (const s of d.AfterTravelSteps ?? []) {
      pushStep(s.Instruction, 0, s.Duration, 'WALK');
    }
  }

  return steps;
}

function normalizeAwsRoute(
  awsRoute: Route,
  requestedMode: string,
  resolvedTravelMode: RouteTravelMode,
  destinationText: string,
  osmSummary: OsmSummary,
  routeCounter: number
) {
  const legs = awsRoute.Legs ?? [];
  const allPolylinePoints: LatLng[] = [];
  const allSteps: ReturnType<typeof extractStepsFromLeg> = [];

  let totalDistanceMeters = awsRoute.Summary?.Distance ?? 0;
  let totalDurationSeconds = awsRoute.Summary?.Duration ?? 0;
  let walkingDistanceMeters = 0;
  let transitLegCount = 0;
  let firstDep: string | undefined;
  let lastArr: string | undefined;
  let instructionMentionsStairs = false;

  legs.forEach((leg, legIndex) => {
    const lineCoords: LatLng[] = (leg.Geometry?.LineString ?? [])
      .filter((pt) => pt.length >= 2)
      .map((pt) => ({ latitude: pt[1], longitude: pt[0] }));
    allPolylinePoints.push(...lineCoords);

    const legSteps = extractStepsFromLeg(leg, routeCounter, legIndex, lineCoords);
    for (const st of legSteps) {
      if (st.travelMode === 'WALK') walkingDistanceMeters += st.distanceMeters;
      if (st.hasStairs === true) instructionMentionsStairs = true;
      allSteps.push(st);
    }

    if (leg.PedestrianLegDetails) {
      const ov = leg.PedestrianLegDetails.Summary?.Overview;
      const to = leg.PedestrianLegDetails.Summary?.TravelOnly;
      if (!awsRoute.Summary?.Distance) totalDistanceMeters += ov?.Distance ?? 0;
      if (!awsRoute.Summary?.Duration) {
        totalDurationSeconds += ov?.Duration ?? to?.Duration ?? 0;
      }
      if (legSteps.length === 0) walkingDistanceMeters += ov?.Distance ?? 0;
    }

    if (leg.VehicleLegDetails) {
      const ov = leg.VehicleLegDetails.Summary?.Overview;
      const to = leg.VehicleLegDetails.Summary?.TravelOnly;
      if (!awsRoute.Summary?.Distance) totalDistanceMeters += ov?.Distance ?? 0;
      if (!awsRoute.Summary?.Duration) {
        totalDurationSeconds += ov?.Duration ?? to?.Duration ?? 0;
      }
    }

    if (leg.TransitLegDetails) {
      transitLegCount += 1;
      const ov = leg.TransitLegDetails.Summary?.Overview;
      const to = leg.TransitLegDetails.Summary?.TravelOnly;
      if (!awsRoute.Summary?.Distance) totalDistanceMeters += ov?.Distance ?? 0;
      if (!awsRoute.Summary?.Duration) {
        totalDurationSeconds += ov?.Duration ?? to?.Duration ?? 0;
      }
      const dep = formatTimeShort(leg.TransitLegDetails.Departure?.Time);
      const arr = formatTimeShort(leg.TransitLegDetails.Arrival?.Time);
      if (dep && !firstDep) firstDep = dep;
      if (arr) lastArr = arr;
    }
  });

  const roadLabel = awsRoute.MajorRoadLabels?.[0]?.RoadName?.Value;
  const durationMinutes = Math.max(1, Math.round(totalDurationSeconds / 60));
  // Do not infer confirmed route-wide accessibility from bounding-box OSM tags alone.
  const hasKnownStairs: boolean | null = instructionMentionsStairs ? true : null;

  const accessibilityStatus: 'ACCESSIBLE' | 'PARTIAL' | 'NOT_ACCESSIBLE' | 'UNKNOWN' =
    instructionMentionsStairs
      ? 'NOT_ACCESSIBLE'
      : osmSummary.hasSteps || osmSummary.hasSteepIncline
        ? 'PARTIAL'
        : 'UNKNOWN';

  const tollTotal = awsRoute.Summary?.Tolls?.Total;
  const hasTollFare = tollTotal?.Value != null;

  return {
    id: `aws-${resolvedTravelMode.toLowerCase()}-${routeCounter}`,
    summary: roadLabel
      ? `${resolvedTravelMode} via ${roadLabel} to ${destinationText}`
      : `${resolvedTravelMode} route to ${destinationText}`,
    transportMode:
      requestedMode === 'MULTIMODAL'
        ? 'MULTIMODAL'
        : resolvedTravelMode === 'Pedestrian'
          ? 'WALK'
          : resolvedTravelMode === 'Car'
            ? 'DRIVE'
            : 'TRANSIT',
    durationMinutes,
    totalDistanceMeters: Math.round(totalDistanceMeters),
    walkingDistanceMeters: Math.round(walkingDistanceMeters),
    departureText: firstDep ? `Est. dep ${firstDep}` : 'Depart now',
    arrivalText: lastArr ? `Est. arr ${lastArr}` : `Est. ${durationMinutes} min`,
    transfers: Math.max(0, transitLegCount - 1),
    accessibilityStatus,
    hasKnownStairs,
    hasKnownSteepSlopes: osmSummary.hasSteepIncline ? true : null,
    surfaceCondition: osmSummary.hasTags
      ? osmSummary.hasWheelchairYes
        ? 'Optional OSM corridor tags found nearby (unverified for full path)'
        : 'Limited optional OSM corridor tags; verify path conditions'
      : 'Accessibility surface data unknown',
    fareAmountInr: hasTollFare ? tollTotal.Value : undefined,
    fareCurrency: hasTollFare ? tollTotal.Currency : undefined,
    fareStatus: hasTollFare
      ? tollTotal.Estimate
        ? 'APPROXIMATE'
        : 'VERIFIED'
      : 'UNAVAILABLE',
    polylinePoints: allPolylinePoints,
    recommendationReason: '',
    isDevelopmentFallback: false,
    steps: allSteps,
  };
}

export const handler: Schema['planRoutes']['functionHandler'] = async (event) => {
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
  } = event.arguments;

  // 1. Place search via Amazon Location Service GeoPlaces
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

    try {
      const biasLngLat: [number, number] =
        originLng != null && originLat != null
          ? [originLng, originLat]
          : [78.4867, 17.385];

      const res = await placesClient.send(
        new SearchTextCommand({
          QueryText: searchQuery,
          MaxResults: 6,
          BiasPosition: biasLngLat,
        })
      );

      const places = (res.ResultItems ?? [])
        .filter((item) => item.Position && item.Position.length >= 2)
        .map((item, idx) => ({
          id: item.PlaceId ?? `aws-place-${idx}`,
          label: item.Title ?? item.Address?.Label ?? searchQuery,
          address: item.Address?.Label ?? '',
          latitude: item.Position?.[1] ?? 0,
          longitude: item.Position?.[0] ?? 0,
        }));

      return {
        status: 'OK',
        message: `Found ${places.length} place matches via Amazon Location GeoPlaces (${REGION}).`,
        placesJson: JSON.stringify(places),
        routesJson: JSON.stringify([]),
      };
    } catch (err) {
      return {
        status: 'PROVIDER_ERROR',
        message:
          err instanceof Error ? err.message : 'GeoPlaces SearchText request failed.',
        placesJson: JSON.stringify([]),
        routesJson: JSON.stringify([]),
      };
    }
  }

  // 2. Resolve Origin & Destination WGS84 coordinates via GeoPlaces Geocode if needed
  let originPos: [number, number] | null = null;
  let destPos: [number, number] | null = null;
  try {
    [originPos, destPos] = await Promise.all([
      resolvePosition(placesClient, originText, originLat, originLng),
      resolvePosition(placesClient, destinationText, destinationLat, destinationLng),
    ]);
  } catch (err) {
    return {
      status: 'PROVIDER_ERROR',
      message:
        err instanceof Error ? err.message : 'Failed to geocode origin or destination.',
      routesJson: JSON.stringify([]),
      placesJson: JSON.stringify([]),
    };
  }

  if (!originPos || !destPos) {
    return {
      status: 'INVALID_LOCATIONS',
      message: 'Could not resolve coordinates for origin or destination.',
      routesJson: JSON.stringify([]),
      placesJson: JSON.stringify([]),
    };
  }

  // 3. Calculate routes via Amazon Location Service GeoRoutes
  const modesToQuery: RouteTravelMode[] =
    transportMode === 'WALK'
      ? ['Pedestrian']
      : transportMode === 'DRIVE'
        ? ['Car']
        : transportMode === 'MULTIMODAL'
          ? ['Intermodal', 'Car']
          : ['Transit', 'Pedestrian'];

  const routeCalls = await Promise.allSettled(
    modesToQuery.map(async (mode) => {
      const response = await routesClient.send(
        new CalculateRoutesCommand({
          Origin: originPos,
          Destination: destPos,
          TravelMode: mode,
          LegGeometryFormat: 'Simple',
          LegAdditionalFeatures: ['Summary', 'TravelStepInstructions'],
          TravelStepType: 'Default',
          MaxAlternatives: 2,
          DepartNow: true,
        })
      );
      return { mode, routes: response.Routes ?? [] };
    })
  );

  const pad = 0.004;
  const osmSummary = await queryOsmAccessibility({
    minLat: Math.min(originPos[1], destPos[1]) - pad,
    minLng: Math.min(originPos[0], destPos[0]) - pad,
    maxLat: Math.max(originPos[1], destPos[1]) + pad,
    maxLng: Math.max(originPos[0], destPos[0]) + pad,
  });

  const normalizedRoutes: ReturnType<typeof normalizeAwsRoute>[] = [];
  let routeCounter = 0;

  for (const outcome of routeCalls) {
    if (outcome.status !== 'fulfilled') continue;
    for (const r of outcome.value.routes) {
      routeCounter += 1;
      normalizedRoutes.push(
        normalizeAwsRoute(
          r,
          transportMode,
          outcome.value.mode,
          destinationText,
          osmSummary,
          routeCounter
        )
      );
    }
  }

  return {
    status: 'OK',
    message: `Returned ${normalizedRoutes.length} route(s) from Amazon Location GeoRoutes (${REGION}).`,
    routesJson: JSON.stringify(normalizedRoutes),
    placesJson: JSON.stringify([]),
  };
};
