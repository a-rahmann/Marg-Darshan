import {
  LatLng,
  PlaceCandidate,
  RouteOption,
  TransportMode,
  WeatherSummary,
} from '../../types/domain';

export const DEV_SAMPLE_PLACES: PlaceCandidate[] = [
  {
    id: 'place-secunderabad-stn',
    label: 'Secunderabad Railway Station',
    address: 'Station Road, Secunderabad, Telangana',
    latitude: 17.4344,
    longitude: 78.5013,
    category: 'Transit',
  },
  {
    id: 'place-nims-hospital',
    label: 'NIMS Hospital, Panjagutta',
    address: 'Punjagutta, Hyderabad, Telangana',
    latitude: 17.4227,
    longitude: 78.4519,
    category: 'Hospital',
  },
  {
    id: 'place-kbr-park',
    label: 'KBR National Park Gate',
    address: 'Jubilee Hills Road No. 2, Hyderabad',
    latitude: 17.4191,
    longitude: 78.4216,
    category: 'Park',
  },
  {
    id: 'place-roastery-cafe',
    label: 'Roastery Coffee House',
    address: 'Banjara Hills Road No. 14, Hyderabad',
    latitude: 17.4175,
    longitude: 78.4366,
    category: 'Cafe',
  },
  {
    id: 'place-apollo-hospital',
    label: 'Apollo Hospitals, Jubilee Hills',
    address: 'Film Nagar, Jubilee Hills, Hyderabad',
    latitude: 17.4156,
    longitude: 78.4126,
    category: 'Hospital',
  },
];

export function getDevFallbackWeather(): WeatherSummary {
  return {
    temperatureC: 26,
    rainProbabilityPct: 15,
    visibilityMeters: 10000,
    conditionLabel: 'Partly cloudy (Dev Sample)',
    advisory:
      'Sample weather preview. Estimated Open-Meteo forecasts connect in Phase 7.',
    isDevelopmentFallback: true,
    fetchedAt: new Date().toISOString(),
  };
}

function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) *
      Math.cos(toRad(b.latitude)) *
      Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(s)));
}

function interpolateLine(start: LatLng, end: LatLng, offsetLat = 0): LatLng[] {
  const mid1: LatLng = {
    latitude: start.latitude + (end.latitude - start.latitude) * 0.33 + offsetLat,
    longitude: start.longitude + (end.longitude - start.longitude) * 0.33,
  };
  const mid2: LatLng = {
    latitude: start.latitude + (end.latitude - start.latitude) * 0.66 + offsetLat,
    longitude: start.longitude + (end.longitude - start.longitude) * 0.66,
  };
  return [start, mid1, mid2, end];
}

