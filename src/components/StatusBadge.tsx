import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';

type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
}

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const theme = useAppTheme();

  const palette = {
    success: { bg: theme.colors.successSurface, fg: theme.colors.success },
    warning: { bg: theme.colors.warningSurface, fg: theme.colors.warning },
    danger: { bg: theme.colors.dangerSurface, fg: theme.colors.danger },
    info: { bg: theme.colors.accentSurface, fg: theme.colors.primary },
    neutral: { bg: theme.colors.surfaceMuted, fg: theme.colors.textSecondary },
  }[tone];

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: palette.bg,
          borderColor: theme.highContrast ? palette.fg : 'transparent',
          borderWidth: theme.highContrast ? 1 : 0,
          borderRadius: 99,
        },
      ]}
    >
      <Text
        style={{
          color: palette.fg,
          fontSize: theme.typography.caption - 1,
          fontWeight: theme.typography.weightBold,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
});
