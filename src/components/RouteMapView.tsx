import React, { useEffect, useMemo, useRef } from 'react';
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
import { LatLng } from '../types/domain';
import { useAppTheme } from '../theme/ThemeContext';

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
  onSelectCoordinate?: (coord: LatLng) => void;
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
  onSelectCoordinate,
}: RouteMapViewProps) {
  const theme = useAppTheme();
  const mapRef = useRef<MapRef | null>(null);
  const cameraRef = useRef<CameraRef | null>(null);

  const awsRegion = process.env.EXPO_PUBLIC_AWS_REGION || 'ap-south-1';
  const locationApiKey =
    process.env.EXPO_PUBLIC_AWS_LOCATION_API_KEY?.trim() || '';

  const mapLibre = useMemo(() => loadMapLibreSafely(), []);

  const anchor =
    userLocation ?? destination ?? origin ?? polylinePoints?.[0] ?? DEFAULT_CENTER;

  const mapStyleUrl = useMemo(() => {
    if (!locationApiKey) return '';
    const colorScheme = theme.highContrast ? 'Dark' : 'Light';
    return `https://maps.geo.${awsRegion}.amazonaws.com/v2/styles/Standard/descriptor?color-scheme=${colorScheme}&variant=Default&key=${encodeURIComponent(
      locationApiKey
    )}`;
  }, [awsRegion, locationApiKey, theme.highContrast]);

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

  const fitRouteCoordinates = () => {
    const coords: LatLng[] = [];
    if (polylinePoints && polylinePoints.length > 0) {
      coords.push(...polylinePoints);
    }
    if (origin) coords.push(origin);
    if (destination) coords.push(destination);
    if (userLocation) coords.push(userLocation);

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
        duration: 400,
      });
    }
  };

  useEffect(() => {
    if (!mapLibre || !mapStyleUrl) return;
    if (followUser && userLocation && cameraRef.current) {
      cameraRef.current.easeTo({
        center: [userLocation.longitude, userLocation.latitude],
        zoom: 16,
        duration: 450,
      });
      return;
    }
    fitRouteCoordinates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mapLibre,
    mapStyleUrl,
    followUser,
    userLocation?.latitude,
    userLocation?.longitude,
    origin?.latitude,
    origin?.longitude,
    destination?.latitude,
    destination?.longitude,
    polylinePoints?.length,
  ]);

  const handleRecenter = () => {
    if (userLocation && cameraRef.current) {
      cameraRef.current.easeTo({
        center: [userLocation.longitude, userLocation.latitude],
        zoom: 16,
        duration: 450,
      });
      return;
    }
    fitRouteCoordinates();
  };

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
          Amazon Location Map ({awsRegion})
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
          if (onSelectCoordinate && e.nativeEvent?.lngLat) {
            const [longitude, latitude] = e.nativeEvent.lngLat;
            onSelectCoordinate({ latitude, longitude });
          }
        }}
      >
        <Camera
          ref={cameraRef}
          initialViewState={{
            center: [anchor.longitude, anchor.latitude],
            zoom: followUser ? 16 : 12,
          }}
          trackUserLocation={followUser ? 'default' : undefined}
        />

        {showsUserLocation ? <UserLocation animated accuracy /> : null}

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

      {showRecenterButton ? (
        <Pressable
          onPress={handleRecenter}
          accessibilityRole="button"
          accessibilityLabel="Recenter map"
          style={[
            styles.recenterBtn,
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
  recenterBtn: {
    position: 'absolute',
    right: 12,
    top: 12,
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
