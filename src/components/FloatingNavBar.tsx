import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../theme/ThemeContext';
import { useAppState } from '../context/AppContext';
import { getTranslations } from '../i18n';

export function FloatingNavBar() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const { hydrated, session, profile } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);

  const segs = segments as string[];
  const topGroup = segs[0];
  const subRoute = segs[1];

  // Show on all main pages once authenticated & onboarded,
  // hiding only on auth, onboarding, live turn-by-turn navigation, and arrived screen.
  if (
    !hydrated ||
    !session ||
    !profile.personal.onboardingCompleted ||
    !topGroup ||
    topGroup === '(auth)' ||
    topGroup === '(onboarding)' ||
    (topGroup === 'journey' && (subRoute === 'navigate' || subRoute === 'arrived'))
  ) {
    return null;
  }

  const isHome = topGroup === '(tabs)' && (!subRoute || subRoute === 'index');
  const isPlanner = topGroup === 'journey';
  const isAssistant = topGroup === '(tabs)' && subRoute === 'assistant';
  const isSos = topGroup === '(tabs)' && subRoute === 'sos';
  const isProfile =
    (topGroup === '(tabs)' && subRoute === 'profile') || topGroup === 'profile';

  const items: {
    key: string;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
    isCenter?: boolean;
    active: boolean;
    onPress: () => void;
  }[] = [
    {
      key: 'home',
      label: t.tabs.home,
      icon: 'home-outline',
      activeIcon: 'home',
      active: isHome,
      onPress: () => router.navigate('/(tabs)'),
    },
    {
      key: 'planner',
      label: t.tabs.planner,
      icon: 'map-outline',
      activeIcon: 'map',
      active: isPlanner,
      onPress: () => router.navigate('/journey/planner'),
    },
    {
      key: 'assistant',
      label: t.tabs.assistant,
      icon: 'mic-outline',
      activeIcon: 'mic',
      isCenter: true,
      active: isAssistant,
      onPress: () => router.navigate('/(tabs)/assistant'),
    },
    {
      key: 'sos',
      label: 'SOS',
      icon: 'warning-outline',
      activeIcon: 'warning',
      active: isSos,
      onPress: () => router.navigate('/(tabs)/sos'),
    },
    {
      key: 'profile',
      label: t.tabs.profile,
      icon: 'person-outline',
      activeIcon: 'person',
      active: isProfile,
      onPress: () => router.navigate('/(tabs)/profile'),
    },
  ];

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { bottom: Math.max(insets.bottom, 10) + 6 },
      ]}
    >
      <View
        style={[
          styles.floatingBar,
          {
            backgroundColor: theme.highContrast
              ? theme.colors.surface
              : 'rgba(255, 255, 255, 0.96)',
            borderColor: theme.colors.border,
            borderWidth: theme.highContrast ? 2 : 1,
          },
        ]}
      >
        {items.map((item) => {
          if (item.isCenter) {
            return (
              <Pressable
                key={item.key}
                onPress={item.onPress}
                accessibilityRole="tab"
                accessibilityState={{ selected: item.active }}
                accessibilityLabel={item.label}
                style={({ pressed }) => [
                  styles.centerBtn,
                  {
                    backgroundColor: item.active
                      ? theme.colors.primary
                      : theme.colors.accentSurface,
                    borderColor: theme.colors.primary,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={item.active ? item.activeIcon : item.icon}
                  size={22}
                  color={item.active ? theme.colors.primaryText : theme.colors.primary}
                />
              </Pressable>
            );
          }

          const activeColor =
            item.key === 'sos' ? '#DC2626' : theme.colors.primary;
          return (
            <Pressable
              key={item.key}
              onPress={item.onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: item.active }}
              accessibilityLabel={item.label}
              style={styles.tabItem}
            >
              <Ionicons
                name={item.active ? item.activeIcon : item.icon}
                size={20}
                color={item.active ? activeColor : theme.colors.textSecondary}
              />
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 10.5,
                  fontWeight: item.active ? '700' : '600',
                  color: item.active ? activeColor : theme.colors.textSecondary,
                  marginTop: 2,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
    zIndex: 500,
  },
  floatingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    height: 62,
    borderRadius: 31,
    paddingHorizontal: 8,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.16,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
      },
      android: {
        elevation: 12,
      },
      default: {},
    }),
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  centerBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
    elevation: 4,
  },
});
