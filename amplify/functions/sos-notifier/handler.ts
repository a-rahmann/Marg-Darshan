import type { Schema } from '../../data/resource';
import { executeSosAlert } from './sosCore';

export const handler: Schema['sendSosAlert']['functionHandler'] = async (event) => {
  const args = event.arguments;
  const result = await executeSosAlert({
    senderName: args.senderName,
    contactName: args.contactName,
    phoneNumber: args.phoneNumber,
    latitude: args.latitude,
    longitude: args.longitude,
    locationLabel: args.locationLabel,
  });

  return {
    status: result.status,
    message: result.message,
    messageId: result.messageId ?? null,
  };
};
