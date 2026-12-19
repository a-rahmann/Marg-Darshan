import * as Location from 'expo-location';
import {
  LatLng,
  PlaceCandidate,
  RankingMode,
  RouteOption,
  TransportMode,
} from '../../types/domain';
import { hasLiveAmplifyOutputs } from '../aws/amplifyConfig';
import { getAmplifyDataClient } from '../aws/awsConnectivity';
import {
  computeRoutesWithAwsApiKey,
  isAmazonLocationKeyConfigured,
  searchPlacesWithAwsApiKey,
} from '../aws/amazonLocationClient';
import {
  DEV_SAMPLE_PLACES,
  getDevFallbackRoutes,
} from './devFallbackProvider';

export interface RouteQueryRequest {
  originText: string;
  destinationText: string;
  originLat?: number;
  originLng?: number;
  destinationLat?: number;
  destinationLng?: number;
  transportMode: TransportMode;
  preferLessWalking: boolean;
}

export interface RouteQueryResult {
  routes: RouteOption[];
  source: 'AMAZON_LOCATION_ROUTES' | 'DEVELOPMENT_FALLBACK';
  notice?: string;
}

export interface PlaceSearchResult {
  places: PlaceCandidate[];
  source: 'AMAZON_LOCATION_PLACES' | 'DEVELOPMENT_FALLBACK';
  notice?: string;
}

export interface MappingProvider {
  searchPlaces: (query: string) => Promise<PlaceSearchResult>;
  computeRoutes: (request: RouteQueryRequest) => Promise<RouteQueryResult>;
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  if (raw && typeof raw === 'object') {
    return raw as T;
  }
  return fallback;
}

class AmplifyAwsLocationMappingProvider implements MappingProvider {
  async searchPlaces(query: string): Promise<PlaceSearchResult> {
    const trimmed = query.trim();
    if (!trimmed) {
      return { places: DEV_SAMPLE_PLACES, source: 'DEVELOPMENT_FALLBACK' };
    }

    if (hasLiveAmplifyOutputs()) {
      try {
        const client = getAmplifyDataClient();
        const { data, errors } = await client.queries.planRoutes({
          action: 'SEARCH_PLACES',
          queryText: trimmed,
          originText: 'Current Location',
          destinationText: trimmed,
          transportMode: 'TRANSIT',
        });

        if (!errors?.length && data?.status === 'OK') {
          const parsed = parseJsonSafe<PlaceCandidate[]>(data.placesJson, []);
          return { places: parsed, source: 'AMAZON_LOCATION_PLACES' };
        }
        if (data?.status === 'UNCONFIGURED_API_KEY') {
          const geocoded = await geocodeAddressOnDevice(trimmed);
          return {
            places: geocoded ? [geocoded, ...filterDevPlaces(trimmed)] : filterDevPlaces(trimmed),
            source: 'DEVELOPMENT_FALLBACK',
            notice:
              'Amazon Location GeoPlaces permissions not deployed yet; showing device-geocoded & sample places.',
          };
        }
      } catch {
        // Offline or unauthenticated -> explicit fallback below
      }
    }

    if (isAmazonLocationKeyConfigured()) {
      const near = await getCurrentCoordinatesOnDevice(false);
      const awsPlaces = await searchPlacesWithAwsApiKey(trimmed, near);
      if (awsPlaces.length > 0) {
        return {
          places: awsPlaces,
          source: 'AMAZON_LOCATION_PLACES',
        };
      }
    }

    const geocoded = await geocodeAddressOnDevice(trimmed);
    return {
      places: geocoded ? [geocoded, ...filterDevPlaces(trimmed)] : filterDevPlaces(trimmed),
      source: 'DEVELOPMENT_FALLBACK',
      notice: geocoded
        ? 'Pinned using device geocoder (deploy AWS Amplify + GeoPlaces for cloud place search).'
        : 'Development fallback places shown. Deploy AWS Amplify + GeoPlaces for cloud place search.',
    };
  }

