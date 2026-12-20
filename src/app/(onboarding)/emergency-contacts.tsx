import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StepProgressHeader } from '../../components/StepProgressHeader';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { EmergencyContact } from '../../types/domain';
import { getTranslations } from '../../i18n';

export default function EmergencyContactsScreen() {
  const theme = useAppTheme();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isEditMode = mode === 'edit';
  const { profile, updateEmergencyContactsDraft, saveProfileChanges } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);
  const existingPrimary = profile.emergencyContacts.find((c) => c.isPrimary);
  const existingAlt = profile.emergencyContacts.find((c) => !c.isPrimary);

  const [name, setName] = useState(existingPrimary?.contactName ?? '');
  const [relationship, setRelationship] = useState(existingPrimary?.relationship ?? '');
  const [phone, setPhone] = useState(existingPrimary?.phoneNumber ?? '');

  const [showAlt, setShowAlt] = useState(Boolean(existingAlt));
  const [altName, setAltName] = useState(existingAlt?.contactName ?? '');
  const [altRelationship, setAltRelationship] = useState(existingAlt?.relationship ?? '');
  const [altPhone, setAltPhone] = useState(existingAlt?.phoneNumber ?? '');
  const [error, setError] = useState('');

  const handleSave = async () => {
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
    if (isEditMode) {
      await saveProfileChanges();
      router.back();
      return;
    }
    router.push('/(onboarding)/mobility');
  };

  return (
    <ScreenContainer scroll={showAlt}>
      <View style={styles.fillScreen}>
        <View>
          <StepProgressHeader
            step={3}
            totalSteps={6}
            title={t.onboarding.emergencyTitle}
            subtitle="Used only when you trigger Emergency SOS."
            onBack={() => router.back()}
            onSkip={
              isEditMode ? undefined : () => router.push('/(onboarding)/mobility')
            }
            skipLabel={isEditMode ? undefined : t.onboarding.skip}
          />

          <View style={{ marginBottom: 10 }}>
            <StatusBadge
              label="Private • Notified only when you send SOS"
              tone="neutral"
            />
          </View>

          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <AccessibleInput
              label="Primary contact name"
              value={name}
              onChangeText={setName}
              placeholder="e.g., Ramesh Rao"
            />
            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <AccessibleInput
                  label="Relationship"
                  value={relationship}
                  onChangeText={setRelationship}
                  placeholder="Spouse / Parent"
                />
              </View>
              <View style={{ flex: 1.2 }}>
                <AccessibleInput
                  label="Mobile number"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  placeholder="+91 98765 43210"
                />
              </View>
            </View>
            {error ? (
              <Text style={{ color: theme.colors.danger, fontSize: 12.5, fontWeight: '600' }}>
                {error}
              </Text>
            ) : null}
          </View>

          <Pressable
            onPress={() => setShowAlt((v) => !v)}
            style={[
              styles.altToggle,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Ionicons
              name={showAlt ? 'chevron-up' : 'add-circle-outline'}
              size={18}
              color={theme.colors.primary}
            />
            <Text style={{ color: theme.colors.primary, fontSize: 13.5, fontWeight: '700' }}>
              {showAlt ? 'Hide alternative contact' : 'Add alternative contact (optional)'}
            </Text>
          </Pressable>

          {showAlt ? (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  marginTop: 8,
                },
              ]}
            >
              <AccessibleInput
                label="Alternative contact name"
                value={altName}
                onChangeText={setAltName}
                placeholder="Optional"
              />
              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <AccessibleInput
                    label="Relationship"
                    value={altRelationship}
                    onChangeText={setAltRelationship}
                    placeholder="Optional"
                  />
                </View>
                <View style={{ flex: 1.2 }}>
                  <AccessibleInput
                    label="Mobile number"
                    value={altPhone}
                    onChangeText={setAltPhone}
                    keyboardType="phone-pad"
                    placeholder="Optional"
                  />
                </View>
              </View>
            </View>
          ) : null}
        </View>

        <View style={{ marginTop: 12 }}>
          <AccessibleButton
            label={isEditMode ? 'Save Contact' : t.onboarding.next}
            onPress={() => void handleSave()}
          />
        </View>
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
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 8,
  },
  altToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 10,
  },
});
