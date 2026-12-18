import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTheme } from '../theme/ThemeContext';
import { en } from '../i18n/en';

interface ScreenContainerProps {
  children: React.ReactNode;
  scroll?: boolean;
  showDevNotice?: boolean;
  contentStyle?: ViewStyle;
}

export function ScreenContainer({
  children,
  scroll = true,
  showDevNotice = false,
  contentStyle,
}: ScreenContainerProps) {
  const theme = useAppTheme();

  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[
        styles.scrollContent,
        { padding: theme.spacing.md },
        contentStyle,
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {showDevNotice && (
        <View
          accessibilityRole="text"
          style={[
            styles.devBanner,
            {
              backgroundColor: theme.colors.warningSurface,
              borderColor: theme.colors.warning,
              borderRadius: theme.radii.sm,
              padding: theme.spacing.sm,
              marginBottom: theme.spacing.md,
            },
          ]}
        >
          <Text
            style={{
              color: theme.colors.textPrimary,
              fontSize: theme.typography.caption,
              fontWeight: theme.typography.weightMedium,
            }}
          >
            {en.devModeNotice}
          </Text>
        </View>
      )}
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, { padding: theme.spacing.md }, contentStyle]}>
      {children}
    </View>
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.flex, { backgroundColor: theme.colors.background }]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {body}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: 32 },
  devBanner: { borderWidth: 1.5 },
});
