import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { AccessibleButton } from '../../components/AccessibleButton';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StatusBadge } from '../../components/StatusBadge';
import { RouteMapView } from '../../components/RouteMapView';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { triggerNavigationHaptic } from '../../services/navigation/haptics';
import { getSpeechLocale } from '../../i18n';
import { LatLng } from '../../types/domain';

function CompactMapButton({
  icon,
  label,
  onPress,
  backgroundColor,
  textColor,
  borderColor,
  accessibilityHint,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  backgroundColor: string;
  textColor: string;
  borderColor?: string;
  accessibilityHint?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.compactBtn,
        {
          backgroundColor,
          borderColor: borderColor ?? 'transparent',
          borderWidth: borderColor ? 1 : 0,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={18} color={textColor} />
      <Text style={[styles.compactBtnText, { color: textColor }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function LiveNavigationScreen() {
  const theme = useAppTheme();
  const { profile, journeyDraft, updateNavigationState, clearNavigationState } =
    useAppState();
  const route = journeyDraft.selectedRoute;
  const [stepIndex, setStepIndex] = useState(0);
  const [userGps, setUserGps] = useState<LatLng | undefined>(
    journeyDraft.originLat != null && journeyDraft.originLng != null
      ? { latitude: journeyDraft.originLat, longitude: journeyDraft.originLng }
      : undefined
  );
  const [gpsActive, setGpsActive] = useState(false);

  useEffect(() => {
    let sub: Location.LocationSubscription | null = null;
    let active = true;

    (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== 'granted' || !active) return;

        setGpsActive(true);
        sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            distanceInterval: 5,
            timeInterval: 3000,
          },
          (pos) => {
            if (!active) return;
            setUserGps({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            });
          }
        );
      } catch {
        // Fallback cleanly if GPS unavailable
      }
    })();

    return () => {
      active = false;
      sub?.remove();
    };
  }, []);

  useEffect(() => {
    if (!route) return;
    const nextStep = route.steps[stepIndex] ?? route.steps[0];
    const remaining = route.steps.slice(stepIndex);
    const meters = remaining.reduce((acc, s) => acc + s.distanceMeters, 0);
    const minutes = Math.max(
      1,
      Math.round(remaining.reduce((acc, s) => acc + s.durationSeconds, 0) / 60)
    );
    updateNavigationState({
      isNavigating: true,
      stepIndex,
      totalSteps: route.steps.length,
      currentInstruction: nextStep?.instruction,
      remainingMeters: meters,
      remainingMinutes: minutes,
      arrivalText: route.arrivalText,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.id, stepIndex]);

  if (!route) {
    return (
      <ScreenContainer>
        <Text
          style={{
            color: theme.colors.textPrimary,
            fontSize: theme.typography.heading,
            fontWeight: theme.typography.weightBold,
          }}
        >
          No active route selected
        </Text>
        <View style={{ height: theme.spacing.md }} />
        <AccessibleButton
          label="Back to Planner"
          onPress={() => router.replace('/journey/planner')}
        />
      </ScreenContainer>
    );
  }

  const currentStep = route.steps[stepIndex] ?? route.steps[0];
  const remainingSteps = route.steps.slice(stepIndex);
  const remainingMeters = remainingSteps.reduce((acc, s) => acc + s.distanceMeters, 0);
  const remainingMin = Math.max(
    1,
    Math.round(remainingSteps.reduce((acc, s) => acc + s.durationSeconds, 0) / 60)
  );
  const isFinalStep = stepIndex >= route.steps.length - 1;

  const announceStep = (text: string) => {
    if (!profile.interfacePrefs.voiceGuidance) return;
    Speech.stop();
    Speech.speak(text, {
      language: getSpeechLocale(profile.personal.preferredLanguage),
      rate: profile.interfacePrefs.speechSpeed,
    });
  };

  const handleNextStep = async () => {
    if (!isFinalStep) {
      const next = stepIndex + 1;
      setStepIndex(next);
      await triggerNavigationHaptic(
        'APPROACHING_TURN',
        profile.interfacePrefs.vibrationEnabled
      );
      announceStep(route.steps[next].instruction);
    } else {
      await triggerNavigationHaptic(
        'DESTINATION_REACHED',
        profile.interfacePrefs.vibrationEnabled
      );
      router.replace('/journey/arrived');
    }
  };

  const handleSimulateWrongTurn = async () => {
    await triggerNavigationHaptic(
      'WRONG_DIRECTION',
      profile.interfacePrefs.vibrationEnabled
    );
    announceStep('Wrong direction detected. Recalculating accessible route.');
  };

  const stepIcon: keyof typeof Ionicons.glyphMap =
    currentStep.travelMode === 'TRANSIT'
      ? 'bus-outline'
      : currentStep.travelMode === 'DRIVE'
        ? 'car-outline'
        : 'walk-outline';

  const originCoord =
    journeyDraft.originLat != null && journeyDraft.originLng != null
      ? { latitude: journeyDraft.originLat, longitude: journeyDraft.originLng }
      : route.polylinePoints?.[0];

  const destinationCoord =
    journeyDraft.destination
      ? {
          latitude: journeyDraft.destination.latitude,
          longitude: journeyDraft.destination.longitude,
        }
      : route.polylinePoints?.[Math.max(0, (route.polylinePoints?.length ?? 1) - 1)];

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.root, { backgroundColor: theme.colors.background }]}
    >
      {/* Top ~1/3: Turn-by-turn instruction & voice status */}
      <View
        style={[
          styles.topThird,
          {
            backgroundColor: theme.colors.primary,
            paddingHorizontal: theme.spacing.md,
            paddingVertical: theme.spacing.sm,
          },
        ]}
      >
        <View style={styles.topBarRow}>
          <View style={styles.topBarLeft}>
            <View
              style={[
                styles.turnIconCircle,
                { backgroundColor: 'rgba(255,255,255,0.18)' },
              ]}
            >
              <Ionicons name={stepIcon} size={22} color={theme.colors.primaryText} />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: theme.colors.primaryText,
                  fontSize: theme.typography.caption,
                  fontWeight: theme.typography.weightBold,
                }}
              >
                STEP {stepIndex + 1}/{route.steps.length} • {remainingMeters}m • ~{remainingMin} min
              </Text>
              <Text
                style={{
                  color: theme.colors.primaryText,
                  fontSize: theme.typography.caption - 1,
                  opacity: 0.9,
                }}
              >
                {gpsActive ? 'Live GPS active' : 'GPS standby'} • {route.arrivalText}
              </Text>
            </View>
          </View>

          <View style={styles.topBarRight}>
            {route.isDevelopmentFallback ? (
              <StatusBadge label="Sample" tone="warning" />
            ) : null}
            <Pressable
              onPress={() => announceStep(currentStep.instruction)}
              accessibilityRole="button"
              accessibilityLabel="Speak current instruction"
              style={styles.voiceIconBtn}
            >
              <Ionicons
                name="volume-high-outline"
                size={22}
                color={theme.colors.primaryText}
              />
            </Pressable>
          </View>
        </View>

        <View style={styles.instructionWrap}>
          <Text
            accessibilityLiveRegion="polite"
            numberOfLines={3}
            style={{
              color: theme.colors.primaryText,
              fontSize: theme.typography.heading,
              fontWeight: theme.typography.weightBold,
              lineHeight: theme.typography.heading * 1.25,
            }}
          >
            {currentStep.instruction}
          </Text>
          {currentStep.stopName ? (
            <Text
              numberOfLines={1}
              style={{
                color: theme.colors.primaryText,
                fontSize: theme.typography.caption,
                marginTop: 4,
                opacity: 0.95,
              }}
            >
              Approaching stop: {currentStep.stopName}
            </Text>
          ) : null}
        </View>
      </View>

      {/* Remaining ~2/3: Interactive Amazon Location Map + compact floating controls */}
      <View style={styles.mapTwoThirds}>
        <RouteMapView
          fillParent
          followUser
          showsUserLocation
          userLocation={userGps}
          origin={originCoord}
          destination={destinationCoord}
          polylinePoints={route.polylinePoints}
        />

        <View style={styles.floatingControlsBar}>
          <CompactMapButton
            icon="volume-high"
            label="Voice"
            onPress={() => announceStep(currentStep.instruction)}
            backgroundColor={theme.colors.surface}
            textColor={theme.colors.textPrimary}
            borderColor={theme.colors.border}
            accessibilityHint="Speaks the current navigation instruction"
          />
          <CompactMapButton
            icon={isFinalStep ? 'checkmark-circle' : 'arrow-forward'}
            label={isFinalStep ? 'Arrive' : 'Next'}
            onPress={() => void handleNextStep()}
            backgroundColor={theme.colors.primary}
            textColor={theme.colors.primaryText}
            accessibilityHint="Advances to the next navigation step"
          />
          <CompactMapButton
            icon="refresh"
            label="Reroute"
            onPress={() => void handleSimulateWrongTurn()}
            backgroundColor={theme.colors.surface}
            textColor={theme.colors.accent}
            borderColor={theme.colors.border}
            accessibilityHint="Triggers wrong-turn vibration alert and reroute announcement"
          />
          <CompactMapButton
            icon="close"
            label="End"
            onPress={() => {
              clearNavigationState();
              router.replace('/(tabs)');
            }}
            backgroundColor={theme.colors.danger}
            textColor="#FFFFFF"
            accessibilityHint="Ends live navigation and returns home"
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topThird: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  turnIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  instructionWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingTop: 6,
  },
  mapTwoThirds: {
    flex: 2,
    position: 'relative',
  },
  floatingControlsBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  compactBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  compactBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
