import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';

export default function EditProfileScreen() {
  const theme = useAppTheme();
  const { syncStatus, syncNote, saveProfileChanges } = useAppState();
  const [saving, setSaving] = useState(false);

  const handleSaveAndReturn = async () => {
    setSaving(true);
    try {
      await saveProfileChanges();
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <Text
        accessibilityRole="header"
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.title,
          fontWeight: theme.typography.weightBold,
        }}
      >
        Edit Profile
      </Text>
      <Text
        style={{
          color: theme.colors.textSecondary,
          fontSize: theme.typography.body,
          marginTop: 6,
          marginBottom: theme.spacing.sm,
        }}
      >
        Update any section, then tap Save Changes to sync your profile.
      </Text>

      <View style={{ marginBottom: theme.spacing.md }}>
        <StatusBadge
          label={`Profile sync: ${syncStatus}${syncNote ? ` • ${syncNote}` : ''}`}
          tone={
            syncStatus === 'SYNCED'
              ? 'success'
              : syncStatus === 'SYNC_ERROR'
                ? 'danger'
                : 'info'
          }
        />
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <AccessibleButton
          label="Personal Information & Language"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/personal-info')}
        />
        <AccessibleButton
          label="Home Address"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/home-address?mode=edit')}
        />
        <AccessibleButton
          label="Accessibility Requirements"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/accessibility')}
        />
        <AccessibleButton
          label="Emergency Contacts"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/emergency-contacts')}
        />
        <AccessibleButton
          label="Mobility Assessment"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/mobility')}
        />
        <AccessibleButton
          label="Interface, Voice & Haptics"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/interface-prefs')}
        />
      </View>

      <View style={{ height: theme.spacing.lg }} />
      <AccessibleButton
        label="Save Changes & Done"
        loading={saving}
        onPress={() => void handleSaveAndReturn()}
      />
    </ScreenContainer>
  );
}
