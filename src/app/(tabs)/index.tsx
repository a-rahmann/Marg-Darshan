import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { RouteMapView } from '../../components/RouteMapView';
import { ProfileSidebar } from '../../components/ProfileSidebar';
import { DestinationSearchSheet } from '../../components/DestinationSearchSheet';
import { DestinationPreviewSheet } from '../../components/DestinationPreviewSheet';
import { GuideAvatar } from '../../components/GuideAvatar';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { LatLng, PlaceCandidate } from '../../types/domain';
import {
  getCurrentCoordinatesOnDevice,
  getMappingProvider,
} from '../../services/mapping/mappingProvider';
import { reverseGeocodeWithAwsApiKey } from '../../services/aws/amazonLocationClient';
import { triggerNavigationHaptic } from '../../services/navigation/haptics';
import {
  GUIDE_POSE_ORDER,
  inferGuidePose,
} from '../../services/navigation/guidePose';

export default function HomeDashboardScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const {
    profile,
    favoritePlaces,
    navigationState,
    toggleFavoritePlace,
    addRecentDestination,
    updateJourneyDraft,
  } = useAppState();

  const [userCoords, setUserCoords] = useState<LatLng | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<PlaceCandidate | null>(null);
  const [previewPolyline, setPreviewPolyline] = useState<LatLng[] | undefined>(undefined);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInitialQuery, setSearchInitialQuery] = useState('');
  const [followUser, setFollowUser] = useState(false);
  const [previewPoseIdx, setPreviewPoseIdx] = useState(0);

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

  const openSearch = (initial = '') => {
    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);
    setSearchInitialQuery(initial);
    setSearchOpen(true);
  };

  const clearSelectedPlace = () => {
    setSelectedPlace(null);
    setPreviewPolyline(undefined);
  };

  const handleSelectPlace = (place: PlaceCandidate) => {
    setFollowUser(false);
    setPreviewPolyline(undefined);
    setSelectedPlace(place);
    void addRecentDestination(place);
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
    const pinned: PlaceCandidate = {
      id: `pin-${coord.latitude.toFixed(4)}-${coord.longitude.toFixed(4)}`,
      label: 'Pinned Location',
      address: `${coord.latitude.toFixed(5)}, ${coord.longitude.toFixed(5)}`,
      latitude: coord.latitude,
      longitude: coord.longitude,
      category: 'Pinned Location',
    };
    setFollowUser(false);
    setSelectedPlace(pinned);
    void reverseGeocodeWithAwsApiKey(coord).then((resolved) => {
      if (resolved) {
        setSelectedPlace((prev) => (prev?.id === pinned.id ? resolved : prev));
      }
    });
  };

  const handleRecenter = async () => {
    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);
    const coords = await getCurrentCoordinatesOnDevice(true);
    if (coords) {
      setUserCoords(coords);
      setFollowUser(true);
      setTimeout(() => setFollowUser(false), 600);
    }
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

  const activeGuidePose = navigationState.isNavigating
    ? inferGuidePose(navigationState.currentInstruction, {
        isArrived:
          navigationState.totalSteps > 0 &&
          navigationState.stepIndex >= navigationState.totalSteps - 1,
      })
    : GUIDE_POSE_ORDER[previewPoseIdx];

  const handleGuidePress = () => {
    void triggerNavigationHaptic('SELECTION', profile.interfacePrefs.vibrationEnabled);
    if (navigationState.isNavigating) {
      router.push('/journey/navigate');
      return;
    }
    setPreviewPoseIdx((prev) => (prev + 1) % GUIDE_POSE_ORDER.length);
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      {/* Full-bleed background map */}
      <View style={StyleSheet.absoluteFill}>
        <RouteMapView
          fillParent
          showRecenterButton={false}
          showsUserLocation
          followUser={followUser}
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
          {initials ? (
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
            {selectedPlace ? selectedPlace.label : 'Search destination'}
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
            <View
              style={[
                styles.searchMicPill,
                { backgroundColor: theme.colors.accentSurface },
              ]}
            >
              <Ionicons name="mic-outline" size={16} color={theme.colors.primary} />
            </View>
          )}
        </Pressable>
      </View>

      {/* Bottom stack: floating GPS recenter (left) + 3D Guide Avatar (right) + destination sheet */}
      <View pointerEvents="box-none" style={styles.bottomStack}>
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

          <GuideAvatar
            gender={profile.personal.gender ?? 'MALE'}
            pose={activeGuidePose}
            size={112}
            onPress={handleGuidePress}
          />
        </View>

        <DestinationPreviewSheet
          place={selectedPlace}
          isFavorite={isSelectedFavorite}
          hasHomeAddress={Boolean(homePlace)}
          onQuickChipPress={(q) => openSearch(q)}
          onHomePress={() => {
            if (homePlace) handleSelectPlace(homePlace);
          }}
          onToggleFavorite={(place) => void toggleFavoritePlace(place)}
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
        onClose={() => setSearchOpen(false)}
        onSelectPlace={handleSelectPlace}
      />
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
