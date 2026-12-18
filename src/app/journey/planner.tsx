import React, { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { ChoiceGroup, ChoiceItem } from '../../components/ChoiceGroup';
import { StatusBadge } from '../../components/StatusBadge';
import { RouteMapView } from '../../components/RouteMapView';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import {
  PlaceCandidate,
  RankingMode,
  StairSlopePreference,
  TransportMode,
} from '../../types/domain';
import { DEV_SAMPLE_PLACES } from '../../services/mapping/devFallbackProvider';
import {
  geocodeAddressOnDevice,
  getCurrentCoordinatesOnDevice,
  getMappingProvider,
} from '../../services/mapping/mappingProvider';

const TRANSPORT_MODES: ChoiceItem<TransportMode>[] = [
  { value: 'TRANSIT', label: 'Public transportation' },
  { value: 'WALK', label: 'Walking' },
  { value: 'DRIVE', label: 'Personal vehicle' },
  { value: 'MULTIMODAL', label: 'Combination of transport modes' },
];

const RANKING_OBJECTIVES: ChoiceItem<RankingMode>[] = [
  {
    value: 'BALANCED',
    label: 'Balanced (Recommended)',
    description: 'Balances duration, walking distance, transfers, and available fare',
  },
  {
    value: 'FASTEST',
    label: 'Fastest',
    description: 'Prioritizes shortest duration while honoring mandatory accessibility rules',
  },
  {
    value: 'CHEAPEST',
    label: 'Cheapest',
    description: 'Prioritizes lower fare when reliable fare data is available',
  },
];

const STAIR_CHOICES: ChoiceItem<StairSlopePreference>[] = [
  { value: 'YES', label: 'Can use stairs' },
  { value: 'WITH_DIFFICULTY', label: 'With difficulty' },
  { value: 'NO', label: 'Must avoid stairs' },
];

export default function JourneyPlannerScreen() {
  const theme = useAppTheme();
  const { profile, journeyDraft, updateJourneyDraft } = useAppState();
  const [locLoading, setLocLoading] = useState(false);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [placeResults, setPlaceResults] = useState<PlaceCandidate[]>(DEV_SAMPLE_PLACES);
  const [placeNotice, setPlaceNotice] = useState<string | undefined>();
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [error, setError] = useState('');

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
      updateJourneyDraft({
        originLabel: `GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
        originLat: pos.coords.latitude,
        originLng: pos.coords.longitude,
      });
    } catch {
      setError('Could not read GPS right now. Enter your starting point manually.');
    } finally {
      setLocLoading(false);
    }
  };

  const handleSearchPlaces = async () => {
    setSearchingPlaces(true);
    setError('');
    try {
      const res = await getMappingProvider().searchPlaces(journeyDraft.destinationQuery);
      setPlaceResults(res.places);
      setPlaceNotice(res.notice);
    } finally {
      setSearchingPlaces(false);
    }
  };

  const handleFindRoutes = async () => {
    if (!journeyDraft.destinationQuery.trim() && !journeyDraft.destination) {
      setError('Please enter, search, or pick a destination.');
      return;
    }
    setError('');

    const patch: Partial<typeof journeyDraft> = {};
    if (journeyDraft.originLat == null || journeyDraft.originLng == null) {
      if (journeyDraft.originLabel.trim().toLowerCase() === 'current location') {
        const gps = await getCurrentCoordinatesOnDevice();
        if (gps) {
          patch.originLat = gps.latitude;
          patch.originLng = gps.longitude;
        }
      } else {
        const geoOrigin = await geocodeAddressOnDevice(journeyDraft.originLabel);
        if (geoOrigin) {
          patch.originLat = geoOrigin.latitude;
          patch.originLng = geoOrigin.longitude;
        }
      }
    }

    if (!journeyDraft.destination && journeyDraft.destinationQuery.trim()) {
      const geoDest = await geocodeAddressOnDevice(journeyDraft.destinationQuery);
      if (geoDest) {
        patch.destination = geoDest;
      }
    }

    if (Object.keys(patch).length > 0) {
      updateJourneyDraft(patch);
    }

    router.push('/journey/routes');
  };

  const overrides = journeyDraft.overrides;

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
      <AccessibleButton
        label="Use current GPS location"
        variant="outline"
        loading={locLoading}
        onPress={() => void handleUseCurrentGps()}
      />

      {profile.personal.homeAddress ? (
        <View style={{ marginTop: 8 }}>
          <AccessibleButton
            label={`Use saved ${profile.personal.homeAddress.label} as start`}
            variant="secondary"
            onPress={() =>
              updateJourneyDraft({
                originLabel: profile.personal.homeAddress?.fullAddress || 'Home',
                originLat: profile.personal.homeAddress?.latitude,
                originLng: profile.personal.homeAddress?.longitude,
              })
            }
          />
        </View>
      ) : null}

      <View style={{ height: theme.spacing.md }} />
      <AccessibleInput
        label="Destination"
        value={journeyDraft.destinationQuery}
        onChangeText={(destinationQuery) =>
          updateJourneyDraft({ destinationQuery, destination: undefined })
        }
        onSubmitEditing={() => void handleSearchPlaces()}
        returnKeyType="search"
        placeholder="Search places or tap Pick on Map"
        error={error}
      />

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: theme.spacing.sm }}>
        <View style={{ flex: 1 }}>
          <AccessibleButton
            label="Search places"
            variant="secondary"
            loading={searchingPlaces}
            onPress={() => void handleSearchPlaces()}
          />
        </View>
        <View style={{ flex: 1 }}>
          <AccessibleButton
            label={showMapPicker ? 'Hide map' : 'Pick on map'}
            variant="outline"
            onPress={() => setShowMapPicker((v) => !v)}
          />
        </View>
      </View>

      {showMapPicker ? (
        <View style={{ marginBottom: theme.spacing.md }}>
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.caption,
              marginBottom: 6,
            }}
          >
            Tap anywhere on the map to set your destination pin:
          </Text>
          <RouteMapView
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
              const label = `Pinned (${coord.latitude.toFixed(4)}, ${coord.longitude.toFixed(4)})`;
              updateJourneyDraft({
                destinationQuery: label,
                destination: {
                  id: `map-pin-${Date.now()}`,
                  label,
                  address: label,
                  latitude: coord.latitude,
                  longitude: coord.longitude,
                },
              });
            }}
          />
        </View>
      ) : null}

      {placeNotice ? (
        <View style={{ marginBottom: theme.spacing.sm }}>
          <StatusBadge label={placeNotice} tone="warning" />
        </View>
      ) : null}

      <View style={{ gap: 8, marginBottom: theme.spacing.lg }}>
        {profile.personal.homeAddress ? (
          <AccessibleButton
            label={`${profile.personal.homeAddress.label}: ${profile.personal.homeAddress.fullAddress}`}
            variant="outline"
            onPress={() =>
              updateJourneyDraft({
                destination: {
                  id: 'saved-home-address',
                  label: profile.personal.homeAddress?.label || 'Home',
                  address: profile.personal.homeAddress?.fullAddress || '',
                  latitude: profile.personal.homeAddress?.latitude ?? 17.4344,
                  longitude: profile.personal.homeAddress?.longitude ?? 78.5013,
                },
                destinationQuery:
                  profile.personal.homeAddress?.fullAddress || 'Home',
              })
            }
          />
        ) : null}
        {placeResults.map((p) => (
          <AccessibleButton
            key={p.id}
            label={p.address ? `${p.label} — ${p.address}` : p.label}
            variant="secondary"
            onPress={() =>
              updateJourneyDraft({
                destination: p,
                destinationQuery: p.label,
              })
            }
          />
        ))}
      </View>

      <Text
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.subheading,
          fontWeight: theme.typography.weightBold,
          marginBottom: theme.spacing.sm,
        }}
      >
        Transportation preference
      </Text>
      <ChoiceGroup
        items={TRANSPORT_MODES}
        selectedValues={[journeyDraft.transportMode]}
        onToggle={(transportMode) => updateJourneyDraft({ transportMode })}
      />

      <Text
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.subheading,
          fontWeight: theme.typography.weightBold,
          marginTop: theme.spacing.lg,
          marginBottom: theme.spacing.sm,
        }}
      >
        Route objective
      </Text>
      <ChoiceGroup
        items={RANKING_OBJECTIVES}
        selectedValues={[journeyDraft.rankingMode]}
        onToggle={(rankingMode) => updateJourneyDraft({ rankingMode })}
      />

      <View
        style={{
          marginTop: theme.spacing.lg,
          padding: theme.spacing.md,
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderWidth: theme.highContrast ? 2 : 1,
          borderRadius: theme.radii.md,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Text
            style={{
              flex: 1,
              color: theme.colors.textPrimary,
              fontSize: theme.typography.body,
              fontWeight: theme.typography.weightBold,
            }}
          >
            Override preferences for this trip only
          </Text>
          <Switch
            accessibilityLabel="Override preferences for this trip only"
            value={overrides.enabled}
            onValueChange={(enabled) =>
              updateJourneyDraft({
                overrides: {
                  ...overrides,
                  enabled,
                  stairPreference:
                    overrides.stairPreference ?? profile.mobility.stairPreference,
                },
              })
            }
          />
        </View>
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.caption,
            marginTop: 4,
          }}
        >
          Saved default profile remains unchanged.
        </Text>

        {overrides.enabled ? (
          <View style={{ marginTop: theme.spacing.md }}>
            <ChoiceGroup
              items={STAIR_CHOICES}
              selectedValues={[
                overrides.stairPreference ?? profile.mobility.stairPreference,
              ]}
              onToggle={(stairPreference) =>
                updateJourneyDraft({
                  overrides: { ...overrides, stairPreference },
                })
              }
            />
          </View>
        ) : null}
      </View>

      <View style={{ height: theme.spacing.lg }} />
      <AccessibleButton label="Compare accessible routes" onPress={() => void handleFindRoutes()} />
      <View style={{ height: theme.spacing.sm }} />
      <AccessibleButton label="Back" variant="outline" onPress={() => router.back()} />
    </ScreenContainer>
  );
}
