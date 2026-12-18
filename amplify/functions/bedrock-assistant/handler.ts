import type { Schema } from '../../data/resource';

/**
 * Phase 2 stub for the Margdarshan Assistant Lambda.
 * Phase 5 wires Amazon Bedrock ConverseCommand with verified backend tool calls.
 */
export const handler: Schema['askAssistant']['functionHandler'] = async (event) => {
  const { message } = event.arguments;
  const modelId = process.env.BEDROCK_MODEL_ID ?? 'us.amazon.nova-lite-v1:0';

  return {
    status: 'PHASE_2_STUB',
    reply: `Bedrock assistant Lambda reachable (model configured: ${modelId}). Received: "${message}". Full Converse API & tool execution activate in Phase 5.`,
    suggestedActionJson: JSON.stringify(null),
  };
};
