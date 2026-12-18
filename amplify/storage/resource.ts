import { defineStorage } from '@aws-amplify/backend';

/**
 * Amazon S3 bucket for optional community accessibility report photos.
 * Path-restricted so only the uploading identity can write/delete under their folder,
 * while authenticated users can view report photos without seeing reporter PII.
 */
export const storage = defineStorage({
  name: 'margdarshanReportMedia',
  access: (allow) => ({
    'reports/{entity_id}/*': [
      allow.authenticated.to(['read']),
      allow.entity('identity').to(['read', 'write', 'delete']),
    ],
  }),
});
