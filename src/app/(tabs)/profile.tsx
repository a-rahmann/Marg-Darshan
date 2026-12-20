import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleButton } from '../../components/AccessibleButton';
import { InfoCard } from '../../components/InfoCard';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { getTranslations } from '../../i18n';

export default function ProfileScreen() {
  const theme = useAppTheme();
  const { profile, signOut } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);

  const primaryContact = profile.emergencyContacts.find((c) => c.isPrimary);

  return (
    <ScreenContainer>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          marginBottom: 8,
        }}
      >
        <Pressable
          onPress={() => router.replace('/(tabs)')}
          accessibilityRole="button"
          accessibilityLabel="Back to home map"
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: theme.colors.surfaceMuted,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="arrow-back" size={20} color={theme.colors.textPrimary} />
        </Pressable>
        <Text
          accessibilityRole="header"
          style={{
            color: theme.colors.textPrimary,
            fontSize: theme.typography.title,
            fontWeight: theme.typography.weightBold,
          }}
        >
          Profile &amp; Settings
        </Text>
      </View>

      <InfoCard
        title="Personal & Language"
        lines={[
          `Name: ${profile.personal.fullName || 'Not set'}`,
          `Email: ${profile.personal.email}`,
          `Phone: ${profile.personal.phone || 'Not set'}`,
          `Language: ${profile.personal.preferredLanguage}`,
          `Home: ${
            profile.personal.homeAddress
              ? `${profile.personal.homeAddress.label} — ${profile.personal.homeAddress.fullAddress}`
              : 'Not set'
          }`,
        ]}
      />

      <InfoCard
        title="Mobility Defaults"
        lines={[
          `Max comfortable walk: ${profile.mobility.walkingDistanceLimitMeters}m`,
          `Stairs: ${profile.mobility.stairPreference} • Slopes: ${profile.mobility.slopePreference}`,
          `Mobility aid: ${profile.mobility.mobilityAid}`,
          `Prefer less walking: ${profile.mobility.preferLessWalking ? 'Yes' : 'No'}`,
        ]}
      />

      <InfoCard
        title="Emergency Contact (Stored Only)"
        lines={[
          primaryContact
            ? `${primaryContact.contactName} (${primaryContact.relationship}) • ${primaryContact.phoneNumber}`
            : 'None saved',
        ]}
      />

      <AccessibleButton
        label="Edit Profile & Preferences"
        onPress={() => router.push('/profile/edit')}
      />

      <View style={{ height: theme.spacing.sm }} />
      <AccessibleButton label={t.auth.logout} variant="danger" onPress={signOut} />
    </ScreenContainer>
  );
}
