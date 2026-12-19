import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  ConverseCommandInput,
  ConverseCommandOutput,
} from '@aws-sdk/client-bedrock-runtime';
import {
  BEDROCK_MAX_OUTPUT_TOKENS,
  MAX_HISTORY_TURNS,
  executeAssistantQuery,
  parseAndCapConversationHistory,
  parseConverseOutput,
  sanitizeActiveJourneyContext,
  validateSuggestedAction,
} from './assistantCore';

function makeConverseOutput(
  overrides: Partial<ConverseCommandOutput>
): ConverseCommandOutput {
  return {
    $metadata: {},
    output: undefined,
    stopReason: 'end_turn',
    usage: undefined,
    metrics: undefined,
    ...overrides,
  };
}

test('parseConverseOutput parses toolUse route action and validates constraints', () => {
  const parsed = parseConverseOutput(
    makeConverseOutput({
      stopReason: 'tool_use',
      output: {
        message: {
          role: 'assistant',
          content: [
            {
              toolUse: {
                toolUseId: 'tool-1',
                name: 'propose_navigation_action',
                input: {
                  reply: 'Confirm to search step-free routes to Charminar.',
                  actionType: 'PLAN_ROUTE',
                  destinationQuery: 'Charminar, Hyderabad',
                  avoidStairs: true,
                  preferLessWalking: true,
                },
              },
            },
          ],
        },
      },
    })
  );

  assert.equal(parsed.ok, true);
  assert.equal(parsed.action.type, 'PLAN_ROUTE');
  assert.equal(parsed.action.requiresConfirmation, true);
  assert.equal(parsed.action.destinationQuery, 'Charminar, Hyderabad');
  assert.equal(parsed.action.avoidStairs, true);
});

test('parseConverseOutput rejects malformed JSON and empty responses safely', () => {
  const badJson = parseConverseOutput(
    makeConverseOutput({
      stopReason: 'end_turn',
      output: {
        message: {
          role: 'assistant',
          content: [{ text: '{not-valid-json' }],
        },
      },
    })
  );
  assert.equal(badJson.ok, false);
  assert.equal(badJson.action.type, 'NONE');

  const empty = parseConverseOutput(
    makeConverseOutput({
      stopReason: 'end_turn',
      output: {
        message: {
          role: 'assistant',
          content: [],
        },
      },
    })
  );
  assert.equal(empty.ok, false);
});

test('validateSuggestedAction blocks disallowed operations and unknown enums', () => {
  const blocked = validateSuggestedAction({
    actionType: 'DELETE_USER_ACCOUNT',
    transportMode: 'JETPACK',
    rankingMode: 'RANDOM',
    destinationQuery: 'Secunderabad',
  });
  assert.equal(blocked.type, 'NONE');
  assert.equal(blocked.requiresConfirmation, false);
});

test('sanitizeActiveJourneyContext strips emergencyContacts, email, phone, and personal PII', () => {
  const clean = sanitizeActiveJourneyContext(
    JSON.stringify({
      originLabel: 'Current Location',
      emergencyContacts: [{ contactName: 'Mom', phoneNumber: '+911234567890' }],
      email: 'user@example.com',
      phone: '+919999999999',
      homeAddressFull: 'Secret Street 12',
      mobility: {
        walkingDistanceLimitMeters: 300,
        stairPreference: 'NO',
        mobilityAid: 'WHEELCHAIR',
        email: 'nested@example.com',
      },
    })
  );

  if (!clean) {
    assert.fail('Expected non-null sanitized context');
  }
  const raw = JSON.stringify(clean);
  assert.doesNotMatch(raw, /Mom|1234567890|9999999999|user@example\.com|Secret Street/i);
  assert.equal((clean.mobility as Record<string, unknown>).stairPreference, 'NO');
});

test('parseAndCapConversationHistory caps turns and enforces user-first alternation', () => {
  const rawHistory = [
    { sender: 'ASSISTANT', text: 'Leading assistant turn should be dropped if sliced first' },
    ...Array.from({ length: 12 }, (_, idx) => ({
      sender: idx % 2 === 0 ? 'USER' : 'ASSISTANT',
      text: `Message ${idx}`,
    })),
  ];

  const turns = parseAndCapConversationHistory(JSON.stringify(rawHistory));
  assert.ok(turns.length <= MAX_HISTORY_TURNS);
  assert.equal(turns[0].role, 'user');
});

test('executeAssistantQuery validates empty messages, sets maxTokens, and handles Bedrock errors', async () => {
  let bedrockCalled = false;
  const emptyRes = await executeAssistantQuery(
    { message: '   ' },
    {
      modelId: 'apac.amazon.nova-lite-v1:0',
      sendConverse: async () => {
        bedrockCalled = true;
        return makeConverseOutput({});
      },
    }
  );
  assert.equal(bedrockCalled, false);
  assert.equal(emptyRes.status, 'INVALID_REQUEST');

  let capturedInput: ConverseCommandInput | undefined;
  const okRes = await executeAssistantQuery(
    {
      message: 'Find routes avoiding stairs',
      conversationHistoryJson: JSON.stringify([{ sender: 'USER', text: 'Hi' }]),
      activeJourneyJson: JSON.stringify({
        originLabel: 'Current Location',
        emergencyContacts: [{ contactName: 'Hidden', phoneNumber: '12345' }],
      }),
      language: 'EN',
    },
    {
      modelId: 'apac.amazon.nova-lite-v1:0',
      sendConverse: async (input) => {
        capturedInput = input;
        return makeConverseOutput({
          stopReason: 'tool_use',
          output: {
            message: {
              role: 'assistant',
              content: [
                {
                  toolUse: {
                    toolUseId: 't-1',
                    name: 'propose_navigation_action',
                    input: {
                      reply: 'Which destination would you like to reach without stairs?',
                      actionType: 'PLAN_ROUTE',
                      avoidStairs: true,
                    },
                  },
                },
              ],
            },
          },
        });
      },
    }
  );
  assert.equal(okRes.status, 'OK');
  assert.equal(capturedInput?.modelId, 'apac.amazon.nova-lite-v1:0');
  assert.equal(capturedInput?.inferenceConfig?.maxTokens, BEDROCK_MAX_OUTPUT_TOKENS);
  assert.doesNotMatch(capturedInput?.system?.[0]?.text ?? '', /Hidden|12345/);

  const throttled = await executeAssistantQuery(
    { message: 'Help' },
    {
      modelId: 'apac.amazon.nova-lite-v1:0',
      sendConverse: async () => {
        const err = new Error('Too many requests');
        err.name = 'ThrottlingException';
        throw err;
      },
    }
  );
  assert.equal(throttled.status, 'THROTTLED');

  const timedOut = await executeAssistantQuery(
    { message: 'Help' },
    {
      modelId: 'apac.amazon.nova-lite-v1:0',
      sendConverse: async () => {
        const err = new Error('Timed out');
        err.name = 'AbortError';
        throw err;
      },
    }
  );
  assert.equal(timedOut.status, 'TIMEOUT');
});
