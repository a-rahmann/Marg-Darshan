import { defineBackend } from '@aws-amplify/backend';
import { Aws } from 'aws-cdk-lib';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { storage } from './storage/resource';
import { routePlanner } from './functions/route-planner/resource';
import { bedrockAssistant } from './functions/bedrock-assistant/resource';
import { sosNotifier } from './functions/sos-notifier/resource';

const backend = defineBackend({
  auth,
  data,
  storage,
  routePlanner,
  bedrockAssistant,
  sosNotifier,
});

const BEDROCK_APAC_NOVA_LITE_PROFILE_ID = 'apac.amazon.nova-lite-v1:0';
const BEDROCK_NOVA_LITE_MODEL_ID = 'amazon.nova-lite-v1:0';

/**
 * Exact APAC destination Regions for Amazon Nova Lite cross-Region inference
 * originating from ap-south-1 (Mumbai). Requests may be processed outside India.
 */
const APAC_NOVA_LITE_DESTINATION_REGIONS = [
  'ap-south-1',
  'ap-northeast-1',
  'ap-northeast-2',
  'ap-northeast-3',
  'ap-southeast-1',
  'ap-southeast-2',
] as const;

const apacNovaLiteProfileArn = `arn:aws:bedrock:ap-south-1:${Aws.ACCOUNT_ID}:inference-profile/${BEDROCK_APAC_NOVA_LITE_PROFILE_ID}`;

// Grant least-privilege Amazon Location Service v2 (GeoPlaces + GeoRoutes) permissions to routePlanner Lambda.
backend.routePlanner.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: [
      'geo-places:SearchText',
      'geo-places:Suggest',
      'geo-places:Geocode',
      'geo-places:ReverseGeocode',
      'geo-routes:CalculateRoutes',
    ],
    resources: ['*'],
  })
);

// Statement 1: Allow bedrockAssistant to invoke the APAC Nova Lite inference profile in ap-south-1.
backend.bedrockAssistant.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    sid: 'AllowInvokeApacNovaLiteInferenceProfile',
    actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
    resources: [apacNovaLiteProfileArn],
  })
);

// Statement 2: Allow foundation-model execution only in the 6 listed destination Regions
// and only when routed through our APAC Nova Lite inference profile ARN.
backend.bedrockAssistant.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    sid: 'AllowApacNovaLiteDestinationFoundationModels',
    actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
    resources: APAC_NOVA_LITE_DESTINATION_REGIONS.map(
      (region) =>
        `arn:aws:bedrock:${region}::foundation-model/${BEDROCK_NOVA_LITE_MODEL_ID}`
    ),
    conditions: {
      StringEquals: {
        'bedrock:InferenceProfileArn': apacNovaLiteProfileArn,
      },
    },
  })
);

// Grant Amazon SNS direct SMS Publish permission to sosNotifier Lambda for Emergency SOS alerts.
// Direct SMS publishing to phone numbers requires Resource: '*'.
backend.sosNotifier.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    sid: 'AllowSosNotifierSnsSmsPublish',
    actions: ['sns:Publish'],
    resources: ['*'],
  })
);
