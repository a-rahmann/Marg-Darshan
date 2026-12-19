import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StepProgressHeader } from '../../components/StepProgressHeader';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { ChoiceGroup } from '../../components/ChoiceGroup';
import { GenderGuidePicker } from '../../components/GenderGuidePicker';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { LanguageCode } from '../../types/domain';
import { en } from '../../i18n/en';

const LANGUAGE_CHOICES: { value: LanguageCode; label: string; description: string }[] = [
  { value: 'EN', label: 'English', description: 'Primary voice & text guidance' },
  { value: 'HI', label: 'Hindi (coming soon)', description: 'Localized strings planned in Phase 5+' },
  { value: 'TE', label: 'Telugu (coming soon)', description: 'Localized strings planned in Phase 5+' },
];

export default function PersonalInfoScreen() {
  const theme = useAppTheme();
  const { profile, updatePersonalDraft } = useAppState();
  const p = profile.personal;
  const [error, setError] = useState('');

  const handleNext = () => {
    if (!p.fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!p.phone.trim()) {
      setError('Please enter a mobile phone number.');
      return;
    }
    setError('');
    router.push('/(onboarding)/accessibility');
  };

  return (
    <ScreenContainer>
      <StepProgressHeader
        step={1}
        totalSteps={6}
        title={en.onboarding.personalTitle}
        subtitle="We save these details once so you never have to re-enter them for every trip."
      />

      <AccessibleInput
        label="Full name"
        value={p.fullName}
        onChangeText={(fullName) => updatePersonalDraft({ fullName })}
        placeholder="Your full name"
      />
      <AccessibleInput
        label="Email address"
        value={p.email}
        onChangeText={(email) => updatePersonalDraft({ email })}
        keyboardType="email-address"
        autoCapitalize="none"
        placeholder="name@example.com"
      />
      <AccessibleInput
        label="Phone number"
        value={p.phone}
        onChangeText={(phone) => updatePersonalDraft({ phone })}
        keyboardType="phone-pad"
        placeholder="+91 98765 43210"
      />
      <AccessibleInput
        label="Age or age range (optional)"
        value={p.ageRange ?? ''}
        onChangeText={(ageRange) => updatePersonalDraft({ ageRange })}
        placeholder="e.g., 25–34 or 65+"
        error={error}
      />

      <GenderGuidePicker
        value={p.gender ?? 'MALE'}
        onChange={(gender) => updatePersonalDraft({ gender })}
        title="Gender (selects your 3D guide character)"
      />

      <Text
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.subheading,
          fontWeight: theme.typography.weightBold,
          marginBottom: theme.spacing.sm,
        }}
      >
        Preferred language
      </Text>
      <ChoiceGroup
        items={LANGUAGE_CHOICES}
        selectedValues={[p.preferredLanguage]}
        onToggle={(lang) => updatePersonalDraft({ preferredLanguage: lang })}
      />

      <View style={{ height: theme.spacing.lg }} />
      <AccessibleButton label={en.onboarding.next} onPress={handleNext} />
    </ScreenContainer>
  );
}
