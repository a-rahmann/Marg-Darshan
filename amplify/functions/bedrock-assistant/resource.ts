import { defineFunction } from '@aws-amplify/backend';

export const bedrockAssistant = defineFunction({
  name: 'bedrockAssistant',
  entry: './handler.ts',
  timeoutSeconds: 30,
  environment: {
    BEDROCK_MODEL_ID: 'us.amazon.nova-lite-v1:0',
  },
});
