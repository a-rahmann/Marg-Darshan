import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';

interface AccessibleInputProps extends TextInputProps {
  label: string;
  error?: string;
  helperText?: string;
}

export function AccessibleInput({
  label,
  error,
  helperText,
  style,
  ...rest
}: AccessibleInputProps) {
  const theme = useAppTheme();

  return (
    <View style={{ marginBottom: theme.spacing.md }}>
      <Text
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.body,
          fontWeight: theme.typography.weightMedium,
          marginBottom: 6,
        }}
      >
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.colors.textSecondary}
        style={[
          styles.input,
          {
            backgroundColor: theme.colors.surface,
            color: theme.colors.textPrimary,
            borderColor: error ? theme.colors.danger : theme.colors.border,
            borderWidth: theme.highContrast ? 2 : 1.5,
            borderRadius: theme.radii.md,
            fontSize: theme.typography.body,
            fontWeight: theme.typography.weightRegular,
            minHeight: theme.buttonMinHeight,
            paddingHorizontal: theme.spacing.md,
          },
          style,
        ]}
        {...rest}
      />
      {helperText ? (
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.caption,
            marginTop: 4,
          }}
        >
          {helperText}
        </Text>
      ) : null}
      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{
            color: theme.colors.danger,
            fontSize: theme.typography.caption,
            fontWeight: theme.typography.weightMedium,
            marginTop: 4,
          }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    paddingVertical: 12,
  },
});
