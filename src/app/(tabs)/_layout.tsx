import React from 'react';
import { Tabs } from 'expo-router';
import { useAppState } from '../../context/AppContext';
import { getTranslations } from '../../i18n';

export default function TabsLayout() {
  const { profile } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);

  return (
    <Tabs
      tabBar={() => null}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t.tabs.home }} />
      <Tabs.Screen name="assistant" options={{ title: t.tabs.assistant }} />
      <Tabs.Screen name="reports" options={{ title: t.tabs.reports }} />
      <Tabs.Screen name="sos" options={{ title: 'SOS' }} />
      <Tabs.Screen name="profile" options={{ title: t.tabs.profile }} />
    </Tabs>
  );
}
