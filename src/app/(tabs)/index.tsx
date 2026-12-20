import React, { useEffect, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { RouteMapView } from '../../components/RouteMapView';
import { ProfileSidebar } from '../../components/ProfileSidebar';
import { DestinationSearchSheet } from '../../components/DestinationSearchSheet';
import { DestinationPreviewSheet } from '../../components/DestinationPreviewSheet';
import { HomeAssistantBar } from '../../components/HomeAssistantBar';
import { MapLayersSheet } from '../../components/MapLayersSheet';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { LatLng, PlaceCandidate } from '../../types/domain';
import {
  getCurrentCoordinatesOnDevice,
  getMappingProvider,
  reverseGeocodePlace,
} from '../../services/mapping/mappingProvider';
import { shareLocation } from '../../services/mapping/shareLocation';
import { triggerNavigationHaptic } from '../../services/navigation/haptics';
import { getTranslations } from '../../i18n';

export default function HomeDashboardScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const {
    profile,
    favoritePlaces,
    toggleFavoritePlace,
    addRecentDestination,
    updateJourneyDraft,
  } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);

  const [userCoords, setUserCoords] = useState<LatLng | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<PlaceCandidate | null>(null);
  const [previewPolyline, setPreviewPolyline] = useState<LatLng[] | undefined>(undefined);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchAutoVoice, setSearchAutoVoice] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [searchInitialQuery, setSearchInitialQuery] = useState('');
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [northResetNonce, setNorthResetNonce] = useState(0);
  const [mapBearing, setMapBearing] = useState(0);

  useEffect(() => {
    let active = true;
    void getCurrentCoordinatesOnDevice(true).then((coords) => {
      if (active && coords) {
        setUserCoords(coords);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedPlace) return;
    let active = true;
    void (async () => {
      const origin = userCoords ?? (await getCurrentCoordinatesOnDevice(false));
      if (!origin || !active) return;
      if (!userCoords) setUserCoords(origin);
      const res = await getMappingProvider().computeRoutes({
        originText: 'Current Location',
        destinationText: selectedPlace.label,
        originLat: origin.latitude,
        originLng: origin.longitude,
        destinationLat: selectedPlace.latitude,
        destinationLng: selectedPlace.longitude,
        transportMode: 'WALK',
        preferLessWalking: profile.mobility.preferLessWalking,
      });
      if (active && res.routes[0]?.polylinePoints?.length) {
        setPreviewPolyline(res.routes[0].polylinePoints);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedPlace, userCoords, profile.mobility.preferLessWalking]);

  const homePlace: PlaceCandidate | null = profile.personal.homeAddress
    ? {
        id: 'saved-home-address',
        label: profile.personal.homeAddress.label || 'Home',
        address: profile.personal.homeAddress.fullAddress,
        latitude: profile.personal.homeAddress.latitude ?? 17.4344,
        longitude: profile.personal.homeAddress.longitude ?? 78.5013,
        category: 'Home',
      }
    : null;

  const openSearch = (initial = '', autoVoice = false) => {
    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);
    setSearchInitialQuery(initial);
    setSearchAutoVoice(autoVoice);
    setSearchOpen(true);
  };

  const clearSelectedPlace = () => {
    setSelectedPlace(null);
    setPreviewPolyline(undefined);
  };

  const handleSelectPlace = (place: PlaceCandidate) => {
    setPreviewPolyline(undefined);
    setSelectedPlace(place);
    void addRecentDestination(place);
    if (place.id.startsWith('map-poi-')) {
      void reverseGeocodePlace(
        { latitude: place.latitude, longitude: place.longitude },
        place.label
      ).then((resolved) => {
        setSelectedPlace((prev) =>
          prev?.id === place.id
            ? {
                ...prev,
                address: resolved.address || prev.address,
              }
            : prev
        );
      });
    }
  };

  const handlePlanRoute = (place: PlaceCandidate) => {
    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);
    updateJourneyDraft({
      originLabel: 'Current Location',
      originLat: userCoords?.latitude,
      originLng: userCoords?.longitude,
      destination: place,
      destinationQuery: place.label,
    });
    router.push('/journey/planner');
  };

  const handleMapTap = (coord: LatLng) => {
    const pinId = `pin-${coord.latitude.toFixed(5)}-${coord.longitude.toFixed(5)}`;
    const pendingPin: PlaceCandidate = {
      id: pinId,
      label: 'Finding place name...',
      address: `${coord.latitude.toFixed(5)}, ${coord.longitude.toFixed(5)}`,
      latitude: coord.latitude,
      longitude: coord.longitude,
      category: 'Selected Location',
    };
    setSelectedPlace(pendingPin);
    void reverseGeocodePlace(coord, 'Selected Location').then((resolved) => {
      setSelectedPlace((prev) => (prev?.id === pinId ? resolved : prev));
    });
  };

  const handleRecenter = async () => {
    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);
    const coords = await getCurrentCoordinatesOnDevice(true);
    if (coords) {
      setUserCoords(coords);
    }
    setRecenterNonce((n) => n + 1);
  };

  const initials = (profile.personal.fullName || profile.personal.email || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const isSelectedFavorite = selectedPlace
    ? favoritePlaces.some((f) => f.id === selectedPlace.id)
    : false;

  const glassSurfaceStyle = {
    backgroundColor: theme.highContrast
      ? theme.colors.surface
      : Platform.OS === 'web'
        ? 'rgba(255, 255, 255, 0.85)'
        : 'rgba(255, 255, 255, 0.88)',
    borderColor: theme.highContrast
      ? theme.colors.border
      : 'rgba(255, 255, 255, 0.95)',
    borderWidth: theme.highContrast ? 2 : 1,
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      {/* Full-bleed background map */}
      <View style={StyleSheet.absoluteFill}>
        <RouteMapView
          fillParent
          showRecenterButton={false}
          showsUserLocation
          recenterNonce={recenterNonce}
          northResetNonce={northResetNonce}
          onBearingChange={setMapBearing}
          userLocation={userCoords ?? undefined}
          origin={selectedPlace && userCoords ? userCoords : undefined}
          destination={
            selectedPlace
              ? {
                  latitude: selectedPlace.latitude,
                  longitude: selectedPlace.longitude,
                }
              : undefined
          }
          polylinePoints={previewPolyline}
          onSelectCoordinate={handleMapTap}
          onSelectPlace={handleSelectPlace}
        />
      </View>

      {/* Top floating row: translucent Profile button + Glass Search Destination bar */}
      <View
        pointerEvents="box-none"
        style={[
          styles.topOverlay,
          { paddingTop: Math.max(insets.top, 12) + 8 },
        ]}
      >
        <Pressable
          onPress={() => {
            void triggerNavigationHaptic(
              'SELECTION',
              profile.interfacePrefs.vibrationEnabled
            );
            setSidebarOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Open profile and settings menu"
          style={({ pressed }) => [
            styles.profileCircleBtn,
            glassSurfaceStyle,
            { opacity: pressed ? 0.82 : 1 },
          ]}
        >
          {profile.personal.avatarUri ? (
            profile.personal.avatarUri.startsWith('preset:') ? (
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor:
                    profile.personal.avatarUri.split(':')[2] ?? theme.colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons
                  name={
                    (profile.personal.avatarUri.split(':')[1] as keyof typeof Ionicons.glyphMap) ??
                    'person'
                  }
                  size={21}
                  color="#FFFFFF"
                />
              </View>
            ) : (
              <Image
                source={{ uri: profile.personal.avatarUri }}
                style={{ width: 44, height: 44, borderRadius: 22 }}
              />
            )
          ) : initials ? (
            <Text
              style={{
                color: theme.colors.primary,
                fontSize: 15,
                fontWeight: '800',
              }}
            >
              {initials}
            </Text>
          ) : (
            <Ionicons
              name="person-outline"
              size={21}
              color={theme.colors.textPrimary}
            />
          )}
        </Pressable>

        <Pressable
          onPress={() => openSearch(selectedPlace?.label ?? '')}
          accessibilityRole="search"
          accessibilityLabel="Search destination"
          style={({ pressed }) => [
            styles.glassSearchBar,
            glassSurfaceStyle,
            { opacity: pressed ? 0.9 : 1 },
          ]}
        >
          <Ionicons name="search" size={19} color={theme.colors.primary} />
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              color: selectedPlace
                ? theme.colors.textPrimary
                : theme.colors.textSecondary,
              fontSize: theme.typography.body,
              fontWeight: selectedPlace ? '600' : '400',
            }}
          >
            {selectedPlace ? selectedPlace.label : t.map.searchDestination}
          </Text>
          {selectedPlace ? (
            <Pressable
              onPress={clearSelectedPlace}
              accessibilityRole="button"
              accessibilityLabel="Clear destination"
              hitSlop={8}
            >
              <Ionicons
                name="close-circle"
                size={20}
                color={theme.colors.textSecondary}
              />
            </Pressable>
          ) : (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                openSearch('', true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Voice search destination"
              hitSlop={8}
              style={[
                styles.searchMicPill,
                { backgroundColor: theme.colors.accentSurface },
              ]}
            >
              <Ionicons name="mic-outline" size={16} color={theme.colors.primary} />
            </Pressable>
          )}
        </Pressable>
      </View>

      {/* Quick-category bar directly below search bar (inset from screen edges) */}
      <View
        pointerEvents="box-none"
        style={[
          styles.topChipsWrap,
          { top: Math.max(insets.top, 12) + 58 },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.topChipsRow}
        >
          {homePlace ? (
            <Pressable
              onPress={() => handleSelectPlace(homePlace)}
              style={[
                styles.topChip,
                {
                  backgroundColor: theme.colors.accentSurface,
                  borderColor: theme.colors.primary,
                },
              ]}
            >
              <Ionicons name="home-outline" size={13} color={theme.colors.primary} />
              <Text style={{ color: theme.colors.primary, fontSize: 11.5, fontWeight: '700' }}>
                {t.map.homeChip}
              </Text>
            </Pressable>
          ) : null}
          {favoritePlaces.slice(0, 3).map((saved) => (
            <Pressable
              key={saved.id}
              onPress={() => handleSelectPlace(saved)}
              style={[
                styles.topChip,
                {
                  backgroundColor: theme.colors.accentSurface,
                  borderColor: theme.colors.primary,
                },
              ]}
            >
              <Ionicons name="bookmark" size={13} color={theme.colors.primary} />
              <Text
                numberOfLines={1}
                style={{
                  color: theme.colors.primary,
                  fontSize: 11.5,
                  fontWeight: '700',
                  maxWidth: 110,
                }}
              >
                {saved.label}
              </Text>
            </Pressable>
          ))}
          {[
            { label: t.map.busStops, query: 'bus stop', icon: 'bus-outline' as const },
            { label: t.map.metro, query: 'metro station', icon: 'subway-outline' as const },
            { label: t.map.railway, query: 'railway station', icon: 'train-outline' as const },
            { label: t.map.hospitals, query: 'hospital', icon: 'medkit-outline' as const },
            { label: t.map.cafes, query: 'cafe', icon: 'cafe-outline' as const },
            { label: t.map.parks, query: 'park', icon: 'leaf-outline' as const },
          ].map((item) => (
            <Pressable
              key={item.label}
              onPress={() => openSearch(item.query)}
              style={[styles.topChip, glassSurfaceStyle]}
            >
              <Ionicons name={item.icon} size={13} color={theme.colors.primary} />
              <Text
                style={{
                  color: theme.colors.textPrimary,
                  fontSize: 11.5,
                  fontWeight: '600',
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* Floating Map Type & Details + North Compass buttons (below quick chips, right edge) */}
      <View
        pointerEvents="box-none"
        style={[
          styles.layersFloatWrap,
          { top: Math.max(insets.top, 12) + 104, gap: 8 },
        ]}
      >
        <Pressable
          onPress={() => {
            void triggerNavigationHaptic(
              'SELECTION',
              profile.interfacePrefs.vibrationEnabled
            );
            setLayersOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Map type and details"
          style={({ pressed }) => [
            styles.recenterCircleBtn,
            glassSurfaceStyle,
            { opacity: pressed ? 0.82 : 1 },
          ]}
        >
          <Ionicons name="layers-outline" size={20} color={theme.colors.textPrimary} />
        </Pressable>

        <Pressable
          onPress={() => {
            void triggerNavigationHaptic(
              'SELECTION',
              profile.interfacePrefs.vibrationEnabled
            );
            setNorthResetNonce((n) => n + 1);
          }}
          accessibilityRole="button"
          accessibilityLabel="Point map north"
          style={({ pressed }) => [
            styles.recenterCircleBtn,
            glassSurfaceStyle,
            { opacity: pressed ? 0.82 : 1 },
          ]}
        >
          <View style={{ transform: [{ rotate: `${-mapBearing}deg` }] }}>
            <Ionicons
              name="compass-outline"
              size={21}
              color={Math.abs(mapBearing) > 2 ? theme.colors.danger : theme.colors.textPrimary}
            />
          </View>
        </Pressable>
      </View>

      {/* Bottom stack: floating GPS recenter (left) + Assistant Bar (right) + destination sheet */}
      <View
        pointerEvents="box-none"
        style={[
          styles.bottomStack,
          { paddingBottom: Math.max(insets.bottom, 10) + 74 },
        ]}
      >
        <View pointerEvents="box-none" style={styles.floatingAboveSheetRow}>
          <Pressable
            onPress={() => void handleRecenter()}
            accessibilityRole="button"
            accessibilityLabel="Center map on my location"
            style={({ pressed }) => [
              styles.recenterCircleBtn,
              glassSurfaceStyle,
              { opacity: pressed ? 0.82 : 1 },
            ]}
          >
            <Ionicons name="locate" size={21} color={theme.colors.primary} />
          </Pressable>

          <HomeAssistantBar />
        </View>

        <DestinationPreviewSheet
          place={selectedPlace}
          isFavorite={isSelectedFavorite}
          hasHomeAddress={Boolean(homePlace)}
          savedPlaces={favoritePlaces}
          onQuickChipPress={(q) => openSearch(q)}
          onHomePress={() => {
            if (homePlace) handleSelectPlace(homePlace);
          }}
          onSelectSavedPlace={handleSelectPlace}
          onToggleFavorite={(place) => void toggleFavoritePlace(place)}
          onSharePlace={(place) => void shareLocation(place)}
          onPlanRoute={handlePlanRoute}
          onClearPlace={clearSelectedPlace}
        />
      </View>

      {/* Left Sliding Profile Sidebar */}
      <ProfileSidebar
        visible={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelectPlace={handleSelectPlace}
        currentPlace={selectedPlace}
      />

      {/* Slide-up Destination Search Overlay */}
      <DestinationSearchSheet
        visible={searchOpen}
        initialQuery={searchInitialQuery}
        autoStartVoice={searchAutoVoice}
        onClose={() => {
          setSearchOpen(false);
          setSearchAutoVoice(false);
        }}
        onSelectPlace={handleSelectPlace}
      />

      <MapLayersSheet visible={layersOpen} onClose={() => setLayersOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 10,
    zIndex: 10,
  },
  profileCircleBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 8,
  },
  glassSearchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    borderRadius: 24,
    paddingLeft: 16,
    paddingRight: 10,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  searchMicPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topChipsWrap: {
    position: 'absolute',
    left: 24,
    right: 24,
    zIndex: 18,
  },
  topChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 2,
  },
  topChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  layersFloatWrap: {
    position: 'absolute',
    right: 14,
    zIndex: 10,
  },
  bottomStack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9,
  },
  floatingAboveSheetRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  recenterCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
});
