import { defineFunction } from '@aws-amplify/backend';

export const routePlanner = defineFunction({
  name: 'routePlanner',
  entry: './handler.ts',
  timeoutSeconds: 20,
});
