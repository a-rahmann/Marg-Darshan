import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../theme/ThemeContext';
import { useAppState } from '../context/AppContext';
import { triggerNavigationHaptic } from '../services/navigation/haptics';

export interface ChoiceItem<T extends string | number> {
  value: T;
  label: string;
  description?: string;
}

interface ChoiceGroupProps<T extends string | number> {
  items: ChoiceItem<T>[];
  selectedValues: T[];
  multiSelect?: boolean;
  onToggle: (value: T) => void;
}

export function ChoiceGroup<T extends string | number>({
  items,
  selectedValues,
  multiSelect = false,
  onToggle,
}: ChoiceGroupProps<T>) {
  const theme = useAppTheme();
  const { profile } = useAppState();

  return (
    <View style={{ gap: theme.spacing.sm }}>
      {items.map((item) => {
        const selected = selectedValues.includes(item.value);
        return (
          <Pressable
            key={String(item.value)}
            onPress={() => {
              void triggerNavigationHaptic(
                'SELECTION',
                profile.interfacePrefs.vibrationEnabled
              );
              onToggle(item.value);
            }}
            accessibilityRole={multiSelect ? 'checkbox' : 'radio'}
            accessibilityState={{ checked: selected, selected }}
            accessibilityLabel={item.label}
            accessibilityHint={item.description}
            style={({ pressed }) => [
              styles.card,
              {
                minHeight: theme.buttonMinHeight,
                backgroundColor: selected
                  ? theme.colors.accentSurface
                  : theme.colors.surface,
                borderColor: selected ? theme.colors.primary : theme.colors.border,
                borderWidth: selected || theme.highContrast ? 2 : 1.5,
                borderRadius: theme.radii.md,
                padding: theme.spacing.md,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <View style={styles.textWrap}>
              <Text
                style={{
                  color: theme.colors.textPrimary,
                  fontSize: theme.typography.body,
                  fontWeight: selected
                    ? theme.typography.weightBold
                    : theme.typography.weightMedium,
                }}
              >
                {item.label}
              </Text>
              {item.description ? (
                <Text
                  style={{
                    color: theme.colors.textSecondary,
                    fontSize: theme.typography.caption,
                    marginTop: 4,
                  }}
                >
                  {item.description}
                </Text>
              ) : null}
            </View>
            <Ionicons
              name={
                multiSelect
                  ? selected
                    ? 'checkbox'
                    : 'square-outline'
                  : selected
                    ? 'radio-button-on'
                    : 'radio-button-off'
              }
              size={24}
              color={selected ? theme.colors.primary : theme.colors.textSecondary}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  textWrap: {
    flex: 1,
  },
});
