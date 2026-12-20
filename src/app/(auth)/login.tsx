import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { en } from '../../i18n/en';

export default function LoginScreen() {
  const theme = useAppTheme();
  const { authMode, signIn, confirmSignUp, resendSignUpCode } = useAppState();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmationCode, setConfirmationCode] = useState('');
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const [pulseAnim] = useState(() => new Animated.Value(1));
  const [floatAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.12,
          duration: 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -7,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();
    floatLoop.start();
    return () => {
      pulseLoop.stop();
      floatLoop.stop();
    };
  }, [pulseAnim, floatAnim]);

  const handleLogin = async () => {
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await signIn(email, password);
      if (res.status === 'NEEDS_CONFIRMATION') {
        setNeedsConfirmation(true);
        setInfo('Please enter the verification code sent to your email.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmCode = async () => {
    if (!confirmationCode.trim()) {
      setError('Enter the verification code sent to your email.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await confirmSignUp(email, confirmationCode, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError('');
    try {
      await resendSignUpCode(email);
      setInfo('A new verification code was sent to your email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend code.');
    }
  };

  return (
    <ScreenContainer showDevNotice={authMode === 'DEVELOPMENT_LOCAL'}>
      <View style={styles.centerWrap}>
        {/* Brand Header */}
        <View style={styles.header}>
          <View
            style={[
              styles.brandPill,
              { backgroundColor: theme.colors.accentSurface, borderColor: theme.colors.primary },
            ]}
          >
            <Ionicons name="navigate" size={14} color={theme.colors.primary} />
            <Text style={[styles.brandPillText, { color: theme.colors.primary }]}>
              MARGDARSHAN
            </Text>
          </View>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: theme.colors.textPrimary }]}
          >
            {needsConfirmation ? 'Verify your email' : en.auth.loginTitle}
          </Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
            {needsConfirmation
              ? `Enter the confirmation code sent to ${email.trim().toLowerCase()}.`
              : en.auth.loginSubtitle}
          </Text>
        </View>

        {info ? (
          <View style={{ marginBottom: theme.spacing.md }}>
            <StatusBadge label={info} tone="info" />
          </View>
        ) : null}

        {/* Centered Elevated Form Card */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              borderWidth: theme.highContrast ? 2 : 1,
            },
          ]}
        >
          {!needsConfirmation ? (
            <>
              <AccessibleInput
                label={en.auth.emailLabel}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                placeholder="name@example.com"
              />
              <AccessibleInput
                label={en.auth.passwordLabel}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete="password"
                placeholder="Enter password"
                error={error}
              />

              <AccessibleButton
                label={en.auth.signIn}
                onPress={() => void handleLogin()}
                loading={loading}
                accessibilityHint="Signs in to your Margdarshan profile"
              />

              <View style={styles.secondaryRow}>
                <View style={{ flex: 1 }}>
                  <AccessibleButton
                    label={en.auth.forgotPassword}
                    variant="outline"
                    onPress={() => router.push('/(auth)/forgot-password')}
                  />
                </View>
              </View>
              <View style={{ height: 8 }} />
              <AccessibleButton
                label={en.auth.noAccount}
                variant="secondary"
                onPress={() => router.push('/(auth)/signup')}
              />
            </>
          ) : (
            <>
              <AccessibleInput
                label="Verification code"
                value={confirmationCode}
                onChangeText={setConfirmationCode}
                keyboardType="number-pad"
                placeholder="6-digit code"
                error={error}
              />
              <AccessibleButton
                label="Verify & Sign In"
                onPress={() => void handleConfirmCode()}
                loading={loading}
              />
              <View style={{ height: theme.spacing.sm }} />
              <AccessibleButton
                label="Resend code"
                variant="outline"
                onPress={() => void handleResend()}
              />
              <View style={{ height: theme.spacing.sm }} />
              <AccessibleButton
                label="Back to sign in"
                variant="secondary"
                onPress={() => setNeedsConfirmation(false)}
              />
            </>
          )}
        </View>

        {/* Animated Accessible Navigation Illustration */}
        <View style={styles.illustrationWrap}>
          <Animated.View
            style={[
              styles.outerRing,
              {
                borderColor: theme.colors.accentSurface,
                backgroundColor: theme.colors.accentSurface,
                transform: [{ scale: pulseAnim }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.compassBadge,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.primary,
                transform: [{ translateY: floatAnim }],
              },
            ]}
          >
            <Ionicons name="compass" size={32} color={theme.colors.primary} />
          </Animated.View>
          <Text style={[styles.illustrationCaption, { color: theme.colors.textSecondary }]}>
            Accessible routes • Voice guidance • Live transit
          </Text>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 12,
  },
  header: {
    alignItems: 'center',
    marginBottom: 18,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    marginBottom: 10,
  },
  brandPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 12,
  },
  card: {
    borderRadius: 20,
    padding: 18,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  secondaryRow: {
    flexDirection: 'row',
    marginTop: 10,
  },
  illustrationWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 26,
    paddingVertical: 10,
  },
  outerRing: {
    position: 'absolute',
    width: 82,
    height: 82,
    borderRadius: 41,
    opacity: 0.7,
  },
  compassBadge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  illustrationCaption: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 14,
    letterSpacing: 0.2,
  },
});
