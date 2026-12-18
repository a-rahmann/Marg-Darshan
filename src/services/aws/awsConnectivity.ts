import { fetchAuthSession, getCurrentUser } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../../../amplify/data/resource';
import { configureAmplifyIfReady, hasLiveAmplifyOutputs } from './amplifyConfig';

export interface AwsConnectivityStatus {
  outputsPresent: boolean;
  cognitoReachable: boolean;
  authenticatedUserEmail?: string;
  appsyncStatus: 'CONNECTED' | 'UNAUTHENTICATED' | 'NOT_DEPLOYED' | 'ERROR';
  message: string;
}

let cachedClient: ReturnType<typeof generateClient<Schema>> | null = null;

export function getAmplifyDataClient() {
  if (!cachedClient) {
    cachedClient = generateClient<Schema>();
  }
  return cachedClient;
}

/**
 * Verifies live AWS Amplify Gen 2 connectivity (Cognito + AppSync + Lambda stub).
 * Never throws; returns structured diagnostics for the UI.
 */
export async function checkAwsConnectivity(): Promise<AwsConnectivityStatus> {
  if (!hasLiveAmplifyOutputs()) {
    return {
      outputsPresent: false,
      cognitoReachable: false,
      appsyncStatus: 'NOT_DEPLOYED',
      message:
        'amplify_outputs.json has not been generated yet. Configure AWS CLI (`aws configure`) and run `npx ampx sandbox` to deploy Phase 2 resources.',
    };
  }

  configureAmplifyIfReady();

  try {
    const session = await fetchAuthSession();
    if (!session.tokens?.accessToken) {
      return {
        outputsPresent: true,
        cognitoReachable: true,
        appsyncStatus: 'UNAUTHENTICATED',
        message:
          'AWS Amplify outputs loaded and Cognito reachable. Sign in with a Cognito account in Phase 3 to test authenticated AppSync & Lambda calls.',
      };
    }

    const user = await getCurrentUser();
    const client = getAmplifyDataClient();
    const { data, errors } = await client.queries.planRoutes({
      originText: 'Connectivity Probe',
      destinationText: 'Margdarshan Backend',
      transportMode: 'TRANSIT',
    });

    if (errors?.length) {
      return {
        outputsPresent: true,
        cognitoReachable: true,
        authenticatedUserEmail: user.signInDetails?.loginId,
        appsyncStatus: 'ERROR',
        message: `AppSync error: ${errors[0].message}`,
      };
    }

    return {
      outputsPresent: true,
      cognitoReachable: true,
      authenticatedUserEmail: user.signInDetails?.loginId,
      appsyncStatus: 'CONNECTED',
      message: data?.message ?? 'Connected to Cognito, AppSync, DynamoDB, and Lambda.',
    };
  } catch (err) {
    return {
      outputsPresent: true,
      cognitoReachable: false,
      appsyncStatus: 'ERROR',
      message: err instanceof Error ? err.message : 'Unable to reach AWS Amplify backend.',
    };
  }
}
