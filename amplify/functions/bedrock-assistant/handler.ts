import {
  BedrockRuntimeClient,
  ConverseCommand,
} from '@aws-sdk/client-bedrock-runtime';
import type { Schema } from '../../data/resource';
import { executeAssistantQuery } from './assistantCore';

const BEDROCK_REGION =
  process.env.AWS_BEDROCK_REGION || process.env.AWS_REGION || 'ap-south-1';

const MODEL_ID =
  process.env.BEDROCK_MODEL_ID || 'apac.amazon.nova-lite-v1:0';

const bedrockClient = new BedrockRuntimeClient({
  region: BEDROCK_REGION,
  maxAttempts: 3,
  retryMode: 'adaptive',
});

/**
 * Margdarshan Assistant Lambda handler backed by Amazon Bedrock Converse API.
 * Source Region: ap-south-1 (apac.amazon.nova-lite-v1:0 may route across APAC Regions).
 */
export const handler: Schema['askAssistant']['functionHandler'] = async (
  event
) => {
  return executeAssistantQuery(
    {
      message: event.arguments.message,
      conversationHistoryJson: event.arguments.conversationHistoryJson,
      activeJourneyJson: event.arguments.activeJourneyJson,
      language: event.arguments.language,
    },
    {
      modelId: MODEL_ID,
      sendConverse: (input, abortSignal) =>
        bedrockClient.send(new ConverseCommand(input), { abortSignal }),
    }
  );
};
