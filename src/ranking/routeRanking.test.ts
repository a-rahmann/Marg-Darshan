import assert from 'node:assert/strict';
import test from 'node:test';
import { rankRoutes } from './routeRanking';
import {
  AccessibilityReportRecord,
  MobilityPreferences,
  RouteOption,
} from '../types/domain';
import { decodePolyline } from '../services/mapping/polyline';

const BASE_MOBILITY: MobilityPreferences = {
  walkingDistanceLimitMeters: 500,
  stairPreference: 'YES',
  slopePreference: 'YES',
  mobilityAid: 'NONE',
  requiresFrequentRestBreaks: false,
  preferLessWalking: false,
};

function makeRoute(overrides: Partial<RouteOption>): RouteOption {
  return {
    id: 'r-1',
    summary: 'Test Route',
    transportMode: 'TRANSIT',
    durationMinutes: 25,
    totalDistanceMeters: 5000,
    walkingDistanceMeters: 300,
    departureText: '10:00 AM',
    arrivalText: '10:25 AM',
    transfers: 1,
    accessibilityStatus: 'ACCESSIBLE',
    hasKnownStairs: false,
    hasKnownSteepSlopes: false,
    surfaceCondition: 'Paved',
    fareAmountInr: 30,
    fareStatus: 'VERIFIED',
    recommendationReason: '',
    isDevelopmentFallback: false,
    steps: [],
    ...overrides,
  };
}

test('excludes stair routes when user cannot use stairs or uses wheelchair', () => {
  const stairRoute = makeRoute({
    id: 'stairs',
    durationMinutes: 15,
    hasKnownStairs: true,
    accessibilityStatus: 'NOT_ACCESSIBLE',
  });
  const stepFreeRoute = makeRoute({
    id: 'step-free',
    durationMinutes: 25,
    hasKnownStairs: false,
  });

  const ranked = rankRoutes(
    [stairRoute, stepFreeRoute],
    { ...BASE_MOBILITY, stairPreference: 'NO' },
    'FASTEST'
  );

  assert.equal(ranked[0].route.id, 'step-free');
  assert.equal(ranked[0].excluded, false);
  assert.equal(ranked[1].route.id, 'stairs');
  assert.equal(ranked[1].excluded, true);
});

test('never assumes UNKNOWN accessibility is accessible and applies cautious penalty', () => {
  const knownAccessible = makeRoute({
    id: 'known',
    durationMinutes: 22,
    accessibilityStatus: 'ACCESSIBLE',
  });
  const unknownRoute = makeRoute({
    id: 'unknown',
    durationMinutes: 20,
    accessibilityStatus: 'UNKNOWN',
    hasKnownStairs: null,
  });

  const ranked = rankRoutes([unknownRoute, knownAccessible], BASE_MOBILITY, 'FASTEST');
  assert.equal(ranked[0].route.id, 'known');
  assert.match(ranked[1].route.recommendationReason, /unknown/i);
});

test('CHEAPEST mode ranks verified lower fare ahead of unavailable fare', () => {
  const unavailableFare = makeRoute({
    id: 'unavail',
    fareAmountInr: undefined,
    fareStatus: 'UNAVAILABLE',
    durationMinutes: 15,
  });
  const cheapVerified = makeRoute({
    id: 'cheap',
    fareAmountInr: 20,
    fareStatus: 'VERIFIED',
    durationMinutes: 25,
  });

  const ranked = rankRoutes([unavailableFare, cheapVerified], BASE_MOBILITY, 'CHEAPEST');
  assert.equal(ranked[0].route.id, 'cheap');
  assert.match(ranked[1].route.recommendationReason, /unavailable/i);
});

test('temporary journey overrides enforce stair exclusion without mutating base profile', () => {
  const baseCopy = { ...BASE_MOBILITY };
  const stairRoute = makeRoute({ id: 'stairs', hasKnownStairs: true });
  const rampRoute = makeRoute({ id: 'ramp', hasKnownStairs: false });

  const ranked = rankRoutes([stairRoute, rampRoute], baseCopy, 'BALANCED', [], {
    enabled: true,
    stairPreference: 'NO',
  });

  assert.equal(ranked[0].route.id, 'ramp');
  assert.equal(ranked[1].excluded, true);
  assert.equal(baseCopy.stairPreference, 'YES');
});

test('only CONFIRMED and non-expired community reports penalize matching route steps', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  const routeNearObstacle = makeRoute({
    id: 'near-obstacle',
    durationMinutes: 20,
    steps: [
      {
        id: 's1',
        instruction: 'Walk past east ramp',
        distanceMeters: 200,
        durationSeconds: 180,
        travelMode: 'WALK',
        latitude: 17.4344,
        longitude: 78.5013,
      },
    ],
  });
  const cleanRoute = makeRoute({
    id: 'clean',
    durationMinutes: 23,
    steps: [
      {
        id: 's2',
        instruction: 'Walk along west corridor',
        distanceMeters: 200,
        durationSeconds: 180,
        travelMode: 'WALK',
        latitude: 17.4100,
        longitude: 78.4200,
      },
    ],
  });

  const pendingOnly: AccessibilityReportRecord[] = [
    {
      id: 'rep-pending',
      reporterId: 'u1',
      latitude: 17.4344,
      longitude: 78.5013,
      locationLabel: 'East Ramp',
      issueCategory: 'UNAVAILABLE_RAMP',
      description: 'Pending report',
      verificationStatus: 'PENDING',
      createdAt: '2026-12-18T10:00:00Z',
      expiresAt: '2026-12-20T10:00:00Z',
    },
  ];

  // Pending report must NOT affect ranking
  const withPending = rankRoutes(
    [routeNearObstacle, cleanRoute],
    BASE_MOBILITY,
    'FASTEST',
    pendingOnly,
    undefined,
    now
  );
  assert.equal(withPending[0].route.id, 'near-obstacle');

  // Confirmed & active report MUST penalize routeNearObstacle
  const confirmedReports: AccessibilityReportRecord[] = [
    {
      ...pendingOnly[0],
      id: 'rep-confirmed',
      verificationStatus: 'CONFIRMED',
    },
  ];
  const withConfirmed = rankRoutes(
    [routeNearObstacle, cleanRoute],
    BASE_MOBILITY,
    'FASTEST',
    confirmedReports,
    undefined,
    now
  );
  assert.equal(withConfirmed[0].route.id, 'clean');
  assert.match(withConfirmed[1].route.recommendationReason, /confirmed community obstacle/i);
});

test('decodePolyline decodes Google encoded polyline accurately', () => {
  // Standard Google Routes reference polyline: "_p~iF~ps|U_ulLnnqC_mqNvxq`@"
  const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  assert.equal(pts.length, 3);
  assert.ok(Math.abs(pts[0].latitude - 38.5) < 0.001);
  assert.ok(Math.abs(pts[0].longitude - -120.2) < 0.001);
  assert.ok(Math.abs(pts[2].latitude - 43.252) < 0.001);
  assert.ok(Math.abs(pts[2].longitude - -126.453) < 0.001);
});
