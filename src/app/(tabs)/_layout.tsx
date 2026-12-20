import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { getTranslations } from '../../i18n';

export default function TabsLayout() {
  const theme = useAppTheme();
  const { profile } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
          borderTopWidth: theme.highContrast ? 2 : 1,
          minHeight: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t.tabs.home,
          tabBarAccessibilityLabel: 'Home Dashboard',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={typeof color === 'string' ? color : theme.colors.primary} />
          ),
        }}
      />
      <Tabs.Screen
        name="assistant"
        options={{
          title: t.tabs.assistant,
          tabBarAccessibilityLabel: 'Margdarshan Assistant',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="mic-outline" size={size} color={typeof color === 'string' ? color : theme.colors.primary} />
          ),
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: t.tabs.reports,
          tabBarAccessibilityLabel: 'Community Reports',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="alert-circle-outline" size={size} color={typeof color === 'string' ? color : theme.colors.primary} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          href: null,
          title: t.tabs.profile,
          tabBarAccessibilityLabel: 'Profile and Settings',
        }}
      />
    </Tabs>
  );
}
