import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { en } from '../../i18n/en';

export default function ForgotPasswordScreen() {
  const theme = useAppTheme();
  const { authMode, requestPasswordReset, confirmPasswordReset } = useAppState();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'REQUEST' | 'CONFIRM' | 'DONE'>('REQUEST');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequestCode = async () => {
    if (!email.includes('@')) {
      setError('Enter the email associated with your account.');
      return;
    }
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await requestPasswordReset(email);
      if (res.mode === 'DEVELOPMENT_LOCAL') {
        setInfo(
          'Development mode: Cognito password reset activates automatically after running `npx ampx sandbox`.'
        );
      } else {
        setInfo('Reset code sent to your email.');
        setStep('CONFIRM');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!code.trim() || newPassword.length < 8) {
      setError('Enter the verification code and a new password (8+ characters).');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await confirmPasswordReset(email, code, newPassword);
      setStep('DONE');
      setInfo('Password updated! You can now sign in with your new password.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer showDevNotice={authMode === 'DEVELOPMENT_LOCAL'}>
      <Text
        accessibilityRole="header"
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.title,
          fontWeight: theme.typography.weightBold,
        }}
      >
        {en.auth.forgotTitle}
      </Text>
      <Text
        style={{
          color: theme.colors.textSecondary,
          fontSize: theme.typography.body,
          marginTop: 6,
          marginBottom: theme.spacing.lg,
        }}
      >
        {en.auth.forgotSubtitle}
      </Text>

      {info ? (
        <View style={{ marginBottom: theme.spacing.md }}>
          <StatusBadge label={info} tone="info" />
        </View>
      ) : null}

      {step === 'REQUEST' ? (
        <>
          <AccessibleInput
            label={en.auth.emailLabel}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="name@example.com"
            error={error}
          />
          <AccessibleButton
            label={en.auth.sendReset}
            loading={loading}
            onPress={() => void handleRequestCode()}
          />
        </>
      ) : step === 'CONFIRM' ? (
        <>
          <AccessibleInput
            label="Reset code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            placeholder="6-digit code"
          />
          <AccessibleInput
            label="New password"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            placeholder="Minimum 8 characters"
            error={error}
          />
          <AccessibleButton
            label="Confirm new password"
            loading={loading}
            onPress={() => void handleConfirmReset()}
          />
        </>
      ) : null}

      <View style={{ height: theme.spacing.sm }} />
      <AccessibleButton
        label="Back to Sign in"
        variant="secondary"
        onPress={() => router.back()}
      />
    </ScreenContainer>
  );
}
