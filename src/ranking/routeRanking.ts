import {
  AccessibilityReportRecord,
  MobilityPreferences,
  RankingMode,
  RouteOption,
  TemporaryJourneyOverrides,
} from '../types/domain';

export interface RankedRouteResult {
  route: RouteOption;
  score: number;
  excluded: boolean;
  exclusionReason?: string;
}

function resolveEffectiveMobility(
  base: MobilityPreferences,
  overrides?: TemporaryJourneyOverrides
): MobilityPreferences {
  if (!overrides?.enabled) return base;
  return {
    ...base,
    walkingDistanceLimitMeters:
      overrides.walkingDistanceLimitMeters ?? base.walkingDistanceLimitMeters,
    stairPreference: overrides.stairPreference ?? base.stairPreference,
    slopePreference: overrides.slopePreference ?? base.slopePreference,
    requiresFrequentRestBreaks:
      overrides.requiresFrequentRestBreaks ?? base.requiresFrequentRestBreaks,
    preferLessWalking: overrides.preferLessWalking ?? base.preferLessWalking,
  };
}

function isConfirmedAndActiveReport(
  report: AccessibilityReportRecord,
  nowMs: number
): boolean {
  if (report.verificationStatus !== 'CONFIRMED') return false;
  const expiresMs = Date.parse(report.expiresAt);
  return Number.isNaN(expiresMs) || expiresMs > nowMs;
}

/**
 * Deterministic, explainable accessibility-aware route ranking engine.
 * Applies strict accessibility exclusions before scoring FASTEST, CHEAPEST, or BALANCED.
 */
export function rankRoutes(
  candidates: RouteOption[],
  mobilityBase: MobilityPreferences,
  mode: RankingMode,
  reports: AccessibilityReportRecord[] = [],
  overrides?: TemporaryJourneyOverrides,
  nowMs: number = Date.now()
): RankedRouteResult[] {
  const safeCandidates = Array.isArray(candidates) ? candidates : [];
  const safeReports = Array.isArray(reports) ? reports : [];
  const mobility = resolveEffectiveMobility(mobilityBase, overrides);
  const confirmedReports = safeReports.filter((r) => isConfirmedAndActiveReport(r, nowMs));
  const requiresStepFree =
    mobility.stairPreference === 'NO' || mobility.mobilityAid === 'WHEELCHAIR';
  const avoidsSlopes =
    mobility.slopePreference === 'NO' || mobility.mobilityAid === 'WHEELCHAIR';

  const evaluated: RankedRouteResult[] = safeCandidates.map((route) => {
    // 1. Strict hard constraints
    if (requiresStepFree && route.hasKnownStairs === true) {
      return {
        route: {
          ...route,
          recommendationReason: 'Excluded: route contains known stairs.',
        },
        score: Number.POSITIVE_INFINITY,
        excluded: true,
        exclusionReason: 'Contains stairs (step-free required)',
      };
    }

    if (avoidsSlopes && route.hasKnownSteepSlopes === true) {
      return {
        route: {
          ...route,
          recommendationReason: 'Excluded: route contains known steep slopes.',
        },
        score: Number.POSITIVE_INFINITY,
        excluded: true,
        exclusionReason: 'Contains steep slopes',
      };
    }

    // 2. Soft penalties & verified community report checks
    const walkExcess = Math.max(
      0,
      route.walkingDistanceMeters - mobility.walkingDistanceLimitMeters
    );
    const walkPenalty =
      (walkExcess / 100) * (mobility.preferLessWalking ? 18 : 10) +
      (mobility.requiresFrequentRestBreaks
        ? (route.walkingDistanceMeters / 200) * 6
        : 0);

    const unknownAccessibilityPenalty =
      route.accessibilityStatus === 'UNKNOWN' ? 12 : 0;

    // Proximity penalty if any CONFIRMED & non-expired report lies within ~150m of a step
    let verifiedReportPenalty = 0;
    for (const step of route.steps) {
      if (step.latitude == null || step.longitude == null) continue;
      for (const rep of confirmedReports) {
        const dLat = Math.abs(step.latitude - rep.latitude);
        const dLng = Math.abs(step.longitude - rep.longitude);
        if (dLat < 0.0014 && dLng < 0.0014) {
          verifiedReportPenalty += 35;
        }
      }
    }

    let baseScore = 0;
    const reasons: string[] = [];

    if (mode === 'FASTEST') {
      baseScore = route.durationMinutes * 3 + walkPenalty + unknownAccessibilityPenalty;
      reasons.push(`Fastest option (${route.durationMinutes} min)`);
    } else if (mode === 'CHEAPEST') {
      const fareScore =
        route.fareStatus === 'UNAVAILABLE'
          ? 200
          : (route.fareAmountInr ?? 0) * 2;
      baseScore =
        fareScore +
        route.durationMinutes * 0.5 +
        walkPenalty * 0.6 +
        unknownAccessibilityPenalty;
      if (route.fareStatus === 'UNAVAILABLE') {
        reasons.push('Fare data unavailable — ranked cautiously');
      } else {
        reasons.push(
          `${route.fareStatus === 'APPROXIMATE' ? 'Est.' : 'Verified'} fare ₹${route.fareAmountInr}`
        );
      }
    } else {
      // BALANCED
      const fareFactor =
        route.fareStatus === 'UNAVAILABLE' ? 25 : (route.fareAmountInr ?? 0) * 0.8;
      baseScore =
        route.durationMinutes * 1.5 +
        route.transfers * 12 +
        fareFactor +
        walkPenalty +
        unknownAccessibilityPenalty;
      reasons.push('Balanced time, walking, and transfers');
    }

    if (route.accessibilityStatus === 'ACCESSIBLE') {
      reasons.push('matches step-free & mobility needs');
    } else if (route.accessibilityStatus === 'UNKNOWN') {
      reasons.push('accessibility data unknown (check surroundings)');
    }

    if (walkExcess > 0) {
      reasons.push(
        `exceeds preferred ${mobility.walkingDistanceLimitMeters}m walk limit`
      );
    }

    if (verifiedReportPenalty > 0) {
      reasons.push('penalized due to confirmed community obstacle report');
    }

    return {
      route: {
        ...route,
        recommendationReason: reasons.join(' • '),
      },
      score: baseScore + verifiedReportPenalty,
      excluded: false,
    };
  });

  // Sort eligible routes first by ascending score, then excluded routes
  return evaluated.sort((a, b) => {
    if (a.excluded !== b.excluded) return a.excluded ? 1 : -1;
    return a.score - b.score;
  });
}