export function getDevFallbackRoutes(
  originLabel: string,
  destinationLabel: string,
  mode: TransportMode,
  originCoord?: LatLng,
  destCoord?: LatLng
): RouteOption[] {
  const start: LatLng = originCoord ?? { latitude: 17.3616, longitude: 78.4747 };
  const end: LatLng = destCoord ?? { latitude: 17.4344, longitude: 78.5013 };
  const straightDist = Math.max(400, haversineMeters(start, end));
  const roadDist = Math.round(straightDist * 1.25);
  const baseMinutes = Math.max(
    6,
    Math.round(roadDist / (mode === 'WALK' ? 75 : mode === 'DRIVE' ? 420 : 280))
  );

  return [
    {
      id: 'dev-route-accessible-metro',
      summary: `${mode === 'WALK' ? 'Step-free sidewalk' : 'Step-free Metro + accessible feeder'} to ${destinationLabel}`,
      transportMode: mode,
      durationMinutes: baseMinutes,
      totalDistanceMeters: roadDist,
      walkingDistanceMeters: Math.min(300, Math.round(roadDist * 0.12)),
      departureText: 'Sample dep: Now',
      arrivalText: `Sample arr: +${baseMinutes} min`,
      transfers: mode === 'WALK' || mode === 'DRIVE' ? 0 : 1,
      accessibilityStatus: 'ACCESSIBLE',
      hasKnownStairs: false,
      hasKnownSteepSlopes: false,
      surfaceCondition: 'Sample route anchored to your pinned coordinates',
      fareAmountInr: mode === 'WALK' ? 0 : 35,
      fareStatus: mode === 'WALK' ? 'VERIFIED' : 'APPROXIMATE',
      recommendationReason: '',
      isDevelopmentFallback: true,
      polylinePoints: interpolateLine(start, end, 0),
      steps: [
        {
          id: 'step-1',
          instruction: `Start from ${originLabel} and follow the level path toward ${destinationLabel}.`,
          distanceMeters: Math.round(roadDist * 0.25),
          durationSeconds: Math.round(baseMinutes * 15),
          travelMode: 'WALK',
          hasStairs: false,
          hasSlope: false,
          latitude: start.latitude,
          longitude: start.longitude,
        },
        {
          id: 'step-2',
          instruction:
            mode === 'WALK'
              ? 'Cross at the signalized pedestrian crossing and continue straight.'
              : 'Continue along the accessible main corridor toward your stop.',
          distanceMeters: Math.round(roadDist * 0.55),
          durationSeconds: Math.round(baseMinutes * 30),
          travelMode: mode === 'WALK' ? 'WALK' : mode === 'DRIVE' ? 'DRIVE' : 'TRANSIT',
          hasStairs: false,
          hasSlope: false,
          stopName: mode === 'TRANSIT' ? `${destinationLabel} Stop` : undefined,
        },
        {
          id: 'step-3',
          instruction: `Arrive at ${destinationLabel}.`,
          distanceMeters: Math.round(roadDist * 0.2),
          durationSeconds: Math.round(baseMinutes * 15),
          travelMode: 'WALK',
          hasStairs: false,
          hasSlope: false,
          latitude: end.latitude,
          longitude: end.longitude,
        },
      ],
    },
    {
      id: 'dev-route-footbridge',
      summary: `Direct route via pedestrian footbridge`,
      transportMode: mode,
      durationMinutes: Math.max(5, baseMinutes - 4),
      totalDistanceMeters: Math.round(roadDist * 0.9),
      walkingDistanceMeters: Math.min(750, Math.round(roadDist * 0.25)),
      departureText: 'Sample dep: Now',
      arrivalText: `Sample arr: +${Math.max(5, baseMinutes - 4)} min`,
      transfers: 0,
      accessibilityStatus: 'NOT_ACCESSIBLE',
      hasKnownStairs: true,
      hasKnownSteepSlopes: false,
      surfaceCondition: 'Includes pedestrian stairs/footbridge',
      fareAmountInr: mode === 'WALK' ? 0 : 20,
      fareStatus: mode === 'WALK' ? 'VERIFIED' : 'APPROXIMATE',
      recommendationReason: '',
      isDevelopmentFallback: true,
      polylinePoints: interpolateLine(start, end, 0.002),
      steps: [
        {
          id: 'fb-1',
          instruction: `Head from ${originLabel} toward the footbridge.`,
          distanceMeters: Math.round(roadDist * 0.45),
          durationSeconds: Math.round(baseMinutes * 25),
          travelMode: 'WALK',
          hasStairs: false,
        },
        {
          id: 'fb-2',
          instruction: 'Cross pedestrian footbridge (stairs required).',
          distanceMeters: Math.round(roadDist * 0.45),
          durationSeconds: Math.round(baseMinutes * 25),
          travelMode: 'WALK',
          hasStairs: true,
        },
      ],
    },
    {
      id: 'dev-route-unknown-surface',
      summary: `Alternate road route (accessibility unknown)`,
      transportMode: mode,
      durationMinutes: baseMinutes + 2,
      totalDistanceMeters: Math.round(roadDist * 1.1),
      walkingDistanceMeters: Math.min(450, Math.round(roadDist * 0.18)),
      departureText: 'Sample dep: Now',
      arrivalText: `Sample arr: +${baseMinutes + 2} min`,
      transfers: mode === 'WALK' || mode === 'DRIVE' ? 0 : 1,
      accessibilityStatus: 'UNKNOWN',
      hasKnownStairs: null,
      hasKnownSteepSlopes: null,
      surfaceCondition: 'Surface & ramp availability unknown',
      fareStatus: 'UNAVAILABLE',
      recommendationReason: '',
      isDevelopmentFallback: true,
      polylinePoints: interpolateLine(start, end, -0.002),
      steps: [
        {
          id: 'uk-1',
          instruction: `Follow alternate avenue from ${originLabel}.`,
          distanceMeters: Math.round(roadDist * 0.5),
          durationSeconds: Math.round(baseMinutes * 30),
          travelMode: 'WALK',
          hasStairs: null,
        },
        {
          id: 'uk-2',
          instruction: `Continue toward ${destinationLabel}.`,
          distanceMeters: Math.round(roadDist * 0.6),
          durationSeconds: Math.round(baseMinutes * 35),
          travelMode: mode === 'WALK' ? 'WALK' : 'DRIVE',
          hasStairs: null,
        },
      ],
    },
  ];
}
