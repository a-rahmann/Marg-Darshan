import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StepProgressHeader } from '../../components/StepProgressHeader';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { GenderGuidePicker } from '../../components/GenderGuidePicker';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { LanguageCode } from '../../types/domain';
import { getTranslations } from '../../i18n';

const LANGUAGE_CHOICES: { value: LanguageCode; label: string; native: string }[] = [
  { value: 'EN', label: 'English', native: 'EN' },
  { value: 'HI', label: 'हिन्दी', native: 'Hindi' },
  { value: 'TE', label: 'తెలుగు', native: 'Telugu' },
];

export default function PersonalInfoScreen() {
  const theme = useAppTheme();
  const { profile, updatePersonalDraft, setPreferredLanguage } = useAppState();
  const p = profile.personal;
  const t = getTranslations(p.preferredLanguage);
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
        title={t.onboarding.personalTitle}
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
        {t.common.language}
      </Text>
      <View style={styles.langRow}>
        {LANGUAGE_CHOICES.map((opt) => {
          const active = p.preferredLanguage === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => void setPreferredLanguage(opt.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.langPill,
                {
                  backgroundColor: active
                    ? theme.colors.primary
                    : theme.colors.surface,
                  borderColor: active
                    ? theme.colors.primary
                    : theme.colors.border,
                },
              ]}
            >
              <Text
                style={{
                  color: active ? theme.colors.primaryText : theme.colors.textPrimary,
                  fontSize: 14,
                  fontWeight: '700',
                }}
              >
                {opt.label}
              </Text>
              <Text
                style={{
                  color: active ? theme.colors.primaryText : theme.colors.textSecondary,
                  fontSize: 11,
                  fontWeight: '600',
                  opacity: active ? 0.9 : 1,
                }}
              >
                {opt.native}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ height: theme.spacing.lg }} />
      <AccessibleButton label={t.onboarding.next} onPress={handleNext} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  langRow: {
    flexDirection: 'row',
    gap: 8,
  },
  langPill: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});
