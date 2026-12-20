import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleButton } from '../../components/AccessibleButton';
import { InfoCard } from '../../components/InfoCard';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { getTranslations } from '../../i18n';
import { triggerNavigationHaptic } from '../../services/navigation/haptics';
import {
  AwsConnectivityStatus,
  checkAwsConnectivity,
} from '../../services/aws/awsConnectivity';

export default function ProfileScreen() {
  const theme = useAppTheme();
  const { profile, signOut } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);
  const [awsStatus, setAwsStatus] = useState<AwsConnectivityStatus | null>(null);
  const [checkingAws, setCheckingAws] = useState(false);

  const primaryContact = profile.emergencyContacts.find((c) => c.isPrimary);

  const handleCheckAws = async () => {
    setCheckingAws(true);
    try {
      const result = await checkAwsConnectivity();
      setAwsStatus(result);
    } finally {
      setCheckingAws(false);
    }
  };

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

      {awsStatus ? (
        <View
          style={{
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            borderWidth: theme.highContrast ? 2 : 1,
            borderRadius: theme.radii.md,
            padding: theme.spacing.md,
            marginBottom: theme.spacing.md,
          }}
        >
          <StatusBadge
            label={`AWS Status: ${awsStatus.appsyncStatus}`}
            tone={
              awsStatus.appsyncStatus === 'CONNECTED'
                ? 'success'
                : awsStatus.appsyncStatus === 'ERROR'
                  ? 'danger'
                  : 'warning'
            }
          />
          <Text
            style={{
              color: theme.colors.textPrimary,
              fontSize: theme.typography.caption,
              marginTop: 8,
            }}
          >
            {awsStatus.message}
          </Text>
        </View>
      ) : null}

      <AccessibleButton
        label="Edit Profile & Preferences"
        onPress={() => router.push('/profile/edit')}
      />

      <View style={{ flexDirection: 'row', gap: 8, marginTop: theme.spacing.sm }}>
        <Pressable
          onPress={() => void handleCheckAws()}
          disabled={checkingAws}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 11,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
          }}
        >
          <Ionicons name="cloud-outline" size={16} color={theme.colors.primary} />
          <Text style={{ color: theme.colors.textPrimary, fontSize: 12.5, fontWeight: '600' }}>
            {checkingAws ? 'Checking...' : 'Test AWS'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() =>
            void triggerNavigationHaptic(
              'DESTINATION_REACHED',
              profile.interfacePrefs.vibrationEnabled
            )
          }
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 11,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface,
          }}
        >
          <Ionicons name="phone-portrait-outline" size={16} color={theme.colors.primary} />
          <Text style={{ color: theme.colors.textPrimary, fontSize: 12.5, fontWeight: '600' }}>
            Test Vibration
          </Text>
        </Pressable>
      </View>

      <View style={{ height: theme.spacing.sm }} />
      <AccessibleButton label={t.auth.logout} variant="danger" onPress={signOut} />
    </ScreenContainer>
  );
}
