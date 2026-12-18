import React from 'react';
import { Text, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';

interface InfoCardProps {
  title: string;
  lines: string[];
}

export function InfoCard({ title, lines }: InfoCardProps) {
  const theme = useAppTheme();
  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.border,
        borderWidth: theme.highContrast ? 2 : 1,
        borderRadius: theme.radii.md,
        padding: theme.spacing.md,
        marginBottom: theme.spacing.md,
      }}
    >
      <Text
        style={{
          color: theme.colors.primary,
          fontSize: theme.typography.subheading,
          fontWeight: theme.typography.weightBold,
          marginBottom: 6,
        }}
      >
        {title}
      </Text>
      {lines.map((line, i) => (
        <Text
          key={i}
          style={{
            color: theme.colors.textPrimary,
            fontSize: theme.typography.body,
            marginBottom: 3,
          }}
        >
          {line}
        </Text>
      ))}
    </View>
  );
}
