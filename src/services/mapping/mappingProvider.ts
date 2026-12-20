import { Alert } from 'react-native';
import * as Location from 'expo-location';
import {
  LatLng,
  PlaceCandidate,
  RankingMode,
  RouteOption,
  TransitFilterType,
  TransportMode,
} from '../../types/domain';
import { hasLiveAmplifyOutputs } from '../aws/amplifyConfig';
import { getAmplifyDataClient } from '../aws/awsConnectivity';
import {
  computeRoutesWithAwsApiKey,
  isAmazonLocationKeyConfigured,
  reverseGeocodeWithAwsApiKey,
  searchNearbyTransitStopsWithAwsApiKey,
  searchPlacesWithAwsApiKey,
  suggestPlacesWithAwsApiKey,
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
  suggestPlaces: (query: string, signal?: AbortSignal) => Promise<PlaceSearchResult>;
  searchPlaces: (query: string, signal?: AbortSignal) => Promise<PlaceSearchResult>;
  computeRoutes: (request: RouteQueryRequest) => Promise<RouteQueryResult>;
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  let current: unknown = raw;
  for (let i = 0; i < 3 && typeof current === 'string'; i += 1) {
    const trimmed = current.trim();
    if (!trimmed) return fallback;
    try {
      current = JSON.parse(trimmed);
    } catch {
      return fallback;
    }
  }
  if (current && typeof current === 'object') {
    return current as T;
  }
  return fallback;
}

function parseJsonArraySafe<T>(raw: unknown): T[] {
  const parsed = parseJsonSafe<unknown>(raw, []);
  return Array.isArray(parsed) ? (parsed as T[]) : [];
}

class AmplifyAwsLocationMappingProvider implements MappingProvider {
  async suggestPlaces(query: string, signal?: AbortSignal): Promise<PlaceSearchResult> {
    const trimmed = query.trim();
    if (!trimmed) {
      return { places: DEV_SAMPLE_PLACES, source: 'DEVELOPMENT_FALLBACK' };
    }

    if (isAmazonLocationKeyConfigured()) {
      const near = await getCurrentCoordinatesOnDevice(false);
      const awsSuggest = await suggestPlacesWithAwsApiKey(trimmed, near, signal);
      if (awsSuggest.places.length > 0) {
        return {
          places: awsSuggest.places,
          source: 'AMAZON_LOCATION_PLACES',
        };
      }
      if (signal?.aborted) {
        return { places: [], source: 'AMAZON_LOCATION_PLACES' };
      }
      const awsSearch = await searchPlacesWithAwsApiKey(trimmed, near, signal);
      if (awsSearch.places.length > 0) {
        return {
          places: awsSearch.places,
          source: 'AMAZON_LOCATION_PLACES',
        };
      }
    }

    return this.searchPlaces(trimmed, signal);
  }

  async searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceSearchResult> {
    const trimmed = query.trim();
    if (!trimmed) {
      return { places: DEV_SAMPLE_PLACES, source: 'DEVELOPMENT_FALLBACK' };
    }

    let directPlacesNotice: string | undefined;
    if (isAmazonLocationKeyConfigured()) {
      const near = await getCurrentCoordinatesOnDevice(false);
      const awsPlaces = await searchPlacesWithAwsApiKey(trimmed, near, signal);
      if (awsPlaces.places.length > 0) {
        return {
          places: awsPlaces.places,
          source: 'AMAZON_LOCATION_PLACES',
        };
      }
      if (awsPlaces.errorStatus === 403) {
        directPlacesNotice =
          'Amazon Location API key lacks geo-places:SearchText permission (403); using device geocoder & sample places.';
      }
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
          const parsed = parseJsonArraySafe<PlaceCandidate>(data.placesJson);
          if (parsed.length > 0) {
            return { places: parsed, source: 'AMAZON_LOCATION_PLACES' };
          }
        }
      } catch {
        // Offline or unauthenticated -> explicit fallback below
      }
    }

    const geocoded = await geocodeAddressOnDevice(trimmed);
    return {
      places: geocoded ? [geocoded, ...filterDevPlaces(trimmed)] : filterDevPlaces(trimmed),
      source: 'DEVELOPMENT_FALLBACK',
      notice:
        directPlacesNotice ??
        (geocoded
          ? 'Pinned using device geocoder (deploy AWS Amplify or add geo-places permission to API key).'
          : 'Development fallback places shown. Deploy AWS Amplify or add geo-places permission to API key.'),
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
          const routes = parseJsonArraySafe<RouteOption>(data.routesJson);
          if (routes.length > 0) {
            return { routes, source: 'AMAZON_LOCATION_ROUTES' };
          }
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

    let directRouteNotice: string | undefined;
    if (isAmazonLocationKeyConfigured() && resolvedOrigin && resolvedDest) {
      const awsRoutes = await computeRoutesWithAwsApiKey({
        origin: resolvedOrigin,
        destination: resolvedDest,
        originLabel: request.originText,
        destinationLabel: request.destinationText,
        transportMode: request.transportMode,
      });
      if (awsRoutes.routes.length > 0) {
        return {
          routes: awsRoutes.routes,
          source: 'AMAZON_LOCATION_ROUTES',
        };
      }
      if (awsRoutes.errorStatus === 403) {
        directRouteNotice =
          'Amazon Location API key lacks geo-routes:CalculateRoutes permission (403); showing sample routes. Enable geo-routes on the key or deploy AWS Amplify.';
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
        directRouteNotice ??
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

let cachedDeviceCoords: LatLng | null = null;
let cachedDeviceCoordsAt = 0;
const COORDS_CACHE_TTL_MS = 45000;

function confirmLocationPrompt(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'Allow Location Access',
      'Margdarshan uses your location to center the map, find nearby transit, and provide live navigation.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Allow', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}

export async function getCurrentCoordinatesOnDevice(
  promptIfNeeded = false
): Promise<LatLng | null> {
  if (!promptIfNeeded && cachedDeviceCoords && Date.now() - cachedDeviceCoordsAt < COORDS_CACHE_TTL_MS) {
    return cachedDeviceCoords;
  }
  try {
    let perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== 'granted' && promptIfNeeded) {
      const userAllowed = await confirmLocationPrompt();
      if (!userAllowed) return cachedDeviceCoords;
      perm = await Location.requestForegroundPermissionsAsync();
    }
    if (perm.status !== 'granted') return cachedDeviceCoords;
    if (!promptIfNeeded) {
      const last = await Location.getLastKnownPositionAsync();
      if (last) {
        cachedDeviceCoords = {
          latitude: last.coords.latitude,
          longitude: last.coords.longitude,
        };
        cachedDeviceCoordsAt = Date.now();
        return cachedDeviceCoords;
      }
    }
    const getPosWithTimeout = () =>
      Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('GPS timeout')), 5000)
        ),
      ]);

    try {
      const pos = await getPosWithTimeout();
      cachedDeviceCoords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      cachedDeviceCoordsAt = Date.now();
      return cachedDeviceCoords;
    } catch {
      const last = await Location.getLastKnownPositionAsync();
      if (last) {
        cachedDeviceCoords = {
          latitude: last.coords.latitude,
          longitude: last.coords.longitude,
        };
        cachedDeviceCoordsAt = Date.now();
        return cachedDeviceCoords;
      }
      return cachedDeviceCoords;
    }
  } catch {
    return cachedDeviceCoords;
  }
}

