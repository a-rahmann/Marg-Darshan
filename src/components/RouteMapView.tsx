import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TurboModuleRegistry,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type {
  CameraRef,
  LayerProps,
  MapRef,
} from '@maplibre/maplibre-react-native';
import { LatLng, MapTypeOption, PlaceCandidate } from '../types/domain';
import { useAppTheme } from '../theme/ThemeContext';
import { useAppState } from '../context/AppContext';
import {
  fetchNearbyTransitStops,
  getCurrentCoordinatesOnDevice,
} from '../services/mapping/mappingProvider';
import { MapLayersSheet } from './MapLayersSheet';

interface RouteMapViewProps {
  origin?: LatLng;
  destination?: LatLng;
  userLocation?: LatLng;
  polylinePoints?: LatLng[];
  height?: number;
  fillParent?: boolean;
  followUser?: boolean;
  showsUserLocation?: boolean;
  showRecenterButton?: boolean;
  showLayersButton?: boolean;
  recenterNonce?: number;
  onSelectCoordinate?: (coord: LatLng) => void;
  onSelectPlace?: (place: PlaceCandidate) => void;
}

const DEFAULT_CENTER: LatLng = {
  latitude: 17.385,
  longitude: 78.4867,
};

type MapLibreModule = typeof import('@maplibre/maplibre-react-native');

/**
 * Guard native module resolution before requiring MapLibre so Expo Go
 * does not crash at bundle load time when MLRNMapViewModule is absent.
 */