  async computeRoutes(request: RouteQueryRequest): Promise<RouteQueryResult> {
    if (hasLiveAmplifyOutputs()) {
      try {
        const client = getAmplifyDataClient();
        const { data, errors } = await client.queries.planRoutes({
          action: 'ROUTES',
          originText: request.originText,
          destinationText: request.destinationText,
          originLat: request.originLat,
          originLng: request.originLng,
          destinationLat: request.destinationLat,
          destinationLng: request.destinationLng,
          transportMode: request.transportMode,
          preferLessWalking: request.preferLessWalking,
        });

        if (!errors?.length && data?.status === 'OK') {
          const routes = parseJsonSafe<RouteOption[]>(data.routesJson, []);
          if (routes.length > 0) {
            return { routes, source: 'AMAZON_LOCATION_ROUTES' };
          }
          return {
            routes: [],
            source: 'AMAZON_LOCATION_ROUTES',
            notice: 'No routes returned by Amazon Location GeoRoutes for these locations.',
          };
        }

        if (data?.status === 'UNCONFIGURED_API_KEY') {
          return {
            routes: getDevFallbackRoutes(
              request.originText,
              request.destinationText,
              request.transportMode,
              request.originLat != null && request.originLng != null
                ? { latitude: request.originLat, longitude: request.originLng }
                : undefined,
              request.destinationLat != null && request.destinationLng != null
                ? { latitude: request.destinationLat, longitude: request.destinationLng }
                : undefined
            ),
            source: 'DEVELOPMENT_FALLBACK',
            notice:
              'Amazon Location GeoRoutes is not reachable yet; showing sample routes between your pinned locations.',
          };
        }
      } catch {
        // Fall through to explicit dev fallback
      }
    }

    const resolvedOrigin =
      request.originLat != null && request.originLng != null
        ? { latitude: request.originLat, longitude: request.originLng }
        : await getCurrentCoordinatesOnDevice(true);
    const resolvedDest =
      request.destinationLat != null && request.destinationLng != null
        ? { latitude: request.destinationLat, longitude: request.destinationLng }
        : undefined;

    if (isAmazonLocationKeyConfigured() && resolvedOrigin && resolvedDest) {
      const awsRoutes = await computeRoutesWithAwsApiKey({
        origin: resolvedOrigin,
        destination: resolvedDest,
        originLabel: request.originText,
        destinationLabel: request.destinationText,
        transportMode: request.transportMode,
      });
      if (awsRoutes.length > 0) {
        return {
          routes: awsRoutes,
          source: 'AMAZON_LOCATION_ROUTES',
        };
      }
    }

    return {
      routes: getDevFallbackRoutes(
        request.originText,
        request.destinationText,
        request.transportMode,
        resolvedOrigin ?? undefined,
        resolvedDest
      ),
      source: 'DEVELOPMENT_FALLBACK',
      notice:
        'Sample routes anchored to your coordinates (deploy AWS Amplify + Amazon Location GeoRoutes for calculated route geometry).',
    };
  }
}

function filterDevPlaces(query: string): PlaceCandidate[] {
  const lower = query.toLowerCase();
  const matches = DEV_SAMPLE_PLACES.filter(
    (p) =>
      p.label.toLowerCase().includes(lower) ||
      p.address.toLowerCase().includes(lower) ||
      (p.category?.toLowerCase().includes(lower) ?? false)
  );
  return matches.length > 0 ? matches : DEV_SAMPLE_PLACES;
}

export async function geocodeAddressOnDevice(
  address: string
): Promise<PlaceCandidate | null> {
  const query = address.trim();
  if (!query || query.toLowerCase() === 'current location') return null;
  try {
    const results = await Location.geocodeAsync(query);
    const first = results[0];
    if (!first) return null;
    return {
      id: `geocoded-${query.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      label: query,
      address: `${query} (${first.latitude.toFixed(4)}, ${first.longitude.toFixed(4)})`,
      latitude: first.latitude,
      longitude: first.longitude,
    };
  } catch {
    return null;
  }
}

export async function getCurrentCoordinatesOnDevice(
  promptIfNeeded = false
): Promise<LatLng | null> {
  try {
    let perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== 'granted' && promptIfNeeded) {
      perm = await Location.requestForegroundPermissionsAsync();
    }
    if (perm.status !== 'granted') return null;
    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
    };
  } catch {
    return null;
  }
}

const providerInstance: MappingProvider = new AmplifyAwsLocationMappingProvider();

export function getMappingProvider(): MappingProvider {
  return providerInstance;
}

export async function recordPlannedJourneyInAws(params: {
  originLabel: string;
  originLat?: number;
  originLng?: number;
  destinationLabel: string;
  destinationLat?: number;
  destinationLng?: number;
  transportMode: TransportMode;
  rankingMode: RankingMode;
  selectedRoute: RouteOption;
}): Promise<void> {
  if (!hasLiveAmplifyOutputs()) return;
  try {
    const client = getAmplifyDataClient();
    await client.models.Journey.create({
      originLabel: params.originLabel,
      originLat: params.originLat,
      originLng: params.originLng,
      destinationLabel: params.destinationLabel,
      destinationLat: params.destinationLat,
      destinationLng: params.destinationLng,
      transportMode: params.transportMode,
      rankingMode: params.rankingMode,
      selectedRouteJson: JSON.stringify({
        id: params.selectedRoute.id,
        summary: params.selectedRoute.summary,
        durationMinutes: params.selectedRoute.durationMinutes,
        walkingDistanceMeters: params.selectedRoute.walkingDistanceMeters,
      }),
      status: 'ACTIVE',
    });
  } catch {
    // Non-blocking: local navigation continues even if cloud log fails offline
  }
}
