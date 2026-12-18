import React, { useState } from 'react';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StepProgressHeader } from '../../components/StepProgressHeader';
import { AccessibleButton } from '../../components/AccessibleButton';
import { InfoCard } from '../../components/InfoCard';
import { useAppState } from '../../context/AppContext';
import { en } from '../../i18n/en';

export default function ProfileReviewScreen() {
  const { profile, saveCompleteProfile } = useAppState();
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveCompleteProfile();
      router.replace('/(onboarding)/home-address');
    } finally {
      setSaving(false);
    }
  };

  const primaryContact = profile.emergencyContacts.find((c) => c.isPrimary);

  return (
    <ScreenContainer>
      <StepProgressHeader
        step={6}
        totalSteps={6}
        title={en.onboarding.reviewTitle}
        subtitle="Your default profile will guide every journey automatically."
        onBack={() => router.back()}
      />

      <InfoCard
        title="Personal Details"
        lines={[
          `Name: ${profile.personal.fullName || 'Not set'}`,
          `Phone: ${profile.personal.phone || 'Not set'}`,
          `Language: ${profile.personal.preferredLanguage}`,
          `Requirements: ${
            profile.personal.accessibilityRequirements.length > 0
              ? profile.personal.accessibilityRequirements.join(', ')
              : 'Skipped / None selected'
          }`,
        ]}
      />

      <InfoCard
        title="Emergency Contact (Stored Only)"
        lines={[
          primaryContact
            ? `${primaryContact.contactName} (${primaryContact.relationship}) • ${primaryContact.phoneNumber}`
            : 'No contact added yet',
        ]}
      />

      <InfoCard
        title="Mobility Preferences"
        lines={[
          `Walk limit: ${profile.mobility.walkingDistanceLimitMeters}m`,
          `Stairs: ${profile.mobility.stairPreference} • Slopes: ${profile.mobility.slopePreference}`,
          `Aid: ${profile.mobility.mobilityAid}`,
          `Less walking: ${profile.mobility.preferLessWalking ? 'Yes' : 'No'} • Frequent rests: ${profile.mobility.requiresFrequentRestBreaks ? 'Yes' : 'No'}`,
        ]}
      />

      <InfoCard
        title="Interface & Alerts"
        lines={[
          `Text: ${profile.interfacePrefs.fontSizeScale} • High contrast: ${profile.interfacePrefs.highContrast ? 'On' : 'Off'}`,
          `Guidance: ${[
            profile.interfacePrefs.voiceGuidance && 'Voice',
            profile.interfacePrefs.textGuidance && 'Text',
            profile.interfacePrefs.visualGuidance && 'Visual',
          ]
            .filter(Boolean)
            .join(', ')}`,
          `Vibration: ${profile.interfacePrefs.vibrationEnabled ? 'On' : 'Off'}`,
        ]}
      />

      <AccessibleButton
        label={en.onboarding.saveProfile}
        onPress={handleSave}
        loading={saving}
      />
    </ScreenContainer>
  );
}
