import {
  confirmResetPassword,
  confirmSignUp,
  fetchUserAttributes,
  getCurrentUser,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth';
import { configureAmplifyIfReady, hasLiveAmplifyOutputs } from './amplifyConfig';
import { LocalSession, loadSession, saveSession } from '../storage/localStore';

export interface AppAuthSession {
  userId: string;
  email: string;
  mode: 'COGNITO' | 'DEVELOPMENT_LOCAL';
}

export type SignInFlowResult =
  | { status: 'SIGNED_IN'; session: AppAuthSession }
  | { status: 'NEEDS_CONFIRMATION'; email: string };

export type SignUpFlowResult =
  | { status: 'SIGNED_IN'; session: AppAuthSession }
  | { status: 'NEEDS_CONFIRMATION'; email: string };

export async function getRestoredSession(): Promise<AppAuthSession | null> {
  if (hasLiveAmplifyOutputs()) {
    configureAmplifyIfReady();
    try {
      const user = await getCurrentUser();
      let email = user.signInDetails?.loginId ?? '';
      if (!email) {
        try {
          const attrs = await fetchUserAttributes();
          email = attrs.email ?? '';
        } catch {
          // Ignore attribute fetch error if session token lacks scope
        }
      }
      return {
        userId: user.userId,
        email,
        mode: 'COGNITO',
      };
    } catch {
      return null;
    }
  }

  const local = await loadSession();
  return local
    ? { userId: local.userId, email: local.email, mode: 'DEVELOPMENT_LOCAL' }
    : null;
}

export async function authSignIn(
  email: string,
  password: string
): Promise<SignInFlowResult> {
  const cleanEmail = email.trim().toLowerCase();

  if (hasLiveAmplifyOutputs()) {
    configureAmplifyIfReady();
    const res = await signIn({ username: cleanEmail, password });
    if (res.nextStep.signInStep === 'CONFIRM_SIGN_UP') {
      return { status: 'NEEDS_CONFIRMATION', email: cleanEmail };
    }
    const user = await getCurrentUser();
    return {
      status: 'SIGNED_IN',
      session: {
        userId: user.userId,
        email: cleanEmail,
        mode: 'COGNITO',
      },
    };
  }

  const localSession: LocalSession = {
    userId: `dev-${cleanEmail.replace(/[^a-z0-9]/g, '-')}`,
    email: cleanEmail,
    mode: 'DEVELOPMENT_LOCAL',
  };
  await saveSession(localSession);
  return {
    status: 'SIGNED_IN',
    session: localSession,
  };
}

export async function authSignUp(
  email: string,
  password: string,
  fullName: string
): Promise<SignUpFlowResult> {
  const cleanEmail = email.trim().toLowerCase();

  if (hasLiveAmplifyOutputs()) {
    configureAmplifyIfReady();
    const res = await signUp({
      username: cleanEmail,
      password,
      options: {
        userAttributes: {
          email: cleanEmail,
          name: fullName.trim(),
        },
      },
    });
    if (!res.isSignUpComplete) {
      return { status: 'NEEDS_CONFIRMATION', email: cleanEmail };
    }
    const user = await getCurrentUser();
    return {
      status: 'SIGNED_IN',
      session: {
        userId: user.userId,
        email: cleanEmail,
        mode: 'COGNITO',
      },
    };
  }

  const localSession: LocalSession = {
    userId: `dev-${Date.now()}`,
    email: cleanEmail,
    mode: 'DEVELOPMENT_LOCAL',
  };
  await saveSession(localSession);
  return {
    status: 'SIGNED_IN',
    session: localSession,
  };
}

export async function authConfirmSignUp(
  email: string,
  code: string
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!hasLiveAmplifyOutputs()) return;
  configureAmplifyIfReady();
  await confirmSignUp({
    username: cleanEmail,
    confirmationCode: code.trim(),
  });
}

export async function authResendSignUpCode(email: string): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!hasLiveAmplifyOutputs()) return;
  configureAmplifyIfReady();
  await resendSignUpCode({ username: cleanEmail });
}

export async function authRequestPasswordReset(
  email: string
): Promise<{ mode: 'COGNITO' | 'DEVELOPMENT_LOCAL' }> {
  const cleanEmail = email.trim().toLowerCase();
  if (hasLiveAmplifyOutputs()) {
    configureAmplifyIfReady();
    await resetPassword({ username: cleanEmail });
    return { mode: 'COGNITO' };
  }
  return { mode: 'DEVELOPMENT_LOCAL' };
}

export async function authConfirmPasswordReset(
  email: string,
  code: string,
  newPassword: string
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!hasLiveAmplifyOutputs()) return;
  configureAmplifyIfReady();
  await confirmResetPassword({
    username: cleanEmail,
    confirmationCode: code.trim(),
    newPassword,
  });
}

export async function authSignOut(): Promise<void> {
  if (hasLiveAmplifyOutputs()) {
    configureAmplifyIfReady();
    try {
      await signOut();
    } catch {
      // Proceed to clear local session even if network is offline
    }
  }
  await saveSession(null);
}
