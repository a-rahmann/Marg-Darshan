import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { GenderGuidePicker } from '../../components/GenderGuidePicker';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { GenderOption } from '../../types/domain';
import { en } from '../../i18n/en';

export default function SignupScreen() {
  const theme = useAppTheme();
  const { authMode, signUp, confirmSignUp, resendSignUpCode } = useAppState();
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<GenderOption>('MALE');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSignup = async () => {
    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Use at least 8 characters for your password.');
      return;
    }
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await signUp(email, password, fullName, gender);
      if (res.status === 'NEEDS_CONFIRMATION') {
        setAwaitingCode(true);
        setInfo(`Verification code sent to ${res.email}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!code.trim()) {
      setError('Enter the verification code sent to your email.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await confirmSignUp(email, code, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError('');
    try {
      await resendSignUpCode(email);
      setInfo('A new verification code has been sent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend code.');
    }
  };

  return (
    <ScreenContainer showDevNotice={authMode === 'DEVELOPMENT_LOCAL'}>
      <View style={styles.header}>
        <View
          style={[
            styles.brandPill,
            { backgroundColor: theme.colors.accentSurface, borderColor: theme.colors.primary },
          ]}
        >
          <Ionicons name="person-add" size={14} color={theme.colors.primary} />
          <Text style={[styles.brandPillText, { color: theme.colors.primary }]}>
            CREATE ACCOUNT
          </Text>
        </View>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: theme.colors.textPrimary }]}
        >
          {awaitingCode ? 'Confirm your email' : en.auth.signupTitle}
        </Text>
        <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
          {awaitingCode
            ? 'Enter the code from your inbox to finish creating your account.'
            : en.auth.signupSubtitle}
        </Text>
      </View>

      {info ? (
        <View style={{ marginBottom: theme.spacing.md }}>
          <StatusBadge label={info} tone="info" />
        </View>
      ) : null}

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
        {!awaitingCode ? (
          <>
            <AccessibleInput
              label="Full name"
              value={fullName}
              onChangeText={setFullName}
              placeholder="e.g., Asha Rao"
            />
            <GenderGuidePicker
              value={gender}
              onChange={setGender}
              title="Choose your guide character"
            />
            <AccessibleInput
              label={en.auth.emailLabel}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="name@example.com"
            />
            <AccessibleInput
              label={en.auth.passwordLabel}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Minimum 8 characters"
              error={error}
            />

            <AccessibleButton
              label={en.auth.signUp}
              onPress={() => void handleSignup()}
              loading={loading}
            />
            <View style={{ height: 10 }} />
            <AccessibleButton
              label={en.auth.haveAccount}
              variant="secondary"
              onPress={() => router.back()}
            />
          </>
        ) : (
          <>
            <AccessibleInput
              label="Verification code"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              placeholder="6-digit code"
              error={error}
            />
            <AccessibleButton
              label="Verify & Continue"
              onPress={() => void handleConfirm()}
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
              label="Edit details"
              variant="secondary"
              onPress={() => setAwaitingCode(false)}
            />
          </>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    marginBottom: 8,
  },
  brandPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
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
});
