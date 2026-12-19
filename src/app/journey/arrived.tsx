import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleButton } from '../../components/AccessibleButton';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';

export default function ArrivalConfirmationScreen() {
  const theme = useAppTheme();
  const { journeyDraft, clearNavigationState } = useAppState();
  const destinationLabel =
    journeyDraft.destination?.label ||
    journeyDraft.destinationQuery ||
    'Your destination';

  return (
    <ScreenContainer>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: theme.colors.successSurface,
          borderRadius: theme.radii.lg,
          padding: theme.spacing.xl,
          marginBottom: theme.spacing.lg,
        }}
      >
        <Ionicons name="checkmark-circle" size={64} color={theme.colors.success} />
        <Text
          accessibilityRole="header"
          style={{
            color: theme.colors.textPrimary,
            fontSize: theme.typography.title,
            fontWeight: theme.typography.weightBold,
            textAlign: 'center',
            marginTop: theme.spacing.md,
          }}
        >
          You have arrived
        </Text>
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.body,
            textAlign: 'center',
            marginTop: 6,
          }}
        >
          {destinationLabel}
        </Text>
      </View>

      <AccessibleButton
        label="Report an accessibility issue on this route"
        variant="outline"
        onPress={() => {
          clearNavigationState();
          router.replace('/reports/submit');
        }}
      />
      <View style={{ height: theme.spacing.sm }} />
      <AccessibleButton
        label="Back to Home Dashboard"
        onPress={() => {
          clearNavigationState();
          router.replace('/(tabs)');
        }}
      />
    </ScreenContainer>
  );
}
