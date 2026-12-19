import { defineFunction } from '@aws-amplify/backend';

export const bedrockAssistant = defineFunction({
  name: 'bedrockAssistant',
  entry: './handler.ts',
  timeoutSeconds: 30,
  environment: {
    // Invoked in ap-south-1; APAC inference profile may process requests outside India.
    AWS_BEDROCK_REGION: 'ap-south-1',
    BEDROCK_MODEL_ID: 'apac.amazon.nova-lite-v1:0',
  },
});
