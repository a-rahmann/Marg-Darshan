import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, router, useRootNavigationState, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, useAppState } from '../context/AppContext';
import { ThemeProvider, useAppTheme } from '../theme/ThemeContext';
import { configureAmplifyIfReady } from '../services/aws/amplifyConfig';
import { GlobalVoiceWakeAgent } from '../components/GlobalVoiceWakeAgent';
import { FloatingNavBar } from '../components/FloatingNavBar';

configureAmplifyIfReady();

function RootNavigator() {
  const { hydrated, session, profile } = useAppState();
  const theme = useAppTheme();
  const segments = useSegments();
  const rootNavigationState = useRootNavigationState();

  useEffect(() => {
    if (!hydrated || !rootNavigationState?.key) return;

    const segmentList = segments as string[];
    const topGroup = segmentList[0];
    const currentScreen = segmentList[1];
    if (!session) {
      if (topGroup !== '(auth)') {
        router.replace('/(auth)/login');
      }
      return;
    }

    if (!profile.personal.onboardingCompleted) {
      if (topGroup !== '(onboarding)') {
        router.replace('/(onboarding)/personal-info');
      }
      return;
    }

    if (!profile.personal.homeAddressCompleted) {
      if (topGroup !== '(onboarding)' || currentScreen !== 'home-address') {
        router.replace('/(onboarding)/home-address');
      }
      return;
    }

    if (topGroup === '(auth)' || !topGroup) {
      router.replace('/(tabs)');
    }
  }, [
    hydrated,
    rootNavigationState?.key,
    session,
    profile.personal.onboardingCompleted,
    profile.personal.homeAddressCompleted,
    segments,
  ]);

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

  return (
    <>
      <StatusBar style={theme.highContrast ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="journey/planner" />
        <Stack.Screen name="journey/routes" />
        <Stack.Screen name="journey/navigate" />
        <Stack.Screen name="journey/arrived" />
        <Stack.Screen name="reports/submit" />
        <Stack.Screen name="profile/edit" />
      </Stack>
    </>
  );
}

function ThemedRoot() {
  const { profile } = useAppState();
  return (
    <ThemeProvider interfacePrefs={profile.interfacePrefs}>
      <RootNavigator />
      <FloatingNavBar />
      <GlobalVoiceWakeAgent />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppProvider>
      <ThemedRoot />
    </AppProvider>
  );
}
