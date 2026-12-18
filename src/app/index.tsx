import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAppTheme } from '../theme/ThemeContext';
import { useAppState } from '../context/AppContext';

export default function EntryIndex() {
  const theme = useAppTheme();
  const { hydrated, session, profile } = useAppState();

  if (!hydrated) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: theme.colors.background,
        }}
      >
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  if (!profile.personal.onboardingCompleted) {
    return <Redirect href="/(onboarding)/personal-info" />;
  }

  if (!profile.personal.homeAddressCompleted) {
    return <Redirect href="/(onboarding)/home-address" />;
  }

  return <Redirect href="/(tabs)" />;
}