/**
 * Resolves GPS/tapped coordinates to a human-readable place name using
 * Amazon Location GeoPlaces ReverseGeocode with device-native fallback.
 */
export async function reverseGeocodePlace(
  coord: LatLng,
  fallbackLabel = 'Pinned Location'
): Promise<PlaceCandidate> {
  if (isAmazonLocationKeyConfigured()) {
    const awsPlace = await reverseGeocodeWithAwsApiKey(coord);
    if (awsPlace) {
      return awsPlace;
    }
  }

  try {
    const [devicePlace] = await Location.reverseGeocodeAsync(coord);
    if (devicePlace) {
      const shortParts = [
        devicePlace.name,
        devicePlace.street,
        devicePlace.district,
        devicePlace.city,
      ]
        .map((p) => p?.trim())
        .filter((p): p is string => Boolean(p));

      const uniqueShort: string[] = [];
      for (const part of shortParts) {
        if (!uniqueShort.some((u) => u.toLowerCase() === part.toLowerCase())) {
          uniqueShort.push(part);
        }
        if (uniqueShort.length >= 2) break;
      }

      const fullParts = [
        devicePlace.name,
        devicePlace.street,
        devicePlace.district,
        devicePlace.city,
        devicePlace.region,
        devicePlace.postalCode,
      ]
        .map((p) => p?.trim())
        .filter((p): p is string => Boolean(p));

      const uniqueFull: string[] = [];
      for (const part of fullParts) {
        if (!uniqueFull.some((u) => u.toLowerCase() === part.toLowerCase())) {
          uniqueFull.push(part);
        }
      }

      if (uniqueShort.length > 0) {
        return {
          id: `rev-${coord.latitude.toFixed(5)}-${coord.longitude.toFixed(5)}`,
          label: uniqueShort.join(', '),
          address: uniqueFull.join(', ') || uniqueShort.join(', '),
          latitude: coord.latitude,
          longitude: coord.longitude,
          category: fallbackLabel,
        };
      }
    }
  } catch {
    // Device reverse geocoder may be offline
  }

  const coordText = `${coord.latitude.toFixed(5)}, ${coord.longitude.toFixed(5)}`;
  return {
    id: `pin-${coord.latitude.toFixed(5)}-${coord.longitude.toFixed(5)}`,
    label: fallbackLabel,
    address: coordText,
    latitude: coord.latitude,
    longitude: coord.longitude,
    category: fallbackLabel,
  };
}

/**
 * Retrieves nearby bus stops, metro stations, and railway stations.
 */
export async function fetchNearbyTransitStops(
  coord: LatLng,
  filterType: TransitFilterType = 'ALL',
  radiusMeters = 3000
): Promise<PlaceSearchResult> {
  if (isAmazonLocationKeyConfigured()) {
    const awsRes = await searchNearbyTransitStopsWithAwsApiKey(
      coord,
      filterType,
      radiusMeters
    );
    if (awsRes.places.length > 0) {
      return {
        places: awsRes.places,
        source: 'AMAZON_LOCATION_PLACES',
      };
    }
    if (awsRes.errorStatus === 403) {
      return {
        places: DEV_SAMPLE_PLACES.filter((p) => p.category === 'Transit'),
        source: 'DEVELOPMENT_FALLBACK',
        notice:
          'Amazon Location API key lacks geo-places:SearchNearby permission (403); showing sample transit stops.',
      };
    }
  }

  return {
    places: DEV_SAMPLE_PLACES.filter((p) => p.category === 'Transit'),
    source: 'DEVELOPMENT_FALLBACK',
    notice: 'Showing sample transit stops (live stops load with Amazon Location GeoPlaces).',
  };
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
