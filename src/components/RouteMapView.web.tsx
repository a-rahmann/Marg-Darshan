import React from 'react';
import { Text, View } from 'react-native';
import { LatLng, PlaceCandidate } from '../types/domain';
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
  showLayersButton?: boolean;
  recenterNonce?: number;
  onSelectCoordinate?: (coord: LatLng) => void;
  onSelectPlace?: (place: PlaceCandidate) => void;
}

/**
 * Web fallback for RouteMapView so Metro Web bundles cleanly without native MapLibre modules.
 */
export function RouteMapView({
  origin,
  destination,
  userLocation,
  polylinePoints,
  height = 180,
  fillParent = false,
}: RouteMapViewProps) {
  const theme = useAppTheme();
  const activePos = userLocation ?? origin;

  return (
    <View
      style={{
        flex: fillParent ? 1 : undefined,
        minHeight: fillParent ? 220 : height,
        backgroundColor: theme.colors.surfaceMuted,
        borderColor: theme.colors.border,
        borderWidth: fillParent ? 0 : theme.highContrast ? 2 : 1,
        borderRadius: fillParent ? 0 : theme.radii.md,
        padding: theme.spacing.md,
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.body,
          fontWeight: theme.typography.weightBold,
        }}
      >
        Amazon Location Map (Android / iOS Development Build)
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
    </View>
  );
}
