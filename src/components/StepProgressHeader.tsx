import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../theme/ThemeContext';

interface StepProgressHeaderProps {
  step: number;
  totalSteps: number;
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onSkip?: () => void;
  skipLabel?: string;
}

export function StepProgressHeader({
  step,
  totalSteps,
  title,
  subtitle,
  onBack,
  onSkip,
  skipLabel = 'Skip',
}: StepProgressHeaderProps) {
  const theme = useAppTheme();
  const progressPct = Math.min(100, Math.max(0, (step / totalSteps) * 100));

  return (
    <View style={{ marginBottom: theme.spacing.lg }}>
      <View style={styles.topRow}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={styles.iconBtn}
          >
            <Ionicons name="arrow-back" size={24} color={theme.colors.textPrimary} />
          </Pressable>
        ) : (
          <View style={styles.iconBtn} />
        )}

        <Text
          accessibilityRole="text"
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.caption,
            fontWeight: theme.typography.weightMedium,
          }}
        >
          Step {step} of {totalSteps}
        </Text>

        {onSkip ? (
          <Pressable
            onPress={onSkip}
            accessibilityRole="button"
            accessibilityLabel={skipLabel}
            style={styles.skipBtn}
          >
            <Text
              style={{
                color: theme.colors.primary,
                fontSize: theme.typography.caption,
                fontWeight: theme.typography.weightBold,
              }}
            >
              {skipLabel}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.iconBtn} />
        )}
      </View>

      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: totalSteps, now: step }}
        style={[
          styles.track,
          {
            backgroundColor: theme.colors.surfaceMuted,
            borderRadius: 99,
            marginBottom: theme.spacing.md,
          },
        ]}
      >
        <View
          style={{
            width: `${progressPct}%`,
            height: 8,
            backgroundColor: theme.colors.primary,
            borderRadius: 99,
          }}
        />
      </View>

      <Text
        accessibilityRole="header"
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.title,
          fontWeight: theme.typography.weightBold,
        }}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.body,
            marginTop: 6,
            lineHeight: theme.typography.body * 1.4,
          }}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  iconBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  skipBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  track: {
    height: 8,
    overflow: 'hidden',
  },
});
