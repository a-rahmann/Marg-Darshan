import { defineFunction } from '@aws-amplify/backend';

export const routePlanner = defineFunction({
  name: 'routePlanner',
  entry: './handler.ts',
  timeoutSeconds: 20,
  environment: {
    AWS_LOCATION_REGION: 'ap-south-1',
    // Disabled by default so route planning remains 100% AWS-backed + community-report-driven.
    ENABLE_OSM_ENRICHMENT: 'false',
  },
});
