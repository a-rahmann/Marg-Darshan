import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StepProgressHeader } from '../../components/StepProgressHeader';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { EmergencyContact } from '../../types/domain';
import { en } from '../../i18n/en';

export default function EmergencyContactsScreen() {
  const theme = useAppTheme();
  const { profile, updateEmergencyContactsDraft } = useAppState();
  const existingPrimary = profile.emergencyContacts.find((c) => c.isPrimary);
  const existingAlt = profile.emergencyContacts.find((c) => !c.isPrimary);

  const [name, setName] = useState(existingPrimary?.contactName ?? '');
  const [relationship, setRelationship] = useState(existingPrimary?.relationship ?? '');
  const [phone, setPhone] = useState(existingPrimary?.phoneNumber ?? '');

  const [altName, setAltName] = useState(existingAlt?.contactName ?? '');
  const [altRelationship, setAltRelationship] = useState(existingAlt?.relationship ?? '');
  const [altPhone, setAltPhone] = useState(existingAlt?.phoneNumber ?? '');
  const [error, setError] = useState('');

  const handleNext = () => {
    if (!name.trim() || !relationship.trim() || !phone.trim()) {
      setError('Please complete your primary contact name, relationship, and phone.');
      return;
    }
    setError('');
    const contacts: EmergencyContact[] = [
      {
        id: existingPrimary?.id ?? 'ec-primary',
        ownerId: profile.personal.id,
        contactName: name.trim(),
        relationship: relationship.trim(),
        phoneNumber: phone.trim(),
        isPrimary: true,
      },
    ];
    if (altName.trim() && altPhone.trim()) {
      contacts.push({
        id: existingAlt?.id ?? 'ec-alt',
        ownerId: profile.personal.id,
        contactName: altName.trim(),
        relationship: altRelationship.trim() || 'Family / Friend',
        phoneNumber: altPhone.trim(),
        isPrimary: false,
      });
    }
    updateEmergencyContactsDraft(contacts);
    router.push('/(onboarding)/mobility');
  };

  return (
    <ScreenContainer>
      <StepProgressHeader
        step={3}
        totalSteps={6}
        title={en.onboarding.emergencyTitle}
        subtitle="Save trusted contact details privately in your profile."
        onBack={() => router.back()}
        onSkip={() => router.push('/(onboarding)/mobility')}
        skipLabel={en.onboarding.skip}
      />

      <View style={{ marginBottom: theme.spacing.md }}>
        <StatusBadge label="Stored only • No automatic alerts sent" tone="neutral" />
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.caption,
            marginTop: 6,
          }}
        >
          {en.onboarding.emergencyDisclaimer}
        </Text>
      </View>

      <AccessibleInput
        label="Primary contact name"
        value={name}
        onChangeText={setName}
        placeholder="e.g., Ramesh Rao"
      />
      <AccessibleInput
        label="Relationship"
        value={relationship}
        onChangeText={setRelationship}
        placeholder="e.g., Spouse, Parent, Caregiver"
      />
      <AccessibleInput
        label="Mobile number"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="+91 98765 43210"
        error={error}
      />

      <Text
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.subheading,
          fontWeight: theme.typography.weightBold,
          marginTop: theme.spacing.sm,
          marginBottom: theme.spacing.sm,
        }}
      >
        Alternative contact (optional)
      </Text>
      <AccessibleInput
        label="Alternative contact name"
        value={altName}
        onChangeText={setAltName}
        placeholder="Optional"
      />
      <AccessibleInput
        label="Relationship"
        value={altRelationship}
        onChangeText={setAltRelationship}
        placeholder="Optional"
      />
      <AccessibleInput
        label="Mobile number"
        value={altPhone}
        onChangeText={setAltPhone}
        keyboardType="phone-pad"
        placeholder="Optional"
      />

      <AccessibleButton label={en.onboarding.next} onPress={handleNext} />
    </ScreenContainer>
  );
}
