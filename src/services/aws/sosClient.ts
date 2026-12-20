import { hasLiveAmplifyOutputs } from './amplifyConfig';
import { getAmplifyDataClient } from './awsConnectivity';

export interface SendSosParams {
  senderName: string;
  contactName: string;
  phoneNumber: string;
  latitude?: number;
  longitude?: number;
  locationLabel?: string;
}

export interface SendSosOutcome {
  status: 'SENT' | 'LOCAL_SIMULATED' | 'ERROR';
  message: string;
  messageId?: string;
}

export async function sendEmergencySosNotification(
  params: SendSosParams
): Promise<SendSosOutcome> {
  if (!params.phoneNumber.trim()) {
    return {
      status: 'ERROR',
      message: 'No emergency contact phone number is saved.',
    };
  }

  if (hasLiveAmplifyOutputs()) {
    try {
      const client = getAmplifyDataClient();
      const { data, errors } = await client.mutations.sendSosAlert({
        senderName: params.senderName,
        contactName: params.contactName,
        phoneNumber: params.phoneNumber,
        latitude: params.latitude ?? null,
        longitude: params.longitude ?? null,
        locationLabel: params.locationLabel ?? null,
      });
      if (!errors?.length && data) {
        return {
          status: data.status === 'SENT' ? 'SENT' : 'ERROR',
          message: data.message,
          messageId: data.messageId ?? undefined,
        };
      }
      return {
        status: 'ERROR',
        message: errors?.[0]?.message || 'Unable to reach AWS SNS SOS service.',
      };
    } catch (err) {
      return {
        status: 'ERROR',
        message:
          err instanceof Error ? err.message : 'Unable to send SOS notification via AWS.',
      };
    }
  }

  // Local fallback when AWS Amplify sandbox is not yet deployed
  return {
    status: 'LOCAL_SIMULATED',
    message: `SOS alert prepared for ${params.contactName} (${params.phoneNumber}). Deploy the AWS Amplify backend to deliver live SMS via Amazon SNS.`,
  };
}
