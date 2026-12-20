import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';

export interface SosAlertInput {
  senderName: string;
  contactName: string;
  phoneNumber: string;
  latitude?: number | null;
  longitude?: number | null;
  locationLabel?: string | null;
}

export interface SosAlertResult {
  status: 'SENT' | 'ERROR';
  message: string;
  messageId?: string;
}

export type SnsPublisher = (params: {
  phoneNumber: string;
  message: string;
}) => Promise<{ messageId?: string }>;

/**
 * Normalize a phone number into E.164 format.
 * Defaults 10-digit Indian mobile numbers to +91 if no country code is provided.
 */
export function normalizePhoneE164(raw: string): string | null {
  const cleaned = raw.replace(/[\s()-]/g, '').trim();
  if (!cleaned) return null;
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length === 10 && /^[6-9]\d{9}$/.test(digitsOnly)) {
    return `+91${digitsOnly}`;
  }
  if (digitsOnly.length >= 11 && digitsOnly.length <= 15) {
    return `+${digitsOnly}`;
  }
  return null;
}

export function buildSosSmsMessage(input: SosAlertInput): string {
  const sender = input.senderName.trim() || 'A Margdarshan user';
  const contact = input.contactName.trim() || 'Emergency Contact';
  const hasCoords =
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude);

  const locationPart = hasCoords
    ? ` Location: ${input.locationLabel ? `${input.locationLabel.trim()} ` : ''}https://maps.google.com/?q=${input.latitude!.toFixed(6)},${input.longitude!.toFixed(6)}`
    : input.locationLabel?.trim()
      ? ` Last known area: ${input.locationLabel.trim()}.`
      : '';

  return `EMERGENCY SOS from ${sender}: Hi ${contact}, ${sender} needs your help right now.${locationPart}`.slice(
    0,
    320
  );
}

export function createAwsSnsPublisher(
  region = process.env.AWS_REGION || 'ap-south-1'
): SnsPublisher {
  const client = new SNSClient({ region });
  const senderId = process.env.SNS_SMS_SENDER_ID?.trim();
  return async ({ phoneNumber, message }) => {
    const messageAttributes: Record<
      string,
      { DataType: string; StringValue: string }
    > = {
      'AWS.SNS.SMS.SMSType': {
        DataType: 'String',
        StringValue: 'Transactional',
      },
    };
    if (senderId) {
      messageAttributes['AWS.SNS.SMS.SenderID'] = {
        DataType: 'String',
        StringValue: senderId,
      };
    }

    const res = await client.send(
      new PublishCommand({
        PhoneNumber: phoneNumber,
        Message: message,
        MessageAttributes: messageAttributes,
      })
    );
    return { messageId: res.MessageId };
  };
}

export async function executeSosAlert(
  input: SosAlertInput,
  publishSms: SnsPublisher = createAwsSnsPublisher()
): Promise<SosAlertResult> {
  const normalizedPhone = normalizePhoneE164(input.phoneNumber);
  if (!normalizedPhone) {
    return {
      status: 'ERROR',
      message: 'Emergency contact phone number is missing or invalid.',
    };
  }

  const smsText = buildSosSmsMessage(input);
  try {
    const { messageId } = await publishSms({
      phoneNumber: normalizedPhone,
      message: smsText,
    });
    return {
      status: 'SENT',
      message: `Emergency SOS sent to ${input.contactName || normalizedPhone}.`,
      messageId,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'SNS publish failed';
    return {
      status: 'ERROR',
      message: `Unable to send SOS notification via AWS SNS: ${detail}`,
    };
  }
}
