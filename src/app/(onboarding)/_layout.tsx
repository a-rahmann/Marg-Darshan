import React from 'react';
import { Stack } from 'expo-router';

export default function OnboardingLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="personal-info" />
      <Stack.Screen name="accessibility" />
      <Stack.Screen name="emergency-contacts" />
      <Stack.Screen name="mobility" />
      <Stack.Screen name="interface-prefs" />
      <Stack.Screen name="review" />
      <Stack.Screen name="home-address" />
    </Stack>
  );
}
