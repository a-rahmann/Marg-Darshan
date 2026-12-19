import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GenderOption } from '../types/domain';
import { useAppTheme } from '../theme/ThemeContext';
import { GUIDE_ASSETS } from './GuideAvatar';

interface GenderGuidePickerProps {
  value?: GenderOption;
  onChange: (gender: GenderOption) => void;
  title?: string;
}

const OPTIONS: { value: GenderOption; label: string }[] = [
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
];

export function GenderGuidePicker({
  value = 'MALE',
  onChange,
  title = 'Choose your 3D guide character',
}: GenderGuidePickerProps) {
  const theme = useAppTheme();

  return (
    <View style={styles.container}>
      <Text
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.subheading,
          fontWeight: theme.typography.weightBold,
          marginBottom: 8,
        }}
      >
        {title}
      </Text>
      <View style={styles.row}>
        {OPTIONS.map((opt) => {
          const selected = value === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => onChange(opt.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, selected }}
              accessibilityLabel={`${opt.label} 3D guide character`}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: selected
                    ? theme.colors.accentSurface
                    : theme.colors.surface,
                  borderColor: selected
                    ? theme.colors.primary
                    : theme.colors.border,
                  borderWidth: selected ? 2 : 1,
                  borderRadius: theme.radii.md,
                  opacity: pressed ? 0.88 : 1,
                },
              ]}
            >
              <Image
                source={GUIDE_ASSETS[opt.value].STOP}
                resizeMode="contain"
                style={styles.previewImg}
              />
              <View style={styles.labelRow}>
                <Text
                  style={{
                    color: theme.colors.textPrimary,
                    fontSize: theme.typography.body,
                    fontWeight: selected
                      ? theme.typography.weightBold
                      : theme.typography.weightMedium,
                  }}
                >
                  {opt.label}
                </Text>
                <Ionicons
                  name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={selected ? theme.colors.primary : theme.colors.textSecondary}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  card: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  previewImg: {
    width: 84,
    height: 94,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
  },
});
