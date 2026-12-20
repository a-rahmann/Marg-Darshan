import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { RouteMapView } from '../../components/RouteMapView';
import { WrittenRoutePlan } from '../../components/WrittenRoutePlan';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import {
  fetchWeatherForLocation,
  LocationWeather,
} from '../../services/weather/weatherService';
import { getMappingProvider, recordPlannedJourneyInAws } from '../../services/mapping/mappingProvider';
import { shareLocation } from '../../services/mapping/shareLocation';
import { rankRoutes } from '../../ranking/routeRanking';
import { AccessibilityStatus, RouteOption } from '../../types/domain';

const ACCESSIBILITY_BADGE: Record<
  AccessibilityStatus,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  ACCESSIBLE: { label: 'Step-free info reported', tone: 'success' },
  PARTIAL: { label: 'Partially accessible', tone: 'warning' },
  NOT_ACCESSIBLE: { label: 'Not accessible (stairs/barrier)', tone: 'danger' },
  UNKNOWN: { label: 'Accessibility: Unknown', tone: 'neutral' },
};

export default function RouteComparisonScreen() {
  const theme = useAppTheme();
  const {
    profile,
    journeyDraft,
    reports,
    selectRouteForNavigation,
    setLatestComputedRoutes,
  } = useAppState();

  const destinationLabel =
    journeyDraft.destination?.label ||
    journeyDraft.destinationQuery ||
    'Selected destination';

  const [rawRoutes, setRawRoutes] = useState<RouteOption[]>([]);
  const [routeSource, setRouteSource] = useState<'AMAZON_LOCATION_ROUTES' | 'DEVELOPMENT_FALLBACK'>(
    'DEVELOPMENT_FALLBACK'
  );
  const [routeNotice, setRouteNotice] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [focusedRouteId, setFocusedRouteId] = useState<string | null>(null);

  const [weather, setWeather] = useState<LocationWeather | null>(null);

  const weatherLat =
    journeyDraft.destination?.latitude ?? journeyDraft.originLat ?? 17.385;
  const weatherLng =
    journeyDraft.destination?.longitude ?? journeyDraft.originLng ?? 78.4867;

  useEffect(() => {
    let active = true;
    void fetchWeatherForLocation(weatherLat, weatherLng).then((w) => {
      if (active) setWeather(w);
    });
    return () => {
      active = false;
    };
  }, [weatherLat, weatherLng]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await getMappingProvider().computeRoutes({
          originText: journeyDraft.originLabel,
          destinationText: destinationLabel,
          originLat: journeyDraft.originLat,
          originLng: journeyDraft.originLng,
          destinationLat: journeyDraft.destination?.latitude,
          destinationLng: journeyDraft.destination?.longitude,
          transportMode: journeyDraft.transportMode,
          preferLessWalking:
            journeyDraft.overrides.enabled &&
            journeyDraft.overrides.preferLessWalking != null
              ? journeyDraft.overrides.preferLessWalking
              : profile.mobility.preferLessWalking,
        });
        if (!active) return;
        setRawRoutes(res.routes);
        setLatestComputedRoutes(res.routes);
        setRouteSource(res.source);
        setRouteNotice(res.notice);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [
    journeyDraft.originLabel,
    journeyDraft.originLat,
    journeyDraft.originLng,
    destinationLabel,
    journeyDraft.destination?.latitude,
    journeyDraft.destination?.longitude,
    journeyDraft.transportMode,
    journeyDraft.overrides.enabled,
    journeyDraft.overrides.preferLessWalking,
    profile.mobility.preferLessWalking,
    setLatestComputedRoutes,
  ]);

  const rankedResults = useMemo(() => {
    return rankRoutes(
      rawRoutes,
      profile.mobility,
      journeyDraft.rankingMode,
      reports,
      journeyDraft.overrides
    );
  }, [
    rawRoutes,
    profile.mobility,
    journeyDraft.rankingMode,
    reports,
    journeyDraft.overrides,
  ]);

  const focusedRoute =
    rankedResults.find((r) => r.route.id === focusedRouteId)?.route ??
    rankedResults.find((r) => !r.excluded)?.route ??
    rankedResults[0]?.route;

  const handleSelect = async (route: RouteOption) => {
    await selectRouteForNavigation(route);
    void recordPlannedJourneyInAws({
      originLabel: journeyDraft.originLabel,
      originLat: journeyDraft.originLat,
      originLng: journeyDraft.originLng,
      destinationLabel,
      destinationLat: journeyDraft.destination?.latitude,
      destinationLng: journeyDraft.destination?.longitude,
      transportMode: journeyDraft.transportMode,
      rankingMode: journeyDraft.rankingMode,
      selectedRoute: route,
    });
    router.push('/journey/navigate');
  };

  return (
    <ScreenContainer>
      <Text
        accessibilityRole="header"
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.title,
          fontWeight: theme.typography.weightBold,
        }}
      >
        Compare Routes
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4, marginBottom: theme.spacing.sm }}>
        <Text
          style={{
            flex: 1,
            color: theme.colors.textSecondary,
            fontSize: theme.typography.body,
          }}
        >
          {journeyDraft.originLabel} → {destinationLabel} ({journeyDraft.rankingMode})
        </Text>
        {journeyDraft.destination ? (
          <Pressable
            onPress={() =>
              void shareLocation({
                label: destinationLabel,
                address: journeyDraft.destination?.address || destinationLabel,
                latitude: journeyDraft.destination!.latitude,
                longitude: journeyDraft.destination!.longitude,
              })
            }
            accessibilityRole="button"
            accessibilityLabel="Share destination"
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 99,
              borderWidth: 1,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface,
            }}
          >
            <Text style={{ color: theme.colors.primary, fontSize: theme.typography.caption, fontWeight: '700' }}>
              Share
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={{ marginBottom: theme.spacing.sm }}>
        <StatusBadge
          label={
            routeSource === 'AMAZON_LOCATION_ROUTES'
              ? 'Amazon Location Routes'
              : 'Development Fallback Routes'
          }
          tone={routeSource === 'AMAZON_LOCATION_ROUTES' ? 'success' : 'warning'}
        />
        {routeNotice ? (
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.caption,
              marginTop: 4,
            }}
          >
            {routeNotice}
          </Text>
        ) : null}
      </View>

      <View style={{ marginBottom: theme.spacing.md }}>
        <RouteMapView
          showLayersButton
          showRecenterButton
          forceFootpathsOverlay={journeyDraft.transportMode === 'WALK'}
          origin={
            journeyDraft.originLat != null && journeyDraft.originLng != null
              ? { latitude: journeyDraft.originLat, longitude: journeyDraft.originLng }
              : focusedRoute?.polylinePoints?.[0]
          }
          destination={
            journeyDraft.destination
              ? {
                  latitude: journeyDraft.destination.latitude,
                  longitude: journeyDraft.destination.longitude,
                }
              : focusedRoute?.polylinePoints?.[
                  (focusedRoute.polylinePoints?.length ?? 1) - 1
                ]
          }
          polylinePoints={focusedRoute?.polylinePoints}
          alternativePolylines={rankedResults
            .filter((item) => item.route.id !== focusedRoute?.id && item.route.polylinePoints?.length)
            .map((item) => ({
              id: item.route.id,
              points: item.route.polylinePoints!,
              durationMinutes: item.route.durationMinutes,
            }))}
        />
      </View>

      {weather ? (
        <View
          style={{
            backgroundColor: theme.colors.accentSurface,
            borderColor: theme.colors.border,
            borderWidth: 1,
            borderRadius: theme.radii.md,
            padding: theme.spacing.md,
            marginBottom: theme.spacing.md,
          }}
        >
          <Text
            style={{
              color: theme.colors.textPrimary,
              fontSize: theme.typography.body,
              fontWeight: theme.typography.weightBold,
            }}
          >
            Weather at {destinationLabel}: {weather.temperatureC}°C • {weather.condition}
          </Text>
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.caption,
              marginTop: 4,
            }}
          >
            {weather.advisory ?? `Feels like ${weather.feelsLikeC}°C • Wind ${weather.windKmh} km/h`}
          </Text>
        </View>
      ) : null}

      {loading ? (
        <View style={{ paddingVertical: 32, alignItems: 'center' }}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.body,
              marginTop: 10,
            }}
          >
            Calculating and ranking accessible routes...
          </Text>
        </View>
      ) : rankedResults.length === 0 ? (
        <View style={{ paddingVertical: 20 }}>
          <Text
            style={{
              color: theme.colors.textPrimary,
              fontSize: theme.typography.body,
              marginBottom: theme.spacing.md,
            }}
          >
            No routes were returned for these locations. Try adjusting your transport mode or destination.
          </Text>
        </View>
      ) : (
        rankedResults.map((item, idx) => {
          const { route, excluded, exclusionReason } = item;
          const acc = ACCESSIBILITY_BADGE[route.accessibilityStatus];
          const currencySymbol =
            route.fareCurrency && route.fareCurrency !== 'INR'
              ? `${route.fareCurrency} `
              : '₹';
          const fareLabel =
            route.fareStatus === 'UNAVAILABLE'
              ? 'Fare: Unavailable'
              : `${route.fareStatus === 'APPROXIMATE' ? 'Est. fare' : 'Fare'}: ${currencySymbol}${route.fareAmountInr}`;

          return (
            <Pressable
              key={route.id}
              onPress={() => setFocusedRouteId(route.id)}
              accessibilityRole="button"
              accessibilityLabel={`Preview route ${route.summary}`}
              style={{
                backgroundColor: theme.colors.surface,
                borderColor:
                  focusedRoute?.id === route.id
                    ? theme.colors.primary
                    : theme.colors.border,
                borderWidth: focusedRoute?.id === route.id ? 2.5 : 1.5,
                borderRadius: theme.radii.md,
                padding: theme.spacing.md,
                marginBottom: theme.spacing.md,
                opacity: excluded ? 0.65 : 1,
              }}
            >
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                {idx === 0 && !excluded ? (
                  <StatusBadge label="Top Recommended" tone="info" />
                ) : null}
                <StatusBadge label={acc.label} tone={acc.tone} />
                {route.isDevelopmentFallback ? (
                  <StatusBadge label="Dev Sample Route" tone="warning" />
                ) : null}
              </View>

              <Text
                style={{
                  color: theme.colors.textPrimary,
                  fontSize: theme.typography.subheading,
                  fontWeight: theme.typography.weightBold,
                }}
              >
                {route.summary}
              </Text>

              <Text
                style={{
                  color: theme.colors.textPrimary,
                  fontSize: theme.typography.body,
                  marginTop: 6,
                }}
              >
                {route.durationMinutes} min • {(route.totalDistanceMeters / 1000).toFixed(1)} km total •{' '}
                {route.walkingDistanceMeters}m walking • {route.transfers} transfers
              </Text>

              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: theme.typography.caption,
                  marginTop: 4,
                }}
              >
                {route.departureText} • {route.arrivalText} • {fareLabel}
              </Text>

              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: theme.typography.caption,
                  marginTop: 4,
                }}
              >
                Surface: {route.surfaceCondition}
              </Text>

              <Text
                style={{
                  color: excluded ? theme.colors.danger : theme.colors.primary,
                  fontSize: theme.typography.caption,
                  fontWeight: theme.typography.weightMedium,
                  marginTop: 8,
                }}
              >
                {excluded ? `Filtered out: ${exclusionReason}` : `Why: ${route.recommendationReason}`}
              </Text>

              {focusedRoute?.id === route.id ? (
                <View style={{ marginTop: theme.spacing.md }}>
                  <WrittenRoutePlan
                    route={route}
                    originLabel={journeyDraft.originLabel}
                    destinationLabel={destinationLabel}
                    vibrationEnabled={profile.interfacePrefs.vibrationEnabled}
                  />
                </View>
              ) : (
                <Text
                  style={{
                    color: theme.colors.textSecondary,
                    fontSize: theme.typography.caption - 1,
                    marginTop: 8,
                  }}
                >
                  Tap this route to view the written step-by-step plan ({route.steps.length} steps)
                </Text>
              )}

              {!excluded ? (
                <View style={{ marginTop: theme.spacing.md }}>
                  <AccessibleButton
                    label="Select & Start Navigation"
                    onPress={() => void handleSelect(route)}
                  />
                </View>
              ) : null}
            </Pressable>
          );
        })
      )}

      <AccessibleButton label="Modify trip options" variant="outline" onPress={() => router.back()} />
    </ScreenContainer>
  );
}
