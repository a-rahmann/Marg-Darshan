import { defineFunction } from '@aws-amplify/backend';

export const sosNotifier = defineFunction({
  name: 'sos-notifier',
  entry: './handler.ts',
  timeoutSeconds: 15,
});
