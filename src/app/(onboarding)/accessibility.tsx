import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StepProgressHeader } from '../../components/StepProgressHeader';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { AccessibilityRequirementKey } from '../../types/domain';
import { getTranslations } from '../../i18n';

const ACCESSIBILITY_OPTIONS: {
  value: AccessibilityRequirementKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: 'VISUAL_IMPAIRMENT', label: 'Low vision', icon: 'eye-outline' },
  { value: 'HEARING_IMPAIRMENT', label: 'Hearing', icon: 'ear-outline' },
  { value: 'SPEECH_COMMUNICATION', label: 'Speech', icon: 'chatbubble-ellipses-outline' },
  { value: 'MOBILITY_LIMITATION', label: 'Mobility limit', icon: 'body-outline' },
  { value: 'WALKING_LONG_DISTANCES', label: 'Short walks', icon: 'walk-outline' },
  { value: 'ELDERLY_ASSISTANCE', label: 'Elderly care', icon: 'heart-outline' },
  { value: 'TEMPORARY_INJURY', label: 'Temp injury', icon: 'bandage-outline' },
  { value: 'NO_SPECIFIC', label: 'None', icon: 'checkmark-circle-outline' },
  { value: 'OTHER', label: 'Other', icon: 'ellipsis-horizontal-circle-outline' },
];

export default function AccessibilityScreen() {
  const theme = useAppTheme();
  const { profile, updatePersonalDraft } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);
  const selected = profile.personal.accessibilityRequirements;

  const toggleOption = (key: AccessibilityRequirementKey) => {
    if (key === 'NO_SPECIFIC') {
      updatePersonalDraft({ accessibilityRequirements: ['NO_SPECIFIC'] });
      return;
    }
    const withoutNone = selected.filter((item) => item !== 'NO_SPECIFIC');
    const next = withoutNone.includes(key)
      ? withoutNone.filter((item) => item !== key)
      : [...withoutNone, key];
    updatePersonalDraft({ accessibilityRequirements: next });
  };

  return (
    <ScreenContainer scroll={false}>
      <View style={styles.fillScreen}>
        <View>
          <StepProgressHeader
            step={2}
            totalSteps={6}
            title={t.onboarding.accessibilityTitle}
            subtitle={t.onboarding.accessibilityPrompt}
            onBack={() => router.back()}
            onSkip={() => router.push('/(onboarding)/emergency-contacts')}
            skipLabel={t.onboarding.skip}
          />

          <View style={styles.grid}>
            {ACCESSIBILITY_OPTIONS.map((opt) => {
              const active = selected.includes(opt.value);
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => toggleOption(opt.value)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: active }}
                  style={[
                    styles.tile,
                    {
                      backgroundColor: active
                        ? theme.colors.accentSurface
                        : theme.colors.surface,
                      borderColor: active
                        ? theme.colors.primary
                        : theme.colors.border,
                      borderWidth: active ? 2 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name={opt.icon}
                    size={18}
                    color={active ? theme.colors.primary : theme.colors.textSecondary}
                  />
                  <Text
                    numberOfLines={2}
                    style={{
                      flex: 1,
                      color: active ? theme.colors.primary : theme.colors.textPrimary,
                      fontSize: 13,
                      fontWeight: active ? '700' : '600',
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {selected.includes('OTHER') ? (
            <View style={{ marginTop: 10 }}>
              <AccessibleInput
                label="Optional note"
                value={profile.personal.accessibilityOtherNote ?? ''}
                onChangeText={(accessibilityOtherNote) =>
                  updatePersonalDraft({ accessibilityOtherNote })
                }
                placeholder="Describe any helpful preference"
              />
            </View>
          ) : null}
        </View>

        <AccessibleButton
          label={t.onboarding.next}
          onPress={() => router.push('/(onboarding)/emergency-contacts')}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  fillScreen: {
    flex: 1,
    justifyContent: 'space-between',
    paddingBottom: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 13,
    borderRadius: 14,
  },
});
