import { defineBackend } from '@aws-amplify/backend';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { storage } from './storage/resource';
import { routePlanner } from './functions/route-planner/resource';
import { bedrockAssistant } from './functions/bedrock-assistant/resource';

const backend = defineBackend({
  auth,
  data,
  storage,
  routePlanner,
  bedrockAssistant,
});

// Grant least-privilege Amazon Bedrock Converse/InvokeModel access to bedrockAssistant Lambda.
backend.bedrockAssistant.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
    resources: ['arn:aws:bedrock:*::foundation-model/*', 'arn:aws:bedrock:*:*:inference-profile/*'],
  })
);