function loadMapLibreSafely(): MapLibreModule | null {
  try {
    if (TurboModuleRegistry.get('MLRNMapViewModule') == null) {
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@maplibre/maplibre-react-native') as MapLibreModule;
  } catch {
    return null;
  }
}

export function buildAwsMapStyleUrl(
  awsRegion: string,
  locationApiKey: string,
  mapType: MapTypeOption,
  highContrast: boolean
): string {
  if (!locationApiKey) return '';
  const colorScheme = highContrast ? 'Dark' : 'Light';
  const query =
    mapType === 'Standard' || mapType === 'Monochrome'
      ? `color-scheme=${colorScheme}&variant=Default`
      : 'variant=Default';
  return `https://maps.geo.${awsRegion}.amazonaws.com/v2/styles/${mapType}/descriptor?${query}&key=${encodeURIComponent(
    locationApiKey
  )}`;
}

export function RouteMapView({
  origin,
  destination,
  userLocation,
  polylinePoints,
  height = 240,
  fillParent = false,
  followUser = false,
  showsUserLocation = true,
  showRecenterButton = true,
  showLayersButton = false,
  recenterNonce = 0,
  onSelectCoordinate,
  onSelectPlace,
}: RouteMapViewProps) {
  const theme = useAppTheme();
  const { profile, favoritePlaces, reports, mapType, mapDetails } = useAppState();
  const mapRef = useRef<MapRef | null>(null);
  const cameraRef = useRef<CameraRef | null>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [transitStops, setTransitStops] = useState<PlaceCandidate[]>([]);
  const lastTransitAnchorRef = useRef<LatLng | null>(null);
  const hasTransitStopsRef = useRef(false);

  const awsRegion = process.env.EXPO_PUBLIC_AWS_REGION || 'ap-south-1';
  const locationApiKey =
    process.env.EXPO_PUBLIC_AWS_LOCATION_API_KEY?.trim() || '';

  const mapLibre = useMemo(() => loadMapLibreSafely(), []);

  const anchor =
    userLocation ?? destination ?? origin ?? polylinePoints?.[0] ?? DEFAULT_CENTER;
  const anchorLat = anchor.latitude;
  const anchorLng = anchor.longitude;

  useEffect(() => {
    if (!mapDetails.showTransitStops) {
      return;
    }
    const prev = lastTransitAnchorRef.current;
    if (
      prev &&
      Math.abs(prev.latitude - anchorLat) < 0.004 &&
      Math.abs(prev.longitude - anchorLng) < 0.004 &&
      hasTransitStopsRef.current
    ) {
      return;
    }
    let active = true;
    const coord = { latitude: anchorLat, longitude: anchorLng };
    lastTransitAnchorRef.current = coord;
    void fetchNearbyTransitStops(coord, 'ALL', 2500).then((res) => {
      if (active) {
        hasTransitStopsRef.current = res.places.length > 0;
        setTransitStops(res.places);
      }
    });
    return () => {
      active = false;
    };
  }, [anchorLat, anchorLng, mapDetails.showTransitStops]);

  const mapStyleUrl = useMemo(
    () => buildAwsMapStyleUrl(awsRegion, locationApiKey, mapType, theme.highContrast),
    [awsRegion, locationApiKey, mapType, theme.highContrast]
  );

  const activePitch = mapDetails.enable3DPitch ? 45 : 0;

  const routeGeoJson = useMemo(() => {
    const coords: [number, number][] = (polylinePoints ?? []).map((p) => [
      p.longitude,
      p.latitude,
    ]);
    if (coords.length < 2 && origin && destination) {
      coords.push(
        [origin.longitude, origin.latitude],
        [destination.longitude, destination.latitude]
      );
    }
    return {
      type: 'FeatureCollection' as const,
      features:
        coords.length >= 2
          ? [
              {
                type: 'Feature' as const,
                properties: {},
                geometry: {
                  type: 'LineString' as const,
                  coordinates: coords,
                },
              },
            ]
          : [],
    };
  }, [destination, origin, polylinePoints]);

  const pinsGeoJson = useMemo(() => {
    const features: {
      type: 'Feature';
      properties: { kind: string; color: string };
      geometry: { type: 'Point'; coordinates: [number, number] };
    }[] = [];

    if (origin) {
      features.push({
        type: 'Feature',
        properties: { kind: 'Start', color: theme.colors.primary },
        geometry: {
          type: 'Point',
          coordinates: [origin.longitude, origin.latitude],
        },
      });
    }
    if (destination) {
      features.push({
        type: 'Feature',
        properties: { kind: 'Destination', color: theme.colors.danger },
        geometry: {
          type: 'Point',
          coordinates: [destination.longitude, destination.latitude],
        },
      });
    }
    return {
      type: 'FeatureCollection' as const,
      features,
    };
  }, [destination, origin, theme.colors.danger, theme.colors.primary]);

  const detailsGeoJson = useMemo(() => {
    const features: {
      type: 'Feature';
      properties: { color: string; radius: number };
      geometry: { type: 'Point'; coordinates: [number, number] };
    }[] = [];

    if (mapDetails.showAccessibilityReports) {
      for (const r of reports) {
        if (r.verificationStatus === 'RESOLVED' || r.verificationStatus === 'EXPIRED') {
          continue;
        }
        features.push({
          type: 'Feature',
          properties: {
            color: r.verificationStatus === 'CONFIRMED' ? '#D92D20' : '#D97706',
            radius: 6,
          },
          geometry: {
            type: 'Point',
            coordinates: [r.longitude, r.latitude],
          },
        });
      }
    }

    if (mapDetails.showSavedPlaces) {
      const home = profile.personal.homeAddress;
      if (home?.latitude != null && home?.longitude != null) {
        features.push({
          type: 'Feature',
          properties: { color: '#7C3AED', radius: 7 },
          geometry: {
            type: 'Point',
            coordinates: [home.longitude, home.latitude],
          },
        });
      }
      for (const fav of favoritePlaces) {
        features.push({
          type: 'Feature',
          properties: { color: '#7C3AED', radius: 6 },
          geometry: {
            type: 'Point',
            coordinates: [fav.longitude, fav.latitude],
          },
        });
      }
    }

    if (mapDetails.showTransitStops) {
      for (const stop of transitStops) {
        const cat = stop.category?.toLowerCase() ?? '';
        const color = cat.includes('metro')
          ? '#0F766E'
          : cat.includes('rail')
            ? '#4338CA'
            : '#0284C7';
        features.push({
          type: 'Feature',
          properties: { color, radius: 6.5 },
          geometry: {
            type: 'Point',
            coordinates: [stop.longitude, stop.latitude],
          },
        });
      }
    }

    return {
      type: 'FeatureCollection' as const,
      features,
    };
  }, [
    favoritePlaces,
    mapDetails.showAccessibilityReports,
    mapDetails.showSavedPlaces,
    mapDetails.showTransitStops,
    profile.personal.homeAddress,
    reports,
    transitStops,
  ]);

  const fitRouteCoordinates = () => {
    const coords: LatLng[] = [];
    if (polylinePoints && polylinePoints.length > 0) {
      coords.push(...polylinePoints);
    }
    if (origin) coords.push(origin);
    if (destination) coords.push(destination);
    if (userLocation && coords.length === 0) coords.push(userLocation);

    if (coords.length >= 2 && cameraRef.current) {
      let west = coords[0].longitude;
      let east = coords[0].longitude;
      let south = coords[0].latitude;
      let north = coords[0].latitude;
      for (const c of coords) {
        if (c.longitude < west) west = c.longitude;
        if (c.longitude > east) east = c.longitude;
        if (c.latitude < south) south = c.latitude;
        if (c.latitude > north) north = c.latitude;
      }
      cameraRef.current.fitBounds([west, south, east, north], {
        padding: { top: 48, right: 48, bottom: 72, left: 48 },
        duration: 450,
      });
    } else if (coords.length === 1 && cameraRef.current) {
      cameraRef.current.easeTo({
        center: [coords[0].longitude, coords[0].latitude],
        zoom: 16,
        pitch: activePitch,
        duration: 400,
      });
    }
  };

  // Fit route bounds only when route/origin/destination actually change
  useEffect(() => {
    if (!mapLibre || !mapStyleUrl) return;
    if (followUser && userLocation && cameraRef.current) {
      cameraRef.current.easeTo({
        center: [userLocation.longitude, userLocation.latitude],
        zoom: 16.5,
        pitch: activePitch,
        duration: 450,
      });
      return;
    }
    fitRouteCoordinates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mapLibre,
    mapStyleUrl,
    origin?.latitude,
    origin?.longitude,
    destination?.latitude,
    destination?.longitude,
    polylinePoints?.length,
  ]);

  // Smoothly follow GPS updates only while followUser is explicitly enabled
  useEffect(() => {
    if (!mapLibre || !mapStyleUrl || !followUser || !userLocation || !cameraRef.current) {
      return;
    }
    cameraRef.current.easeTo({
      center: [userLocation.longitude, userLocation.latitude],
      zoom: 16.5,
      pitch: activePitch,
      duration: 450,
    });
  }, [
    activePitch,
    followUser,
    mapLibre,
    mapStyleUrl,
    userLocation,
  ]);

  // Apply 3D pitch changes cleanly while preserving the current map center
  useEffect(() => {
    if (!mapLibre || !mapStyleUrl || !cameraRef.current) return;
    let active = true;
    void (async () => {
      try {
        const currentCenter = await mapRef.current?.getCenter();
        if (!active || !cameraRef.current) return;
        cameraRef.current.easeTo({
          center: currentCenter ?? [anchor.longitude, anchor.latitude],
          pitch: activePitch,
          duration: 350,
        });
      } catch {
        if (active && cameraRef.current) {
          cameraRef.current.easeTo({
            center: [anchor.longitude, anchor.latitude],
            pitch: activePitch,
            duration: 350,
          });
        }
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePitch, mapLibre, mapStyleUrl]);

  const handleRecenter = async () => {
    const target = userLocation ?? (await getCurrentCoordinatesOnDevice(true));
    if (target && cameraRef.current) {
      cameraRef.current.easeTo({
        center: [target.longitude, target.latitude],
        zoom: 16.5,
        pitch: activePitch,
        duration: 450,
      });
      return;
    }
    fitRouteCoordinates();
  };

  // Trigger recenter imperatively when parent increments recenterNonce
  useEffect(() => {
    if (recenterNonce <= 0 || !mapLibre || !mapStyleUrl) return;
    void handleRecenter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterNonce]);

  if (!mapLibre || !mapStyleUrl) {
    const activePos = userLocation ?? origin;
    const reasonText = !mapLibre
      ? 'Amazon Location Map tiles use MapLibre Native, which requires an Expo Development Build (Expo Go fallback active).'
      : `Add EXPO_PUBLIC_AWS_LOCATION_API_KEY in .env.local to load Amazon Location Maps (${awsRegion}).`;

    return (
      <View
        accessible
        accessibilityLabel="Amazon Location Map fallback"
        style={[
          styles.container,
          fillParent ? styles.fillParent : { minHeight: height },
          {
            backgroundColor: theme.colors.surfaceMuted,
            borderColor: theme.colors.border,
            borderWidth: fillParent ? 0 : theme.highContrast ? 2 : 1,
            borderRadius: fillParent ? 0 : theme.radii.md,
            padding: theme.spacing.md,
            justifyContent: 'center',
          },
        ]}
      >
        <Text
          style={{
            color: theme.colors.textPrimary,
            fontSize: theme.typography.body,
            fontWeight: theme.typography.weightBold,
          }}
        >
          Amazon Location Map ({awsRegion} • {mapType})
        </Text>
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.caption,
            marginTop: 4,
          }}
        >
          {activePos
            ? `Start/GPS: ${activePos.latitude.toFixed(4)}, ${activePos.longitude.toFixed(4)}`
            : 'Start: Not pinned'}{' '}
          •{' '}
          {destination
            ? `End: ${destination.latitude.toFixed(4)}, ${destination.longitude.toFixed(4)}`
            : 'End: Not pinned'}
          {polylinePoints?.length ? ` • ${polylinePoints.length} route points` : ''}
        </Text>
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.caption,
            marginTop: 6,
          }}
        >
          {reasonText}
        </Text>
      </View>
    );
  }

  const { Map, Camera, GeoJSONSource, Layer, UserLocation } = mapLibre;
  const linePaint: Extract<LayerProps, { type: 'line' }>['paint'] = {
    'line-color': theme.colors.primary,
    'line-width': 6,
  };
  const pinPaint: Extract<LayerProps, { type: 'circle' }>['paint'] = {
    'circle-radius': 8,
    'circle-color': ['get', 'color'],
    'circle-stroke-width': 2,
    'circle-stroke-color': '#FFFFFF',
  };
  const detailsPaint: Extract<LayerProps, { type: 'circle' }>['paint'] = {
    'circle-radius': ['get', 'radius'],
    'circle-color': ['get', 'color'],
    'circle-stroke-width': 2,
    'circle-stroke-color': '#FFFFFF',
  };

  return (
    <View
      accessible
      accessibilityLabel="Interactive Amazon Location Map"
      style={[
        styles.container,
        fillParent ? styles.fillParent : { height },
        {
          borderRadius: fillParent ? 0 : theme.radii.md,
          borderColor: theme.colors.border,
          borderWidth: fillParent ? 0 : theme.highContrast ? 2 : 1,
        },
      ]}
    >
      <Map
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyleUrl}
        compass={showRecenterButton}
        onDidFinishLoadingStyle={fitRouteCoordinates}
        onPress={(e) => {
          const coords = e.nativeEvent?.lngLat;
          if (!Array.isArray(coords) || coords.length < 2) return;
          const [longitude, latitude] = coords;
          if (onSelectPlace && mapDetails.showTransitStops && transitStops.length > 0) {
            const tapped = transitStops.find(
              (s) =>
                Math.abs(s.latitude - latitude) < 0.00045 &&
                Math.abs(s.longitude - longitude) < 0.00045
            );
            if (tapped) {
              onSelectPlace(tapped);
              return;
            }
          }
          if (onSelectCoordinate) {
            onSelectCoordinate({ latitude, longitude });
          }
        }}
      >
        <Camera
          ref={cameraRef}
          initialViewState={{
            center: [anchor.longitude, anchor.latitude],
            zoom: followUser ? 16.5 : 13,
            pitch: activePitch,
          }}
          trackUserLocation={followUser ? 'default' : undefined}
        />

        {showsUserLocation ? <UserLocation animated accuracy /> : null}

        <GeoJSONSource id="map-details-source" data={detailsGeoJson}>
          <Layer
            id="map-details-layer"
            type="circle"
            source="map-details-source"
            paint={detailsPaint}
          />
        </GeoJSONSource>

        <GeoJSONSource id="route-line-source" data={routeGeoJson}>
          <Layer
            id="route-line-layer"
            type="line"
            source="route-line-source"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={linePaint}
          />
        </GeoJSONSource>

        <GeoJSONSource id="route-pins-source" data={pinsGeoJson}>
          <Layer
            id="route-pins-layer"
            type="circle"
            source="route-pins-source"
            paint={pinPaint}
          />
        </GeoJSONSource>
      </Map>

      <View pointerEvents="box-none" style={styles.controlsCol}>
        {showLayersButton ? (
          <Pressable
            onPress={() => setLayersOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Map type and details"
            style={[
              styles.floatingBtn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Ionicons name="layers-outline" size={20} color={theme.colors.textPrimary} />
          </Pressable>
        ) : null}

        {showRecenterButton ? (
          <Pressable
            onPress={() => void handleRecenter()}
            accessibilityRole="button"
            accessibilityLabel="Recenter map"
            style={[
              styles.floatingBtn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Ionicons name="locate" size={20} color={theme.colors.primary} />
          </Pressable>
        ) : null}
      </View>

      <MapLayersSheet visible={layersOpen} onClose={() => setLayersOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    width: '100%',
    position: 'relative',
  },
  fillParent: {
    flex: 1,
  },
  controlsCol: {
    position: 'absolute',
    right: 12,
    top: 12,
    gap: 8,
  },
  floatingBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
});
