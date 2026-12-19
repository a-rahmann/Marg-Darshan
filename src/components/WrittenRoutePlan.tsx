import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../theme/ThemeContext';
import { RouteOption, RouteStep } from '../types/domain';

interface WrittenRoutePlanProps {
  route: RouteOption;
  originLabel?: string;
  destinationLabel?: string;
  activeStepIndex?: number;
  vibrationEnabled?: boolean;
}

function formatDistance(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  return `${Math.round(meters)} m`;
}

function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  return `~${mins} min`;
}

function modeMeta(travelMode: RouteStep['travelMode']): {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
} {
  if (travelMode === 'TRANSIT') return { icon: 'bus-outline', label: 'Transit' };
  if (travelMode === 'DRIVE') return { icon: 'car-outline', label: 'Drive' };
  return { icon: 'walk-outline', label: 'Walk' };
}

export function WrittenRoutePlan({
  route,
  originLabel,
  destinationLabel,
  activeStepIndex,
  vibrationEnabled = true,
}: WrittenRoutePlanProps) {
  const theme = useAppTheme();

  return (
    <View
      accessible
      accessibilityLabel={`Written route plan with ${route.steps.length} steps`}
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderWidth: theme.highContrast ? 2 : 1,
          borderRadius: theme.radii.md,
          padding: theme.spacing.md,
        },
      ]}
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <View
          style={[
            styles.headerIconWrap,
            { backgroundColor: theme.colors.accentSurface },
          ]}
        >
          <Ionicons name="reader-outline" size={20} color={theme.colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            accessibilityRole="header"
            style={{
              color: theme.colors.textPrimary,
              fontSize: theme.typography.subheading,
              fontWeight: theme.typography.weightBold,
            }}
          >
            Written Route Plan
          </Text>
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.caption - 1,
              marginTop: 2,
            }}
          >
            {route.steps.length} steps • {route.durationMinutes} min •{' '}
            {formatDistance(route.totalDistanceMeters)}
          </Text>
        </View>
      </View>

      {/* Brief visual-guidance note */}
      <View
        style={[
          styles.noteBox,
          {
            backgroundColor: theme.colors.surfaceMuted,
            borderRadius: theme.radii.sm,
          },
        ]}
      >
        <Text
          style={{
            color: theme.colors.textPrimary,
            fontSize: theme.typography.caption,
            lineHeight: theme.typography.caption * 1.38,
          }}
        >
          {originLabel && destinationLabel
            ? `From ${originLabel} to ${destinationLabel}. `
            : ''}
          Follow each numbered instruction below.
          {vibrationEnabled
            ? ' Vibration alerts will also notify you at turns and stops.'
            : ' No audio is required to follow this plan.'}
        </Text>
      </View>

      {/* Numbered step-by-step timeline */}
      <View style={styles.stepsList}>
        {route.steps.map((step, index) => {
          const isLast = index === route.steps.length - 1;
          const isActive = activeStepIndex === index;
          const isCompleted = activeStepIndex != null && index < activeStepIndex;
          const mode = modeMeta(step.travelMode);

          return (
            <View key={step.id} style={styles.stepRow}>
              <View style={styles.timelineCol}>
                <View
                  style={[
                    styles.stepCircle,
                    {
                      backgroundColor: isActive
                        ? theme.colors.primary
                        : isCompleted
                          ? theme.colors.accentSurface
                          : theme.colors.surfaceMuted,
                      borderColor:
                        isActive || isCompleted
                          ? theme.colors.primary
                          : theme.colors.border,
                    },
                  ]}
                >
                  {isCompleted ? (
                    <Ionicons
                      name="checkmark"
                      size={15}
                      color={theme.colors.primary}
                    />
                  ) : (
                    <Text
                      style={{
                        color: isActive
                          ? theme.colors.primaryText
                          : theme.colors.textPrimary,
                        fontSize: 13,
                        fontWeight: '700',
                      }}
                    >
                      {index + 1}
                    </Text>
                  )}
                </View>
                {!isLast ? (
                  <View
                    style={[
                      styles.connector,
                      {
                        backgroundColor: isCompleted
                          ? theme.colors.primary
                          : theme.colors.border,
                      },
                    ]}
                  />
                ) : null}
              </View>

              <View
                style={[
                  styles.stepContent,
                  {
                    backgroundColor: isActive
                      ? theme.colors.accentSurface
                      : 'transparent',
                    borderColor: isActive ? theme.colors.primary : 'transparent',
                    borderWidth: isActive ? 1 : 0,
                    borderRadius: theme.radii.sm,
                    marginBottom: isLast ? 0 : 10,
                    padding: isActive ? 10 : 4,
                  },
                ]}
              >
                <View style={styles.stepMetaTop}>
                  <Ionicons
                    name={mode.icon}
                    size={14}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={{
                      color: theme.colors.primary,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    {mode.label}
                  </Text>
                  <Text
                    style={{
                      color: theme.colors.textSecondary,
                      fontSize: 12,
                    }}
                  >
                    • {formatDistance(step.distanceMeters)} •{' '}
                    {formatDuration(step.durationSeconds)}
                  </Text>
                </View>

                <Text
                  style={{
                    color: theme.colors.textPrimary,
                    fontSize: theme.typography.body,
                    fontWeight: isActive
                      ? theme.typography.weightBold
                      : theme.typography.weightMedium,
                    lineHeight: theme.typography.body * 1.4,
                    marginTop: 4,
                  }}
                >
                  {step.instruction}
                </Text>

                <View style={styles.badgeWrap}>
                  {step.stopName ? (
                    <View
                      style={[
                        styles.miniBadge,
                        { backgroundColor: theme.colors.surfaceMuted },
                      ]}
                    >
                      <Text
                        style={{
                          color: theme.colors.textPrimary,
                          fontSize: 11,
                          fontWeight: '600',
                        }}
                      >
                        Stop: {step.stopName}
                      </Text>
                    </View>
                  ) : null}

                  {step.hasStairs === true ? (
                    <View
                      style={[
                        styles.miniBadge,
                        { backgroundColor: theme.colors.dangerSurface },
                      ]}
                    >
                      <Text
                        style={{
                          color: theme.colors.danger,
                          fontSize: 11,
                          fontWeight: '700',
                        }}
                      >
                        Stairs ahead
                      </Text>
                    </View>
                  ) : step.hasStairs === false ? (
                    <View
                      style={[
                        styles.miniBadge,
                        { backgroundColor: theme.colors.accentSurface },
                      ]}
                    >
                      <Text
                        style={{
                          color: theme.colors.primary,
                          fontSize: 11,
                          fontWeight: '600',
                        }}
                      >
                        Step-free
                      </Text>
                    </View>
                  ) : null}

                  {step.hasSlope === true ? (
                    <View
                      style={[
                        styles.miniBadge,
                        { backgroundColor: theme.colors.surfaceMuted },
                      ]}
                    >
                      <Text
                        style={{
                          color: theme.colors.textSecondary,
                          fontSize: 11,
                          fontWeight: '600',
                        }}
                      >
                        Incline / slope
                      </Text>
                    </View>
                  ) : null}

                  {step.hasStairs === null && step.hasSlope === null ? (
                    <View
                      style={[
                        styles.miniBadge,
                        { backgroundColor: theme.colors.surfaceMuted },
                      ]}
                    >
                      <Text
                        style={{
                          color: theme.colors.textSecondary,
                          fontSize: 11,
                          fontWeight: '600',
                        }}
                      >
                        Access info unknown
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>
          );
        })}
      </View>

      {destinationLabel ? (
        <View
          style={[
            styles.finishRow,
            { borderTopColor: theme.colors.surfaceMuted },
          ]}
        >
          <Ionicons
            name="flag-outline"
            size={16}
            color={theme.colors.primary}
          />
          <Text
            style={{
              flex: 1,
              color: theme.colors.textPrimary,
              fontSize: theme.typography.caption,
              fontWeight: theme.typography.weightMedium,
            }}
          >
            Arrive at {destinationLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  headerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteBox: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
  },
  stepsList: {
    paddingTop: 2,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  timelineCol: {
    alignItems: 'center',
    width: 28,
  },
  stepCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connector: {
    width: 2,
    flex: 1,
    minHeight: 16,
    marginVertical: 3,
    borderRadius: 1,
  },
  stepContent: {
    flex: 1,
    paddingBottom: 6,
  },
  stepMetaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  badgeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  miniBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  finishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    marginTop: 10,
    paddingTop: 10,
  },
});
