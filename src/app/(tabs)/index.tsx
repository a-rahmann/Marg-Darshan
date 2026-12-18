import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { en } from '../../i18n/en';
import { PlaceCandidate } from '../../types/domain';

function ActionCard({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      style={({ pressed }) => [
        styles.hubCard,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderWidth: theme.highContrast ? 2 : 1.5,
          borderRadius: theme.radii.md,
          padding: theme.spacing.md,
          minHeight: theme.buttonMinHeight + 24,
          opacity: pressed ? 0.88 : 1,
        },
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: theme.colors.accentSurface }]}>
        <Ionicons name={icon} size={24} color={theme.colors.primary} />
      </View>
      <View style={styles.hubText}>
        <Text
          style={{
            color: theme.colors.textPrimary,
            fontSize: theme.typography.subheading,
            fontWeight: theme.typography.weightBold,
          }}
        >
          {title}
        </Text>
        {!theme.simplifiedInterface ? (
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.caption,
              marginTop: 2,
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={22} color={theme.colors.textSecondary} />
    </Pressable>
  );
}

export default function HomeDashboardScreen() {
  const theme = useAppTheme();
  const { profile, recentDestinations, updateJourneyDraft } = useAppState();
  const [searchQuery, setSearchQuery] = useState('');

  const startJourneyWithQuery = (place?: PlaceCandidate) => {
    if (place) {
      updateJourneyDraft({
        destination: place,
        destinationQuery: place.label,
      });
    } else {
      updateJourneyDraft({
        destination: undefined,
        destinationQuery: searchQuery.trim(),
      });
    }
    router.push('/journey/planner');
  };

  return (
    <ScreenContainer showDevNotice>
      <Text
        accessibilityRole="header"
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.title,
          fontWeight: theme.typography.weightBold,
        }}
      >
        {profile.personal.fullName
          ? `Hello, ${profile.personal.fullName.split(' ')[0]}`
          : en.appName}
      </Text>
      <Text
        style={{
          color: theme.colors.textSecondary,
          fontSize: theme.typography.body,
          marginTop: 4,
          marginBottom: theme.spacing.md,
        }}
      >
        {en.home.greeting}
      </Text>

      <AccessibleInput
        label="Destination search"
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder={en.home.searchPlaceholder}
        returnKeyType="search"
        onSubmitEditing={() => startJourneyWithQuery()}
      />
      <AccessibleButton
        label="Plan route to destination"
        onPress={() => startJourneyWithQuery()}
      />

      {profile.personal.homeAddress ? (
        <View style={{ marginTop: theme.spacing.sm }}>
          <AccessibleButton
            label={`Go ${profile.personal.homeAddress.label}: ${profile.personal.homeAddress.fullAddress}`}
            variant="outline"
            accessibilityHint="Starts planning a journey back to your saved home address"
            onPress={() =>
              startJourneyWithQuery({
                id: 'saved-home-address',
                label: profile.personal.homeAddress?.label || 'Home',
                address: profile.personal.homeAddress?.fullAddress || '',
                latitude: profile.personal.homeAddress?.latitude ?? 17.4344,
                longitude: profile.personal.homeAddress?.longitude ?? 78.5013,
              })
            }
          />
        </View>
      ) : null}

      <View style={{ height: theme.spacing.lg }} />
      <View style={{ gap: theme.spacing.sm }}>
        <ActionCard
          icon="navigate-outline"
          title={en.home.planJourney}
          subtitle={en.home.planJourneySub}
          onPress={() => router.push('/journey/planner')}
        />
        <ActionCard
          icon="mic-outline"
          title={en.home.myAssistant}
          subtitle={en.home.myAssistantSub}
          onPress={() => router.push('/(tabs)/assistant')}
        />
        <ActionCard
          icon="person-outline"
          title={en.home.myProfile}
          subtitle={en.home.myProfileSub}
          onPress={() => router.push('/(tabs)/profile')}
        />
        <ActionCard
          icon="alert-circle-outline"
          title={en.home.myReports}
          subtitle={en.home.myReportsSub}
          onPress={() => router.push('/(tabs)/reports')}
        />
      </View>

      <Text
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.subheading,
          fontWeight: theme.typography.weightBold,
          marginTop: theme.spacing.lg,
          marginBottom: theme.spacing.sm,
        }}
      >
        {en.home.recentDestinations}
      </Text>

      {recentDestinations.length === 0 ? (
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.body,
          }}
        >
          {en.home.noRecent}
        </Text>
      ) : (
        <View style={{ gap: theme.spacing.sm }}>
          {recentDestinations.slice(0, 3).map((place) => (
            <Pressable
              key={place.id}
              onPress={() => startJourneyWithQuery(place)}
              accessibilityRole="button"
              accessibilityLabel={`Plan journey to ${place.label}`}
              style={{
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderWidth: theme.highContrast ? 2 : 1,
                borderRadius: theme.radii.md,
                padding: theme.spacing.md,
              }}
            >
              <Text
                style={{
                  color: theme.colors.textPrimary,
                  fontSize: theme.typography.body,
                  fontWeight: theme.typography.weightMedium,
                }}
              >
                {place.label}
              </Text>
              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: theme.typography.caption,
                  marginTop: 2,
                }}
              >
                {place.address}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  hubCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hubText: { flex: 1 },
});
