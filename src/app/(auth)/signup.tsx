import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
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
        <Text
          accessibilityRole="header"
          style={{
            color: theme.colors.textPrimary,
            fontSize: theme.typography.title,
            fontWeight: theme.typography.weightBold,
          }}
        >
          {awaitingCode ? 'Confirm your email' : en.auth.signupTitle}
        </Text>
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.body,
            marginTop: 6,
          }}
        >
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
            title="Gender (selects your 3D guide)"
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
            placeholder="Minimum 8 characters (upper, lower, number, symbol)"
            error={error}
          />

          <AccessibleButton
            label={en.auth.signUp}
            onPress={() => void handleSignup()}
            loading={loading}
          />
          <View style={{ height: theme.spacing.sm }} />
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
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: 24 },
});
