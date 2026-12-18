import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StepProgressHeader } from '../../components/StepProgressHeader';
import { ChoiceGroup, ChoiceItem } from '../../components/ChoiceGroup';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { useAppState } from '../../context/AppContext';
import { AccessibilityRequirementKey } from '../../types/domain';
import { en } from '../../i18n/en';

const ACCESSIBILITY_OPTIONS: ChoiceItem<AccessibilityRequirementKey>[] = [
  { value: 'VISUAL_IMPAIRMENT', label: 'Visual impairment / low vision' },
  { value: 'HEARING_IMPAIRMENT', label: 'Hearing impairment / deafness' },
  { value: 'SPEECH_COMMUNICATION', label: 'Speech or communication difficulties' },
  { value: 'MOBILITY_LIMITATION', label: 'Mobility limitations' },
  { value: 'WALKING_LONG_DISTANCES', label: 'Difficulty walking long distances' },
  { value: 'ELDERLY_ASSISTANCE', label: 'Elderly / requires additional assistance' },
  { value: 'TEMPORARY_INJURY', label: 'Temporary injury' },
  { value: 'NO_SPECIFIC', label: 'No specific requirements' },
  { value: 'OTHER', label: 'Other' },
];

export default function AccessibilityScreen() {
  const { profile, updatePersonalDraft } = useAppState();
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
    <ScreenContainer>
      <StepProgressHeader
        step={2}
        totalSteps={6}
        title={en.onboarding.accessibilityTitle}
        subtitle={en.onboarding.accessibilityPrompt}
        onBack={() => router.back()}
        onSkip={() => router.push('/(onboarding)/emergency-contacts')}
        skipLabel={en.onboarding.skip}
      />

      <ChoiceGroup
        items={ACCESSIBILITY_OPTIONS}
        selectedValues={selected}
        multiSelect
        onToggle={toggleOption}
      />

      {selected.includes('OTHER') ? (
        <View style={{ marginTop: 16 }}>
          <AccessibleInput
            label="Optional note (no medical diagnosis needed)"
            value={profile.personal.accessibilityOtherNote ?? ''}
            onChangeText={(accessibilityOtherNote) =>
              updatePersonalDraft({ accessibilityOtherNote })
            }
            placeholder="Describe any helpful preference"
          />
        </View>
      ) : null}

      <View style={{ height: 22 }} />
      <AccessibleButton
        label={en.onboarding.next}
        onPress={() => router.push('/(onboarding)/emergency-contacts')}
      />
    </ScreenContainer>
  );
}
