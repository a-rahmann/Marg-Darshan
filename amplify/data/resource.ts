import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { routePlanner } from '../functions/route-planner/resource';
import { bedrockAssistant } from '../functions/bedrock-assistant/resource';
import { sosNotifier } from '../functions/sos-notifier/resource';

const schema = a.schema({
  UserProfile: a
    .model({
      fullName: a.string().required(),
      email: a.email().required(),
      phone: a.string(),
      ageRange: a.string(),
      preferredLanguage: a.enum(['EN', 'HI', 'TE']),
      accessibilityRequirements: a.string().array(),
      accessibilityOtherNote: a.string(),
      homeAddressLabel: a.string(),
      homeAddressFull: a.string(),
      homeAddressLandmark: a.string(),
      homeAddressLat: a.float(),
      homeAddressLng: a.float(),
      homeAddressCompleted: a.boolean(),
      onboardingCompleted: a.boolean().required(),
    })
    .authorization((allow) => [allow.owner()]),

  EmergencyContact: a
    .model({
      contactName: a.string().required(),
      relationship: a.string().required(),
      phoneNumber: a.string().required(),
      isPrimary: a.boolean().required(),
    })
    .authorization((allow) => [allow.owner()]),

  MobilityPreferences: a
    .model({
      walkingDistanceLimitMeters: a.integer().required(),
      stairPreference: a.enum(['YES', 'WITH_DIFFICULTY', 'NO']),
      slopePreference: a.enum(['YES', 'WITH_DIFFICULTY', 'NO']),
      mobilityAid: a.enum([
        'NONE',
        'WALKING_STICK',
        'WALKER',
        'WHEELCHAIR',
        'OTHER',
      ]),
      mobilityAidOther: a.string(),
      requiresFrequentRestBreaks: a.boolean().required(),
      preferLessWalking: a.boolean().required(),
    })
    .authorization((allow) => [allow.owner()]),

  InterfacePreferences: a
    .model({
      fontSizeScale: a.enum(['STANDARD', 'LARGE', 'EXTRA_LARGE']),
      fontBoldness: a.boolean().required(),
      highContrast: a.boolean().required(),
      largeButtons: a.boolean().required(),
      simplifiedInterface: a.boolean().required(),
      screenReaderOptimized: a.boolean().required(),
      voiceGuidance: a.boolean().required(),
      textGuidance: a.boolean().required(),
      visualGuidance: a.boolean().required(),
      voiceAssistantEnabled: a.boolean().required(),
      wakeWordEnabled: a.boolean().required(),
      speechSpeed: a.float().required(),
      vibrationEnabled: a.boolean().required(),
      audioAlerts: a.boolean().required(),
      visualAlerts: a.boolean().required(),
      missedTurnReminders: a.boolean().required(),
      approachingStopReminders: a.boolean().required(),
    })
    .authorization((allow) => [allow.owner()]),

  Journey: a
    .model({
      originLabel: a.string().required(),
      originLat: a.float(),
      originLng: a.float(),
      destinationLabel: a.string().required(),
      destinationLat: a.float(),
      destinationLng: a.float(),
      transportMode: a.enum(['DRIVE', 'TRANSIT', 'WALK', 'MULTIMODAL']),
      rankingMode: a.enum(['FASTEST', 'CHEAPEST', 'BALANCED']),
      selectedRouteJson: a.json(),
      status: a.enum(['PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED']),
    })
    .authorization((allow) => [allow.owner()]),

  AccessibilityReport: a
    .model({
      reporterOpaqueId: a.string().required(),
      latitude: a.float().required(),
      longitude: a.float().required(),
      geoCell: a.string().required(),
      locationLabel: a.string().required(),
      issueCategory: a.enum([
        'BLOCKED_FOOTPATH',
        'UNAVAILABLE_RAMP',
        'BROKEN_LIFT',
        'CONSTRUCTION',
        'UNEVEN_SURFACE',
        'CROSSING_ISSUE',
        'OTHER',
      ]),
      description: a.string().required(),
      imageKey: a.string(),
      verificationStatus: a.enum([
        'PENDING',
        'CONFIRMED',
        'DISPUTED',
        'RESOLVED',
        'EXPIRED',
      ]),
      expiresAt: a.datetime(),
    })
    .secondaryIndexes((index) => [
      index('verificationStatus')
        .sortKeys(['geoCell'])
        .queryField('listReportsByStatusAndCell'),
    ])
    .authorization((allow) => [
      allow.owner().to(['create', 'read', 'update', 'delete']),
      allow.authenticated().to(['read']),
    ]),

  RoutePlannerResponse: a.customType({
    status: a.string().required(),
    message: a.string().required(),
    routesJson: a.json(),
    placesJson: a.json(),
  }),

  AssistantResponse: a.customType({
    status: a.string().required(),
    reply: a.string().required(),
    suggestedActionJson: a.json(),
  }),

  SosAlertResponse: a.customType({
    status: a.string().required(),
    message: a.string().required(),
    messageId: a.string(),
  }),

  planRoutes: a
    .query()
    .arguments({
      action: a.string(),
      queryText: a.string(),
      originText: a.string().required(),
      destinationText: a.string().required(),
      originLat: a.float(),
      originLng: a.float(),
      destinationLat: a.float(),
      destinationLng: a.float(),
      transportMode: a.string().required(),
      preferLessWalking: a.boolean(),
    })
    .returns(a.ref('RoutePlannerResponse'))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(routePlanner)),

  askAssistant: a
    .query()
    .arguments({
      message: a.string().required(),
      conversationHistoryJson: a.json(),
      activeJourneyJson: a.json(),
      language: a.string(),
    })
    .returns(a.ref('AssistantResponse'))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(bedrockAssistant)),

  sendSosAlert: a
    .mutation()
    .arguments({
      senderName: a.string().required(),
      contactName: a.string().required(),
      phoneNumber: a.string().required(),
      latitude: a.float(),
      longitude: a.float(),
      locationLabel: a.string(),
    })
    .returns(a.ref('SosAlertResponse'))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(sosNotifier)),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});
