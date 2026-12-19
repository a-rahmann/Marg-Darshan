import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline, Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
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
  const mapRef = useRef<MapView | null>(null);

  const anchor =
    userLocation ?? destination ?? origin ?? polylinePoints?.[0] ?? DEFAULT_CENTER;

  const initialRegion: Region = {
    latitude: anchor.latitude,
    longitude: anchor.longitude,
    latitudeDelta: followUser ? 0.008 : 0.03,
    longitudeDelta: followUser ? 0.008 : 0.03,
  };

  const fitRouteCoordinates = () => {
    const coords: LatLng[] = [];
    if (polylinePoints && polylinePoints.length > 0) {
      coords.push(...polylinePoints);
    }
    if (origin) coords.push(origin);
    if (destination) coords.push(destination);
    if (userLocation) coords.push(userLocation);

    if (coords.length >= 2 && mapRef.current) {
      mapRef.current.fitToCoordinates(coords, {
        edgePadding: { top: 48, right: 48, bottom: 72, left: 48 },
        animated: true,
      });
    } else if (coords.length === 1 && mapRef.current) {
      mapRef.current.animateCamera(
        { center: coords[0], zoom: 16 },
        { duration: 400 }
      );
    }
  };

  useEffect(() => {
    if (followUser && userLocation && mapRef.current) {
      mapRef.current.animateCamera(
        { center: userLocation, zoom: 17 },
        { duration: 450 }
      );
      return;
    }
    fitRouteCoordinates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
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
    if (userLocation && mapRef.current) {
      mapRef.current.animateCamera(
        { center: userLocation, zoom: 17 },
        { duration: 450 }
      );
      return;
    }
    fitRouteCoordinates();
  };

  return (
    <View
      accessible
      accessibilityLabel="Interactive Google Map"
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
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        mapType="standard"
        userInterfaceStyle={theme.highContrast ? 'dark' : 'light'}
        showsUserLocation={showsUserLocation}
        showsMyLocationButton={showRecenterButton}
        showsCompass={showRecenterButton}
        showsBuildings
        onMapReady={fitRouteCoordinates}
        onPress={(e) => {
          if (onSelectCoordinate) {
            onSelectCoordinate(e.nativeEvent.coordinate);
          }
        }}
      >
        {origin ? (
          <Marker coordinate={origin} title="Start" pinColor={theme.colors.primary} />
        ) : null}
        {destination ? (
          <Marker coordinate={destination} title="Destination" pinColor={theme.colors.danger} />
        ) : null}
        {polylinePoints && polylinePoints.length > 1 ? (
          <Polyline
            coordinates={polylinePoints}
            strokeColor={theme.colors.primary}
            strokeWidth={6}
          />
        ) : null}
      </MapView>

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
