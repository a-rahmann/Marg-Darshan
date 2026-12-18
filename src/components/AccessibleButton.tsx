import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';
import { useAppState } from '../context/AppContext';
import { triggerNavigationHaptic } from '../services/navigation/haptics';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger';

interface AccessibleButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  style?: ViewStyle;
}

export function AccessibleButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  accessibilityHint,
  style,
}: AccessibleButtonProps) {
  const theme = useAppTheme();
  const { profile } = useAppState();

  const bg =
    variant === 'primary'
      ? theme.colors.primary
      : variant === 'secondary'
        ? theme.colors.surfaceMuted
        : variant === 'danger'
          ? theme.colors.danger
          : 'transparent';

  const fg =
    variant === 'primary'
      ? theme.colors.primaryText
      : variant === 'danger'
        ? '#FFFFFF'
        : theme.colors.textPrimary;

  const borderColor =
    variant === 'outline' || theme.highContrast
      ? theme.colors.border
      : 'transparent';

  const handlePress = () => {
    if (disabled || loading) return;
    void triggerNavigationHaptic(
      'SELECTION',
      profile.interfacePrefs.vibrationEnabled
    );
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: theme.buttonMinHeight,
          backgroundColor: bg,
          borderColor,
          borderWidth: variant === 'outline' || theme.highContrast ? 2 : 0,
          borderRadius: theme.radii.md,
          paddingHorizontal: theme.spacing.lg,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text
          style={{
            color: fg,
            fontSize: theme.typography.body,
            fontWeight: theme.typography.weightBold,
            textAlign: 'center',
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
  },
});
