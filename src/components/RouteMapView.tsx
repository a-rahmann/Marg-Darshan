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
import { getCurrentCoordinatesOnDevice } from '../services/mapping/mappingProvider';
import {
  fetchTransitAndFootpathOverlay,
  TransitAndFootpathOverlay,
} from '../services/mapping/transitOverlayService';
import { MapLayersSheet } from './MapLayersSheet';

interface RouteMapViewProps {
  origin?: LatLng;
  destination?: LatLng;
  userLocation?: LatLng;
  userHeading?: number;
  polylinePoints?: LatLng[];
  alternativePolylines?: { id: string; points: LatLng[]; durationMinutes?: number }[];
  forceFootpathsOverlay?: boolean;
  hideOriginPin?: boolean;
  height?: number;
  fillParent?: boolean;
  followUser?: boolean;
  showsUserLocation?: boolean;
  showRecenterButton?: boolean;
  showLayersButton?: boolean;
  recenterNonce?: number;
  northResetNonce?: number;
  onBearingChange?: (bearing: number) => void;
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
  userHeading,
  polylinePoints,
  alternativePolylines,
  forceFootpathsOverlay = false,
  hideOriginPin = false,
  height = 240,
  fillParent = false,
  followUser = false,
  showsUserLocation = true,
  showRecenterButton = true,
  showLayersButton = false,
  recenterNonce = 0,
  northResetNonce = 0,
  onBearingChange,
  onSelectCoordinate,
  onSelectPlace,
}: RouteMapViewProps) {
  const theme = useAppTheme();
  const { profile, favoritePlaces, reports, mapType, mapDetails } = useAppState();
  const mapRef = useRef<MapRef | null>(null);
  const cameraRef = useRef<CameraRef | null>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [mapBearing, setMapBearing] = useState(0);
  const isFollowingRef = useRef(followUser);
  const hasCenteredNavRef = useRef(false);
  const [viewportCenter, setViewportCenter] = useState<LatLng | null>(null);
  const [overlay, setOverlay] = useState<TransitAndFootpathOverlay | null>(null);

  const awsRegion = process.env.EXPO_PUBLIC_AWS_REGION || 'ap-south-1';
  const locationApiKey =
    process.env.EXPO_PUBLIC_AWS_LOCATION_API_KEY?.trim() || '';

  const mapLibre = useMemo(() => loadMapLibreSafely(), []);

  const anchor =
    userLocation ?? destination ?? origin ?? polylinePoints?.[0] ?? DEFAULT_CENTER;
  const overlayAnchor = viewportCenter ?? anchor;

  const includeTransitOverlay = mapDetails.showTransitStops;
  const includeFootpathsOverlay = Boolean(mapDetails.showFootpaths) || forceFootpathsOverlay;

  useEffect(() => {
    if (!includeTransitOverlay && !includeFootpathsOverlay) {
      return;
    }
    let active = true;
    void fetchTransitAndFootpathOverlay(
      { latitude: overlayAnchor.latitude, longitude: overlayAnchor.longitude },
      {
        includeTransit: includeTransitOverlay,
        includeFootpaths: includeFootpathsOverlay,
      }
    ).then((res) => {
      if (active) setOverlay(res);
    });
    return () => {
      active = false;
    };
  }, [overlayAnchor.latitude, overlayAnchor.longitude, includeTransitOverlay, includeFootpathsOverlay]);

  const activeOverlay =
    includeTransitOverlay || includeFootpathsOverlay ? overlay : null;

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

    if (origin && !hideOriginPin) {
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
  }, [destination, hideOriginPin, origin, theme.colors.danger, theme.colors.primary]);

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

    return {
      type: 'FeatureCollection' as const,
      features,
    };
  }, [
    favoritePlaces,
    mapDetails.showAccessibilityReports,
    mapDetails.showSavedPlaces,
    profile.personal.homeAddress,
    reports,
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
      if (!hasCenteredNavRef.current) {
        hasCenteredNavRef.current = true;
        cameraRef.current.easeTo({
          center: [userLocation.longitude, userLocation.latitude],
          zoom: 16.5,
          bearing: typeof userHeading === 'number' ? userHeading : undefined,
          pitch: mapDetails.enable3DPitch ? 45 : 30,
          duration: 450,
        });
      }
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

  // Smoothly follow GPS & heading updates only while isFollowingRef is active (preserving user zoom)
  useEffect(() => {
    if (
      !mapLibre ||
      !mapStyleUrl ||
      !followUser ||
      !isFollowingRef.current ||
      !userLocation ||
      !cameraRef.current
    ) {
      return;
    }
    cameraRef.current.easeTo({
      center: [userLocation.longitude, userLocation.latitude],
      bearing: typeof userHeading === 'number' ? userHeading : undefined,
      pitch: mapDetails.enable3DPitch ? 45 : 30,
      duration: 450,
    });
  }, [
    followUser,
    mapDetails.enable3DPitch,
    mapLibre,
    mapStyleUrl,
    userHeading,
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
    if (followUser) {
      isFollowingRef.current = true;
    }
    const target = userLocation ?? (await getCurrentCoordinatesOnDevice(true));
    if (target && cameraRef.current) {
      cameraRef.current.easeTo({
        center: [target.longitude, target.latitude],
        zoom: 16.5,
        bearing: typeof userHeading === 'number' ? userHeading : 0,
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

  const handleResetNorth = async () => {
    if (!cameraRef.current) return;
    try {
      const currentCenter = await mapRef.current?.getCenter();
      cameraRef.current.easeTo({
        center: currentCenter ?? [anchor.longitude, anchor.latitude],
        bearing: 0,
        pitch: 0,
        duration: 350,
      });
      setMapBearing(0);
      onBearingChange?.(0);
    } catch {
      cameraRef.current.easeTo({
        center: [anchor.longitude, anchor.latitude],
        bearing: 0,
        duration: 350,
      });
    }
  };

  useEffect(() => {
    if (northResetNonce <= 0 || !mapLibre || !mapStyleUrl || !cameraRef.current) return;
    cameraRef.current.easeTo({
      center: [anchor.longitude, anchor.latitude],
      bearing: 0,
      pitch: 0,
      duration: 350,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [northResetNonce]);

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
        compass={false}
        onDidFinishLoadingStyle={fitRouteCoordinates}
        onRegionWillChange={(e) => {
          const ev = e?.nativeEvent as { isUserInteraction?: boolean } | undefined;
          if (ev?.isUserInteraction && followUser) {
            isFollowingRef.current = false;
          }
        }}
        onRegionDidChange={async (e) => {
          const ev = e?.nativeEvent as { bearing?: number; heading?: number } | undefined;
          const b = ev?.bearing ?? ev?.heading;
          if (typeof b === 'number' && Number.isFinite(b)) {
            setMapBearing(b);
            onBearingChange?.(b);
          }
          try {
            const center = await mapRef.current?.getCenter();
            if (Array.isArray(center) && center.length >= 2) {
              setViewportCenter({ latitude: center[1], longitude: center[0] });
            }
          } catch {
            // ignore
          }
        }}
        onPress={async (e) => {
          const native = e.nativeEvent as {
            lngLat?: [number, number];
            point?: [number, number];
            screenPointX?: number;
            screenPointY?: number;
          };
          const coords = native?.lngLat;
          if (!Array.isArray(coords) || coords.length < 2) return;
          const [longitude, latitude] = coords;

          if (onSelectPlace && activeOverlay?.stops?.features?.length) {
            const tappedStop = activeOverlay.stops.features.find((s) => {
              const [sLng, sLat] = s.geometry.coordinates;
              return (
                Math.abs(sLat - latitude) < 0.00045 &&
                Math.abs(sLng - longitude) < 0.00045
              );
            });
            if (tappedStop) {
              const [sLng, sLat] = tappedStop.geometry.coordinates;
              onSelectPlace({
                id: `osm-stop-${sLat.toFixed(5)}-${sLng.toFixed(5)}`,
                label: tappedStop.properties.name,
                address: `${tappedStop.properties.kind} Station/Stop`,
                latitude: sLat,
                longitude: sLng,
                category:
                  tappedStop.properties.kind === 'METRO'
                    ? 'Metro Station'
                    : tappedStop.properties.kind === 'RAIL'
                      ? 'Railway Station'
                      : 'Bus Stop',
              });
              return;
            }
          }

          const tapPoint: [number, number] | null = Array.isArray(native?.point)
            ? native.point
            : typeof native?.screenPointX === 'number' &&
                typeof native?.screenPointY === 'number'
              ? [native.screenPointX, native.screenPointY]
              : null;

          if (onSelectPlace && tapPoint && mapRef.current) {
            try {
              const rendered = await mapRef.current.queryRenderedFeatures(
                tapPoint
              );
              const features = Array.isArray(rendered)
                ? rendered
                : (rendered as { features?: { geometry?: { type?: string; coordinates?: unknown }; properties?: Record<string, unknown> }[] } | undefined)?.features ?? [];
              const namedFeatures = features.filter((f) => {
                const props = f?.properties as Record<string, unknown> | undefined;
                const name =
                  (typeof props?.name === 'string' && props.name) ||
                  (typeof props?.['name:en'] === 'string' && props['name:en']) ||
                  (typeof props?.title === 'string' && props.title);
                return Boolean(name && name.trim().length > 1);
              });
              const namedFeature =
                namedFeatures.find((f) => f?.geometry?.type === 'Point') ??
                namedFeatures[0];
              if (namedFeature) {
                const props = namedFeature.properties as Record<string, unknown>;
                const label = String(
                  props.name || props['name:en'] || props.title
                ).trim();
                const cat =
                  typeof props.class === 'string'
                    ? props.class
                    : typeof props.category === 'string'
                      ? props.category
                      : 'Place';
                const geomCoords =
                  namedFeature.geometry?.type === 'Point' &&
                  Array.isArray(namedFeature.geometry.coordinates) &&
                  namedFeature.geometry.coordinates.length >= 2
                    ? (namedFeature.geometry.coordinates as [number, number])
                    : null;
                const poiLng = geomCoords ? geomCoords[0] : longitude;
                const poiLat = geomCoords ? geomCoords[1] : latitude;
                onSelectPlace({
                  id: `map-poi-${poiLat.toFixed(5)}-${poiLng.toFixed(5)}`,
                  label,
                  address: `${poiLat.toFixed(5)}, ${poiLng.toFixed(5)}`,
                  latitude: poiLat,
                  longitude: poiLng,
                  category: cat,
                });
                return;
              }
            } catch {
              // Fall back to coordinate reverse geocode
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
        />

        {showsUserLocation ? (
          <UserLocation
            animated
            accuracy
            heading
          />
        ) : null}

        {activeOverlay && activeOverlay.lines.features.length > 0 ? (
          <GeoJSONSource id="osm-transit-lines" data={activeOverlay.lines}>
            <Layer
              id="osm-transit-lines-layer"
              type="line"
              source="osm-transit-lines"
              minzoom={10.5}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': ['get', 'color'],
                'line-width': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  10.5,
                  1.2,
                  12.5,
                  3.2,
                  15,
                  5,
                ],
                'line-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  10.5,
                  0,
                  12.2,
                  0.85,
                ],
              }}
            />
          </GeoJSONSource>
        ) : null}

        {activeOverlay && activeOverlay.footpaths.features.length > 0 ? (
          <GeoJSONSource id="osm-footpaths" data={activeOverlay.footpaths}>
            <Layer
              id="osm-footpaths-layer"
              type="line"
              source="osm-footpaths"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': ['get', 'color'],
                'line-width': 2.5,
                'line-dasharray': [2, 1.5],
                'line-opacity': 0.9,
              }}
            />
          </GeoJSONSource>
        ) : null}

        {activeOverlay && activeOverlay.stops.features.length > 0 ? (
          <GeoJSONSource id="osm-transit-stops" data={activeOverlay.stops}>
            <Layer
              id="osm-transit-stops-circle"
              type="circle"
              source="osm-transit-stops"
              minzoom={11.5}
              paint={{
                'circle-radius': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  11.5,
                  2.5,
                  13,
                  5.5,
                  15,
                  8.5,
                ],
                'circle-color': ['get', 'color'],
                'circle-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  11.5,
                  0,
                  12.8,
                  0.92,
                ],
                'circle-stroke-width': 1.5,
                'circle-stroke-color': '#FFFFFF',
                'circle-stroke-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  11.5,
                  0,
                  12.8,
                  1,
                ],
              }}
            />
            <Layer
              id="osm-transit-stops-label"
              type="symbol"
              source="osm-transit-stops"
              minzoom={12.5}
              layout={{
                'text-field': ['get', 'badge'],
                'text-size': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  12.5,
                  7,
                  15,
                  10,
                ],
                'text-allow-overlap': true,
              }}
              paint={{
                'text-color': '#FFFFFF',
                'text-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  12.5,
                  0,
                  13.5,
                  1,
                ],
              }}
            />
          </GeoJSONSource>
        ) : null}

        {(alternativePolylines ?? []).map((alt) =>
          alt.points.length >= 2 ? (
            <GeoJSONSource
              key={`alt-src-${alt.id}`}
              id={`alt-src-${alt.id}`}
              data={{
                type: 'FeatureCollection',
                features: [
                  {
                    type: 'Feature',
                    properties: {},
                    geometry: {
                      type: 'LineString',
                      coordinates: alt.points.map((p) => [p.longitude, p.latitude]),
                    },
                  },
                ],
              }}
            >
              <Layer
                id={`alt-layer-${alt.id}`}
                type="line"
                source={`alt-src-${alt.id}`}
                layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                paint={{
                  'line-color': '#94A3B8',
                  'line-width': 5,
                  'line-opacity': 0.78,
                }}
              />
            </GeoJSONSource>
          ) : null
        )}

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
            onPress={() => void handleResetNorth()}
            accessibilityRole="button"
            accessibilityLabel="Point map north"
            style={[
              styles.floatingBtn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={{ transform: [{ rotate: `${-mapBearing}deg` }] }}>
              <Ionicons
                name="compass-outline"
                size={22}
                color={Math.abs(mapBearing) > 2 ? theme.colors.danger : theme.colors.textPrimary}
              />
            </View>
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
