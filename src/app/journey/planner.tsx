import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { RouteMapView } from '../../components/RouteMapView';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { PlaceCandidate, RankingMode, TransportMode } from '../../types/domain';
import {
  geocodeAddressOnDevice,
  getCurrentCoordinatesOnDevice,
  getMappingProvider,
  reverseGeocodePlace,
} from '../../services/mapping/mappingProvider';

const TRANSPORT_MODES: {
  value: TransportMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: 'TRANSIT', label: 'Transit', icon: 'bus-outline' },
  { value: 'WALK', label: 'Walk', icon: 'walk-outline' },
  { value: 'DRIVE', label: 'Drive', icon: 'car-outline' },
  { value: 'MULTIMODAL', label: 'Multi-mode', icon: 'git-branch-outline' },
];

const RANKING_OBJECTIVES: {
  value: RankingMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: 'BALANCED', label: 'Balanced', icon: 'options-outline' },
  { value: 'FASTEST', label: 'Fastest', icon: 'flash-outline' },
  { value: 'CHEAPEST', label: 'Cheapest', icon: 'pricetag-outline' },
];

export default function JourneyPlannerScreen() {
  const theme = useAppTheme();
  const {
    profile,
    recentDestinations,
    favoritePlaces,
    journeyDraft,
    updateJourneyDraft,
  } = useAppState();
  const [locLoading, setLocLoading] = useState(false);
  const [placeResults, setPlaceResults] = useState<PlaceCandidate[]>([]);
  const [placeNotice, setPlaceNotice] = useState<string | undefined>();
  const [mapTarget, setMapTarget] = useState<'ORIGIN' | 'DEST' | null>(null);
  const [showSavedOrigin, setShowSavedOrigin] = useState(false);
  const [error, setError] = useState('');
  const suggestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suggestReqIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (suggestTimerRef.current) {
        clearTimeout(suggestTimerRef.current);
      }
    };
  }, []);

  const handleUseCurrentGps = async () => {
    setLocLoading(true);
    setError('');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission denied. You can enter a starting address manually.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const resolved = await reverseGeocodePlace(
        { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
        'Current Location'
      );
      updateJourneyDraft({
        originLabel: resolved.label || resolved.address,
        originLat: pos.coords.latitude,
        originLng: pos.coords.longitude,
      });
    } catch {
      setError('Could not read GPS right now. Enter your starting point manually.');
    } finally {
      setLocLoading(false);
    }
  };

  const handleDestinationInput = (destinationQuery: string) => {
    updateJourneyDraft({ destinationQuery, destination: undefined });
    if (suggestTimerRef.current) {
      clearTimeout(suggestTimerRef.current);
      suggestTimerRef.current = null;
    }
    const trimmed = destinationQuery.trim();
    if (!trimmed) {
      setPlaceResults([]);
      setPlaceNotice(undefined);
      return;
    }
    suggestTimerRef.current = setTimeout(() => {
      const reqId = ++suggestReqIdRef.current;
      void getMappingProvider()
        .suggestPlaces(trimmed)
        .then((res) => {
          if (reqId !== suggestReqIdRef.current) return;
          setPlaceResults(res.places);
          setPlaceNotice(res.notice);
        });
    }, 150);
  };

  const handleFindRoutes = async () => {
    const destText = journeyDraft.destinationQuery.trim();
    if (!destText && !journeyDraft.destination) {
      setError('Please enter or select a destination.');
      return;
    }

    const patch: Partial<typeof journeyDraft> = {};
    if (
      journeyDraft.originLabel.trim().toLowerCase() === 'current location' &&
      (journeyDraft.originLat == null || journeyDraft.originLng == null)
    ) {
      const gps = await getCurrentCoordinatesOnDevice(false);
      if (gps) {
        patch.originLat = gps.latitude;
        patch.originLng = gps.longitude;
      }
    }

    if (!journeyDraft.destination && destText) {
      const searchRes = await getMappingProvider().searchPlaces(destText);
      if (searchRes.places.length > 0) {
        patch.destination = searchRes.places[0];
        patch.destinationQuery = searchRes.places[0].label;
      } else {
        const geocoded = await geocodeAddressOnDevice(destText);
        if (geocoded) {
          patch.destination = geocoded;
        }
      }
    }

    if (Object.keys(patch).length > 0) {
      updateJourneyDraft(patch);
    }

    router.push('/journey/routes');
  };

  const displayedDestinationChoices = useMemo(() => {
    const q = journeyDraft.destinationQuery.trim().toLowerCase();
    if (q && placeResults.length > 0) {
      return placeResults.slice(0, 4);
    }
    if (q) {
      return recentDestinations
        .filter((r) => r.label.toLowerCase().includes(q))
        .slice(0, 3);
    }
    return recentDestinations.slice(0, 3);
  }, [journeyDraft.destinationQuery, placeResults, recentDestinations]);

  const pillStyle = (active = false) => [
    styles.smallPill,
    {
      backgroundColor: active ? theme.colors.accentSurface : theme.colors.surface,
      borderColor: active ? theme.colors.primary : theme.colors.border,
    },
  ];

  return (
    <ScreenContainer>
      <Text
        accessibilityRole="header"
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.title,
          fontWeight: theme.typography.weightBold,
          marginBottom: theme.spacing.md,
        }}
      >
        Plan a Journey
      </Text>

      <AccessibleInput
        label="Starting location"
        value={journeyDraft.originLabel}
        onChangeText={(originLabel) =>
          updateJourneyDraft({ originLabel, originLat: undefined, originLng: undefined })
        }
        placeholder="Current GPS or address"
      />

      {/* Compact single-line pills for starting location */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, marginBottom: 10 }}
        contentContainerStyle={styles.pillRow}
      >
        <Pressable
          onPress={() => void handleUseCurrentGps()}
          style={pillStyle(false)}
        >
          <Ionicons name="locate" size={14} color={theme.colors.primary} />
          <Text style={[styles.pillText, { color: theme.colors.textPrimary }]}>
            {locLoading ? 'Locating...' : 'Current Location'}
          </Text>
        </Pressable>

        {profile.personal.homeAddress ? (
          <Pressable
            onPress={() =>
              updateJourneyDraft({
                originLabel: profile.personal.homeAddress?.fullAddress || 'Home',
                originLat: profile.personal.homeAddress?.latitude,
                originLng: profile.personal.homeAddress?.longitude,
              })
            }
            style={pillStyle(false)}
          >
            <Ionicons name="home-outline" size={14} color={theme.colors.primary} />
            <Text style={[styles.pillText, { color: theme.colors.textPrimary }]}>
              Home
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => setShowSavedOrigin((v) => !v)}
          style={pillStyle(showSavedOrigin)}
        >
          <Ionicons name="bookmark-outline" size={14} color={theme.colors.primary} />
          <Text style={[styles.pillText, { color: theme.colors.textPrimary }]}>
            Saved
          </Text>
        </Pressable>

        <Pressable
          onPress={() =>
            setMapTarget((cur) => (cur === 'ORIGIN' ? null : 'ORIGIN'))
          }
          style={pillStyle(mapTarget === 'ORIGIN')}
        >
          <Ionicons name="map-outline" size={14} color={theme.colors.primary} />
          <Text style={[styles.pillText, { color: theme.colors.textPrimary }]}>
            Pick on map
          </Text>
        </Pressable>
      </ScrollView>

      {showSavedOrigin ? (
        <View style={{ gap: 6, marginBottom: 10 }}>
          {favoritePlaces.slice(0, 4).map((fav) => (
            <Pressable
              key={`orig-fav-${fav.id}`}
              onPress={() => {
                updateJourneyDraft({
                  originLabel: fav.label,
                  originLat: fav.latitude,
                  originLng: fav.longitude,
                });
                setShowSavedOrigin(false);
              }}
              style={[
                styles.compactResultRow,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Ionicons name="bookmark" size={15} color={theme.colors.primary} />
              <Text
                numberOfLines={1}
                style={{ flex: 1, color: theme.colors.textPrimary, fontSize: 13, fontWeight: '600' }}
              >
                {fav.label}
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => router.push('/(onboarding)/home-address?mode=edit')}
            style={[
              styles.compactResultRow,
              {
                backgroundColor: theme.colors.accentSurface,
                borderColor: theme.colors.primary,
              },
            ]}
          >
            <Ionicons name="add-circle-outline" size={16} color={theme.colors.primary} />
            <Text style={{ color: theme.colors.primary, fontSize: 13, fontWeight: '700' }}>
              Add new saved location
            </Text>
          </Pressable>
        </View>
      ) : null}

      <View style={{ height: theme.spacing.sm }} />
      <AccessibleInput
        label="Destination"
        value={journeyDraft.destinationQuery}
        onChangeText={handleDestinationInput}
        onSubmitEditing={() => void handleFindRoutes()}
        returnKeyType="search"
        placeholder="Type destination or pick on map"
        error={error}
      />

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
        <Pressable
          onPress={() =>
            setMapTarget((cur) => (cur === 'DEST' ? null : 'DEST'))
          }
          style={pillStyle(mapTarget === 'DEST')}
        >
          <Ionicons name="pin-outline" size={14} color={theme.colors.primary} />
          <Text style={[styles.pillText, { color: theme.colors.textPrimary }]}>
            {mapTarget === 'DEST' ? 'Hide map' : 'Pick destination on map'}
          </Text>
        </Pressable>
      </View>

      {mapTarget ? (
        <View style={{ marginBottom: theme.spacing.md }}>
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.caption,
              marginBottom: 6,
            }}
          >
            Tap anywhere on the map to set your{' '}
            {mapTarget === 'ORIGIN' ? 'starting point' : 'destination'}:
          </Text>
          <RouteMapView
            showLayersButton
            showRecenterButton
            origin={
              journeyDraft.originLat != null && journeyDraft.originLng != null
                ? { latitude: journeyDraft.originLat, longitude: journeyDraft.originLng }
                : undefined
            }
            destination={
              journeyDraft.destination
                ? {
                    latitude: journeyDraft.destination.latitude,
                    longitude: journeyDraft.destination.longitude,
                  }
                : undefined
            }
            onSelectCoordinate={(coord) => {
              if (mapTarget === 'ORIGIN') {
                updateJourneyDraft({
                  originLabel: 'Finding place name...',
                  originLat: coord.latitude,
                  originLng: coord.longitude,
                });
                void reverseGeocodePlace(coord, 'Selected Start').then((resolved) => {
                  updateJourneyDraft({
                    originLabel: resolved.label,
                    originLat: resolved.latitude,
                    originLng: resolved.longitude,
                  });
                });
              } else {
                const pendingId = `map-pin-${Date.now()}`;
                updateJourneyDraft({
                  destinationQuery: 'Finding place name...',
                  destination: {
                    id: pendingId,
                    label: 'Selected Destination',
                    address: `${coord.latitude.toFixed(5)}, ${coord.longitude.toFixed(5)}`,
                    latitude: coord.latitude,
                    longitude: coord.longitude,
                  },
                });
                void reverseGeocodePlace(coord, 'Selected Destination').then((resolved) => {
                  updateJourneyDraft({
                    destinationQuery: resolved.label,
                    destination: resolved,
                  });
                });
              }
            }}
          />
        </View>
      ) : null}

      {placeNotice ? (
        <View style={{ marginBottom: theme.spacing.sm }}>
          <StatusBadge label={placeNotice} tone="warning" />
        </View>
      ) : null}

      {displayedDestinationChoices.length > 0 ? (
        <View style={{ gap: 6, marginBottom: theme.spacing.md }}>
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: 11,
              fontWeight: '700',
              textTransform: 'uppercase',
            }}
          >
            {journeyDraft.destinationQuery.trim() ? 'Matching Places' : 'Recent Searches'}
          </Text>
          {displayedDestinationChoices.map((p) => (
            <Pressable
              key={p.id}
              onPress={() =>
                updateJourneyDraft({
                  destination: p,
                  destinationQuery: p.label,
                })
              }
              style={[
                styles.compactResultRow,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Ionicons
                name={journeyDraft.destinationQuery.trim() ? 'location-outline' : 'time-outline'}
                size={16}
                color={theme.colors.primary}
              />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{ color: theme.colors.textPrimary, fontSize: 13.5, fontWeight: '600' }}
                >
                  {p.label}
                </Text>
                {p.address ? (
                  <Text
                    numberOfLines={1}
                    style={{ color: theme.colors.textSecondary, fontSize: 11.5 }}
                  >
                    {p.address}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      <Text
        style={{
          color: theme.colors.textPrimary,
          fontSize: 13,
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: 0.4,
          marginBottom: 8,
        }}
      >
        Transportation preference
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TRANSPORT_MODES.map((m) => {
          const active = journeyDraft.transportMode === m.value;
          return (
            <Pressable
              key={m.value}
              onPress={() => updateJourneyDraft({ transportMode: m.value })}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={[
                styles.modeCard,
                {
                  backgroundColor: active
                    ? theme.colors.accentSurface
                    : theme.colors.surface,
                  borderColor: active ? theme.colors.primary : theme.colors.border,
                  borderWidth: active ? 1.5 : 1,
                },
              ]}
            >
              <Ionicons
                name={m.icon}
                size={18}
                color={active ? theme.colors.primary : theme.colors.textSecondary}
              />
              <Text
                style={{
                  color: active ? theme.colors.primary : theme.colors.textPrimary,
                  fontSize: 13,
                  fontWeight: active ? '700' : '600',
                }}
              >
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text
        style={{
          color: theme.colors.textPrimary,
          fontSize: 13,
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: 0.4,
          marginTop: 18,
          marginBottom: 8,
        }}
      >
        Route objective
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {RANKING_OBJECTIVES.map((obj) => {
          const active = journeyDraft.rankingMode === obj.value;
          return (
            <Pressable
              key={obj.value}
              onPress={() => updateJourneyDraft({ rankingMode: obj.value })}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={[
                styles.objectivePill,
                {
                  backgroundColor: active
                    ? theme.colors.primary
                    : theme.colors.surface,
                  borderColor: active ? theme.colors.primary : theme.colors.border,
                },
              ]}
            >
              <Ionicons
                name={obj.icon}
                size={15}
                color={active ? theme.colors.primaryText : theme.colors.textSecondary}
              />
              <Text
                style={{
                  color: active ? theme.colors.primaryText : theme.colors.textPrimary,
                  fontSize: 12.5,
                  fontWeight: '700',
                }}
              >
                {obj.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ height: theme.spacing.lg }} />
      <AccessibleButton label="Compare accessible routes" onPress={() => void handleFindRoutes()} />
      <View style={{ height: theme.spacing.sm }} />
      <AccessibleButton label="Back" variant="outline" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  pillRow: {
    gap: 8,
    paddingVertical: 2,
  },
  smallPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  compactResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  modeCard: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
  },
  objectivePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    borderRadius: 99,
    borderWidth: 1,
  },
});
