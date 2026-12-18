import { defineAuth } from '@aws-amplify/backend';

/**
 * Amazon Cognito authentication for Margdarshan.
 * Email + password login with Cognito verification and password recovery.
 */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
});
