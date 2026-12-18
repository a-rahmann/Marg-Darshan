import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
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
      <View style={styles.header}>
        <StatusBadge
          label={
            authMode === 'COGNITO'
              ? 'MARGDARSHAN • AMAZON COGNITO AUTH'
              : 'MARGDARSHAN • LOCAL DEV AUTH'
          }
          tone={authMode === 'COGNITO' ? 'success' : 'info'}
        />
        <Text
          accessibilityRole="header"
          style={{
            color: theme.colors.textPrimary,
            fontSize: theme.typography.title,
            fontWeight: theme.typography.weightBold,
            marginTop: theme.spacing.sm,
          }}
        >
          {needsConfirmation ? 'Verify your email' : en.auth.loginTitle}
        </Text>
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.body,
            marginTop: 6,
          }}
        >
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

          <View style={{ height: theme.spacing.sm }} />
          <AccessibleButton
            label={en.auth.forgotPassword}
            variant="outline"
            onPress={() => router.push('/(auth)/forgot-password')}
          />
          <View style={{ height: theme.spacing.sm }} />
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
            label="Resend verification code"
            variant="outline"
            onPress={() => void handleResend()}
          />
          <View style={{ height: theme.spacing.sm }} />
          <AccessibleButton
            label="Back to Sign In"
            variant="secondary"
            onPress={() => setNeedsConfirmation(false)}
          />
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: 24 },
});
