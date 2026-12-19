import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_ASSISTANT_HISTORY_TURNS,
  MAX_ASSISTANT_HISTORY_CHARS,
  buildSanitizedJourneyContext,
  capConversationHistory,
  executeAssistantTurn,
  parseAndValidateAssistantAction,
} from './assistantLogic';
import {
  ActiveNavigationState,
  FullUserProfile,
  RouteOption,
  WeatherSummary,
} from '../../types/domain';

const TEST_PROFILE: FullUserProfile = {
  personal: {
    id: 'user-123',
    fullName: 'Asha Rao',
    email: 'asha.rao@example.com',
    phone: '+919876543210',
    ageRange: '30-45',
    preferredLanguage: 'EN',
    accessibilityRequirements: ['MOBILITY_LIMITATION'],
    homeAddress: {
      label: 'Home',
      fullAddress: 'Flat 402, Secret Lane, Hyderabad',
      landmark: 'Near Clock Tower',
    },
    homeAddressCompleted: true,
    onboardingCompleted: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  emergencyContacts: [
    {
      id: 'ec-1',
      ownerId: 'user-123',
      contactName: 'Ravi Rao',
      relationship: 'Brother',
      phoneNumber: '+919999888877',
      isPrimary: true,
    },
  ],
  mobility: {
    walkingDistanceLimitMeters: 300,
    stairPreference: 'NO',
    slopePreference: 'WITH_DIFFICULTY',
    mobilityAid: 'WHEELCHAIR',
    requiresFrequentRestBreaks: true,
    preferLessWalking: true,
  },
  interfacePrefs: {
    fontSizeScale: 'LARGE',
    fontBoldness: true,
    highContrast: false,
    largeButtons: true,
    simplifiedInterface: false,
    screenReaderOptimized: true,
    voiceGuidance: true,
    textGuidance: true,
    visualGuidance: true,
    voiceAssistantEnabled: true,
    wakeWordEnabled: false,
    speechSpeed: 1.0,
    vibrationEnabled: true,
    audioAlerts: true,
    visualAlerts: true,
    missedTurnReminders: true,
    approachingStopReminders: true,
  },
};

const INACTIVE_NAV: ActiveNavigationState = {
  isNavigating: false,
  stepIndex: 0,
  totalSteps: 0,
  remainingMeters: 0,
  remainingMinutes: 0,
};

const SAMPLE_ROUTE: RouteOption = {
  id: 'r-1',
  summary: 'Metro Blue Line via Ameerpet to Secunderabad',
  transportMode: 'TRANSIT',
  durationMinutes: 24,
  totalDistanceMeters: 8500,
  walkingDistanceMeters: 220,
  departureText: 'Est. dep 10:15',
  arrivalText: 'Est. arr 10:39',
  transfers: 1,
  accessibilityStatus: 'UNKNOWN',
  hasKnownStairs: null,
  hasKnownSteepSlopes: null,
  surfaceCondition: 'Accessibility surface data unknown',
  fareAmountInr: undefined,
  fareStatus: 'UNAVAILABLE',
  recommendationReason: 'Balanced option with short walking segment.',
  isDevelopmentFallback: false,
  steps: [
    {
      id: 's-1',
      instruction: 'Follow accessible ramp to Station Gate A.',
      distanceMeters: 120,
      durationSeconds: 90,
      travelMode: 'WALK',
      hasStairs: false,
    },
  ],
};

test('privacy filtering omits emergency contacts, email, phone, full home address, and dev sample weather', () => {
  const devWeather: WeatherSummary = {
    temperatureC: 28,
    rainProbabilityPct: 10,
    conditionLabel: 'Partly cloudy (Dev Sample)',
    isDevelopmentFallback: true,
    fetchedAt: '2026-01-01T00:00:00.000Z',
  };

  const sanitized = buildSanitizedJourneyContext({
    mobility: TEST_PROFILE.mobility,
    journeyDraft: {
      originLabel: 'Home (Flat 402)',
      destinationQuery: 'Secunderabad',
      transportMode: 'TRANSIT',
      rankingMode: 'BALANCED',
      overrides: { enabled: false },
    },
    navigationState: INACTIVE_NAV,
    latestComputedRoutes: [SAMPLE_ROUTE],
    weather: devWeather,
  });

  const serialized = JSON.stringify(sanitized);
  assert.doesNotMatch(serialized, /Ravi Rao/i);
  assert.doesNotMatch(serialized, /9999888877|9876543210/);
  assert.doesNotMatch(serialized, /asha\.rao@example\.com/i);
  assert.doesNotMatch(serialized, /Flat 402|Secret Lane/i);
  assert.equal(sanitized.originLabel, 'Home Address');
  assert.equal(sanitized.weather, undefined);
});

test('route action validation accepts safe journey actions and rejects dangerous or invalid ones', () => {
  const valid = parseAndValidateAssistantAction(
    JSON.stringify({
      type: 'PLAN_ROUTE',
      destinationQuery: 'Secunderabad Railway Station',
      avoidStairs: true,
      preferLessWalking: true,
      transportMode: 'TRANSIT',
      requiresConfirmation: false,
    })
  );
  assert.equal(valid.type, 'PLAN_ROUTE');
  assert.equal(valid.destinationQuery, 'Secunderabad Railway Station');
  assert.equal(valid.avoidStairs, true);
  // Route planning must still enforce user confirmation before running planRoutes.
  assert.equal(valid.requiresConfirmation, true);

  const dangerous = parseAndValidateAssistantAction(
    JSON.stringify({
      type: 'EXEC_SHELL',
      command: 'rm -rf /',
      paymentAmount: 500,
    })
  );
  assert.equal(dangerous.type, 'NONE');
  assert.equal(dangerous.requiresConfirmation, false);

  const malformed = parseAndValidateAssistantAction('{bad json');
  assert.equal(malformed.type, 'NONE');
});

test('capConversationHistory limits turn count and per-turn characters', () => {
  const longText = 'a'.repeat(MAX_ASSISTANT_HISTORY_CHARS + 120);
  const turns = Array.from({ length: 14 }, (_, idx) => ({
    id: `m-${idx}`,
    sender: (idx % 2 === 0 ? 'USER' : 'ASSISTANT') as 'USER' | 'ASSISTANT',
    text: idx === 13 ? longText : `Turn ${idx}`,
  }));

  const capped = capConversationHistory(turns);
  assert.equal(capped.length, MAX_ASSISTANT_HISTORY_TURNS);
  assert.equal(capped[capped.length - 1].text.length, MAX_ASSISTANT_HISTORY_CHARS);
});

test('offline fallback handles empty messages, navigation state, and route planning without inventing data', async () => {
  const emptyRes = await executeAssistantTurn({
    message: '   ',
    history: [],
    profile: TEST_PROFILE,
    journeyDraft: {
      originLabel: 'Current Location',
      destinationQuery: '',
      transportMode: 'TRANSIT',
      rankingMode: 'BALANCED',
      overrides: { enabled: false },
    },
    navigationState: INACTIVE_NAV,
    latestComputedRoutes: [],
    isAwsConfigured: false,
  });
  assert.equal(emptyRes.backendStatus, 'INVALID_REQUEST');

  const inactiveNavRes = await executeAssistantTurn({
    message: 'How much distance is remaining?',
    history: [],
    profile: TEST_PROFILE,
    journeyDraft: {
      originLabel: 'Current Location',
      destinationQuery: '',
      transportMode: 'TRANSIT',
      rankingMode: 'BALANCED',
      overrides: { enabled: false },
    },
    navigationState: INACTIVE_NAV,
    latestComputedRoutes: [],
    isAwsConfigured: false,
  });
  assert.equal(inactiveNavRes.source, 'OFFLINE_FALLBACK');
  assert.match(inactiveNavRes.reply, /no live navigation session/i);

  const activeNavRes = await executeAssistantTurn({
    message: 'Repeat last instruction',
    history: [],
    profile: TEST_PROFILE,
    journeyDraft: {
      originLabel: 'Current Location',
      destinationQuery: 'Secunderabad',
      transportMode: 'TRANSIT',
      rankingMode: 'BALANCED',
      overrides: { enabled: false },
    },
    navigationState: {
      isNavigating: true,
      stepIndex: 0,
      totalSteps: 3,
      currentInstruction: 'Use the lift at Entrance B.',
      remainingMeters: 420,
      remainingMinutes: 6,
    },
    latestComputedRoutes: [SAMPLE_ROUTE],
    isAwsConfigured: false,
  });
  assert.match(activeNavRes.reply, /Use the lift at Entrance B\./);
  assert.match(activeNavRes.reply, /420m/);

  const planRes = await executeAssistantTurn({
    message: 'Plan a route to NIMS Hospital avoiding stairs with less walking',
    history: [],
    profile: TEST_PROFILE,
    journeyDraft: {
      originLabel: 'Current Location',
      destinationQuery: '',
      transportMode: 'TRANSIT',
      rankingMode: 'BALANCED',
      overrides: { enabled: false },
    },
    navigationState: INACTIVE_NAV,
    latestComputedRoutes: [],
    isAwsConfigured: false,
  });
  assert.equal(planRes.action.type, 'PLAN_ROUTE');
  assert.equal(planRes.action.requiresConfirmation, true);
  assert.equal(planRes.action.avoidStairs, true);
  assert.equal(planRes.action.preferLessWalking, true);
  assert.match(planRes.action.destinationQuery ?? '', /NIMS Hospital/i);
});

test('executeAssistantTurn falls back cleanly on Bedrock error status or network failure', async () => {
  const throttledFallback = await executeAssistantTurn({
    message: 'Explain the available routes',
    history: [],
    profile: TEST_PROFILE,
    journeyDraft: {
      originLabel: 'Current Location',
      destinationQuery: 'Secunderabad',
      transportMode: 'TRANSIT',
      rankingMode: 'BALANCED',
      overrides: { enabled: false },
    },
    navigationState: INACTIVE_NAV,
    latestComputedRoutes: [SAMPLE_ROUTE],
    isAwsConfigured: true,
    invokeBackend: async () => ({
      status: 'THROTTLED',
      reply: 'Rate limited',
      suggestedActionJson: JSON.stringify({ type: 'NONE', requiresConfirmation: false }),
    }),
  });
  assert.equal(throttledFallback.source, 'OFFLINE_FALLBACK');
  assert.match(throttledFallback.notice ?? '', /THROTTLED/);
  assert.match(throttledFallback.reply, /Metro Blue Line/);

  const networkErrorFallback = await executeAssistantTurn({
    message: 'What is the weather?',
    history: [],
    profile: TEST_PROFILE,
    journeyDraft: {
      originLabel: 'Current Location',
      destinationQuery: '',
      transportMode: 'TRANSIT',
      rankingMode: 'BALANCED',
      overrides: { enabled: false },
    },
    navigationState: INACTIVE_NAV,
    latestComputedRoutes: [],
    isAwsConfigured: true,
    invokeBackend: async () => {
      throw new Error('Network offline');
    },
  });
  assert.equal(networkErrorFallback.source, 'OFFLINE_FALLBACK');
  assert.match(networkErrorFallback.reply, /not connected/i);
});
