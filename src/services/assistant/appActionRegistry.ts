import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import {
  AccessibilityReportRecord,
  ActiveNavigationState,
  FullUserProfile,
  InterfacePreferences,
  MobilityPreferences,
  PlaceCandidate,
  RankingMode,
  RouteOption,
  TransportMode,
} from '../../types/domain';
import {
  getCurrentCoordinatesOnDevice,
  getMappingProvider,
  recordPlannedJourneyInAws,
} from '../mapping/mappingProvider';
import { fetchRichPlaceDetails } from '../places/placeDetailsService';
import { fetchWeatherForLocation } from '../weather/weatherService';
import { rankRoutes, RankedRouteResult } from '../../ranking/routeRanking';
import { getSpeechLocale } from '../../i18n';
import type { JourneyDraft } from '../../context/AppContext';

export const APP_ACTION_TYPES = [
  'NONE',
  // App navigation
  'OPEN_HOME',
  'OPEN_PLANNER',
  'OPEN_ASSISTANT',
  'OPEN_PROFILE',
  'OPEN_REPORTS',
  'OPEN_ROUTES',
  // Places
  'SEARCH_DESTINATION',
  'SEARCH_NEARBY',
  'GET_PLACE_DETAILS',
  'FIND_CLOSEST_SEARCH_RESULT',
  'SELECT_SEARCH_RESULT',
  // Route planning
  'PLAN_ROUTE',
  'EXPLAIN_ROUTES',
  'SELECT_ROUTE',
  // Navigation
  'START_NAVIGATION',
  'PAUSE_NAVIGATION',
  'RESUME_NAVIGATION',
  'END_NAVIGATION',
  'NAVIGATION_STATUS',
  'NEXT_MANEUVER',
  'REPEAT_LAST_INSTRUCTION',
  'REROUTE_FROM_GPS',
  'CHANGE_DESTINATION',
  'ADD_STOP',
  'REMOVE_STOP',
  'REORDER_STOPS',
  // Accessibility & profile
  'GET_MOBILITY_PREFERENCES',
  'UPDATE_MOBILITY_PREFERENCES',
  'UPDATE_INTERFACE_PREFERENCES',
  // Reports
  'LIST_REPORTS',
  'CREATE_REPORT',
  'UPDATE_REPORT',
] as const;

export type AppActionType = (typeof APP_ACTION_TYPES)[number];

export interface AppActionPayload {
  type: AppActionType;
  requiresConfirmation?: boolean;
  destinationQuery?: string;
  originText?: string;
  stopQuery?: string;
  stopIndex?: number;
  placeIndex?: number;
  referencePoint?: 'HOME' | 'GPS';
  fromIndex?: number;
  toIndex?: number;
  routeIndex?: number;
  routeId?: string;
  transportMode?: TransportMode;
  rankingMode?: RankingMode;
  preferLessWalking?: boolean;
  avoidStairs?: boolean;
  avoidSteepSlopes?: boolean;
  walkingDistanceLimitMeters?: number;
  preferredLanguage?: 'EN' | 'HI' | 'TE';
  speechSpeed?: number;
  audioAlerts?: boolean;
  visualAlerts?: boolean;
  vibrationEnabled?: boolean;
  voiceGuidance?: boolean;
  reportId?: string;
  issueCategory?: AccessibilityReportRecord['issueCategory'];
  reportDescription?: string;
}

export interface AppActionContextBridge {
  profile: FullUserProfile;
  journeyDraft: JourneyDraft;
  navigationState: ActiveNavigationState;
  latestComputedRoutes: RouteOption[];
  lastSearchResults: PlaceCandidate[];
  reports: AccessibilityReportRecord[];
  updateJourneyDraft: (patch: Partial<JourneyDraft>) => void;
  setLatestComputedRoutes: (routes: RouteOption[]) => void;
  setLastSearchResults: (places: PlaceCandidate[]) => void;
  selectRouteForNavigation: (route: RouteOption) => Promise<void>;
  pauseNavigation: () => void;
  resumeNavigation: () => void;
  clearNavigationState: () => void;
  addWaypoint: (stop: PlaceCandidate) => void;
  removeWaypoint: (stopIdOrIndex: string | number) => void;
  reorderWaypoints: (fromIndex: number, toIndex: number) => void;
  updateMobilityDraft: (patch: Partial<MobilityPreferences>) => void;
  updateInterfaceDraft: (patch: Partial<InterfacePreferences>) => void;
  updatePersonalDraft?: (patch: { preferredLanguage?: 'EN' | 'HI' | 'TE' }) => void;
  saveProfileChanges: () => Promise<void>;
  addAccessibilityReport: (
    report: Omit<
      AccessibilityReportRecord,
      'id' | 'reporterId' | 'createdAt' | 'expiresAt' | 'verificationStatus'
    >
  ) => Promise<void>;
  updateAccessibilityReport: (
    reportId: string,
    patch: Partial<Pick<AccessibilityReportRecord, 'description' | 'issueCategory' | 'verificationStatus'>>
  ) => Promise<boolean>;
}

export interface AppActionExecutionResult {
  type: AppActionType;
  ok: boolean;
  summary: string;
  places?: PlaceCandidate[];
  rankedRoutes?: RankedRouteResult[];
  selectedRoute?: RouteOption;
  requiresUserConfirmation?: boolean;
}

async function computeAndRankFromDraft(
  bridge: AppActionContextBridge,
  overrides: {
    originLabel: string;
    originLat?: number;
    originLng?: number;
    destination: PlaceCandidate;
    transportMode: TransportMode;
    rankingMode: RankingMode;
    avoidStairs?: boolean;
    avoidSteepSlopes?: boolean;
    preferLessWalking?: boolean;
  }
): Promise<{
  ranked: RankedRouteResult[];
  notice?: string;
}> {
  const provider = getMappingProvider();
  const res = await provider.computeRoutes({
    originText: overrides.originLabel,
    destinationText: overrides.destination.label,
    originLat: overrides.originLat,
    originLng: overrides.originLng,
    destinationLat: overrides.destination.latitude,
    destinationLng: overrides.destination.longitude,
    transportMode: overrides.transportMode,
    preferLessWalking:
      overrides.preferLessWalking ?? bridge.profile.mobility.preferLessWalking,
  });

  bridge.setLatestComputedRoutes(res.routes);
  const ranked = rankRoutes(
    res.routes,
    bridge.profile.mobility,
    overrides.rankingMode,
    bridge.reports,
    {
      enabled: Boolean(
        overrides.avoidStairs ||
          overrides.avoidSteepSlopes ||
          overrides.preferLessWalking != null
      ),
      stairPreference: overrides.avoidStairs ? 'NO' : undefined,
      slopePreference: overrides.avoidSteepSlopes ? 'NO' : undefined,
      preferLessWalking: overrides.preferLessWalking,
    }
  );
  return { ranked, notice: res.notice };
}

/**
 * Central validated AppActionRegistry: executes real application functions
 * for navigation, places, routing, active guidance, accessibility profile, and reports.
 */
export async function executeAppAction(
  action: AppActionPayload,
  bridge: AppActionContextBridge
): Promise<AppActionExecutionResult> {
  switch (action.type) {
    case 'NONE':
      return { type: action.type, ok: true, summary: 'No app action required.' };

    // ─── Application Screen Navigation ──────────────────────────────────────
    case 'OPEN_HOME':
      router.push('/(tabs)');
      return { type: action.type, ok: true, summary: 'Opened Home map.' };
    case 'OPEN_PLANNER':
      router.push('/journey/planner');
      return { type: action.type, ok: true, summary: 'Opened Journey Planner.' };
    case 'OPEN_ASSISTANT':
      router.push('/(tabs)/assistant');
      return { type: action.type, ok: true, summary: 'Opened Margdarshan Assistant.' };
    case 'OPEN_PROFILE':
      router.push('/(tabs)/profile');
      return { type: action.type, ok: true, summary: 'Opened Profile & Preferences.' };
    case 'OPEN_REPORTS':
      router.push('/(tabs)/reports');
      return { type: action.type, ok: true, summary: 'Opened Accessibility Reports.' };
    case 'OPEN_ROUTES':
      router.push('/journey/routes');
      return { type: action.type, ok: true, summary: 'Opened Route Comparison.' };

    // ─── Places ─────────────────────────────────────────────────────────────
    case 'SEARCH_DESTINATION':
    case 'SEARCH_NEARBY': {
      const q = (action.destinationQuery || action.stopQuery || '').trim();
      if (!q) {
        return {
          type: action.type,
          ok: false,
          summary: 'Please specify a place or category to search.',
        };
      }
      const res = await getMappingProvider().searchPlaces(q);
      if (res.places.length === 0) {
        return {
          type: action.type,
          ok: false,
          summary: `No matching places found for "${q}".`,
        };
      }
      const gps = await getCurrentCoordinatesOnDevice(false);
      const refCoord = gps ?? { latitude: 17.385, longitude: 78.4867 };
      const toRad = (d: number) => (d * Math.PI) / 180;
      const calcMeters = (p: PlaceCandidate) => {
        if (typeof p.distanceMeters === 'number') return p.distanceMeters;
        const R = 6371000;
        const dLat = toRad(p.latitude - refCoord.latitude);
        const dLng = toRad(p.longitude - refCoord.longitude);
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRad(refCoord.latitude)) *
            Math.cos(toRad(p.latitude)) *
            Math.sin(dLng / 2) ** 2;
        return Math.round(2 * R * Math.asin(Math.sqrt(a)));
      };
      const formatDist = (m: number) =>
        m < 1000 ? `${m} m away` : `${(m / 1000).toFixed(1)} km away`;

      const sortedByDist = res.places
        .map((place) => ({ place, meters: calcMeters(place) }))
        .sort((a, b) => a.meters - b.meters);

      const topPlaces = sortedByDist.map((s) => s.place);
      bridge.setLastSearchResults(topPlaces);

      if (action.type === 'SEARCH_DESTINATION') {
        bridge.updateJourneyDraft({
          destination: topPlaces[0],
          destinationQuery: topPlaces[0].label,
        });
      }

      const conciseList = sortedByDist
        .slice(0, 2)
        .map((item) => `${item.place.label} (${formatDist(item.meters)})`)
        .join(' and ');

      return {
        type: action.type,
        ok: true,
        places: topPlaces.slice(0, 8),
        summary:
          action.type === 'SEARCH_NEARBY'
            ? `Nearby: ${conciseList}. Say "add it to my route" to add a stop.`
            : `Found ${conciseList}.`,
      };
    }

    case 'FIND_CLOSEST_SEARCH_RESULT': {
      const candidates = bridge.lastSearchResults;
      if (candidates.length === 0) {
        return {
          type: action.type,
          ok: false,
          summary: 'No recent search results are in memory yet. Ask me to find a place first.',
        };
      }
      const home = bridge.profile.personal.homeAddress;
      const useHome =
        action.referencePoint === 'HOME' &&
        home?.latitude != null &&
        home?.longitude != null;
      const refCoord = useHome
        ? { latitude: home!.latitude!, longitude: home!.longitude! }
        : (await getCurrentCoordinatesOnDevice(false)) ?? {
            latitude: 17.385,
            longitude: 78.4867,
          };
      const refLabel = useHome ? 'your home' : 'your current location';
      const toRad = (d: number) => (d * Math.PI) / 180;
      const calcDistKm = (p: PlaceCandidate) => {
        const R = 6371;
        const dLat = toRad(p.latitude - refCoord.latitude);
        const dLng = toRad(p.longitude - refCoord.longitude);
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRad(refCoord.latitude)) *
            Math.cos(toRad(p.latitude)) *
            Math.sin(dLng / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(a));
      };
      const sorted = candidates
        .map((place) => ({ place, km: calcDistKm(place) }))
        .sort((a, b) => a.km - b.km);
      const closest = sorted[0];
      bridge.updateJourneyDraft({
        destination: closest.place,
        destinationQuery: closest.place.label,
      });
      const topSummary = sorted
        .slice(0, 3)
        .map((item, idx) => `${idx + 1}. ${item.place.label} (${item.km.toFixed(1)} km)`)
        .join('; ');
      return {
        type: action.type,
        ok: true,
        places: sorted.map((s) => s.place),
        summary: `Closest to ${refLabel} is ${closest.place.label} at ${closest.km.toFixed(1)} km (${closest.place.address}). Top distances: ${topSummary}.`,
      };
    }

    case 'SELECT_SEARCH_RESULT': {
      const idx = action.placeIndex ?? 0;
      const chosen = bridge.lastSearchResults[idx];
      if (!chosen) {
        return {
          type: action.type,
          ok: false,
          summary: 'That search option is not available.',
        };
      }
      bridge.updateJourneyDraft({
        destination: chosen,
        destinationQuery: chosen.label,
      });
      return {
        type: action.type,
        ok: true,
        places: [chosen],
        summary: `Selected ${chosen.label} (${chosen.address}).`,
      };
    }

    case 'GET_PLACE_DETAILS': {
      const target =
        bridge.journeyDraft.destination ||
        (action.destinationQuery
          ? (await getMappingProvider().searchPlaces(action.destinationQuery)).places[0]
          : undefined);
      if (!target) {
        return {
          type: action.type,
          ok: false,
          summary: 'No destination selected to inspect.',
        };
      }
      const [details, weather] = await Promise.all([
        fetchRichPlaceDetails(target),
        fetchWeatherForLocation(target.latitude, target.longitude),
      ]);
      const parts = [target.label, target.address];
      if (weather) parts.push(`Weather: ${weather.temperatureC}°C, ${weather.condition}`);
      if (details.wheelchair) parts.push(`Wheelchair: ${details.wheelchair}`);
      if (details.openingHours) parts.push(`Hours: ${details.openingHours}`);
      return {
        type: action.type,
        ok: true,
        places: [target],
        summary: parts.join(' • '),
      };
    }

    // ─── Route Planning ─────────────────────────────────────────────────────
    case 'PLAN_ROUTE':
    case 'CHANGE_DESTINATION': {
      const query = (action.destinationQuery || bridge.journeyDraft.destinationQuery || '').trim();
      let dest = bridge.journeyDraft.destination;
      if (query && (!dest || dest.label.toLowerCase() !== query.toLowerCase())) {
        const searchRes = await getMappingProvider().searchPlaces(query);
        dest = searchRes.places[0];
      }
      if (!dest) {
        return {
          type: action.type,
          ok: false,
          summary: query
            ? `Could not find "${query}". Please clarify the destination.`
            : 'Please tell me which destination you want to go to.',
        };
      }

      const gps = await getCurrentCoordinatesOnDevice(false);
      const originLabel = action.originText || bridge.journeyDraft.originLabel || 'Current Location';
      const originLat =
        originLabel.toLowerCase() === 'current location'
          ? gps?.latitude ?? bridge.journeyDraft.originLat
          : bridge.journeyDraft.originLat;
      const originLng =
        originLabel.toLowerCase() === 'current location'
          ? gps?.longitude ?? bridge.journeyDraft.originLng
          : bridge.journeyDraft.originLng;
      const transportMode = action.transportMode ?? bridge.journeyDraft.transportMode;
      const rankingMode = action.rankingMode ?? bridge.journeyDraft.rankingMode;

      bridge.updateJourneyDraft({
        originLabel,
        originLat,
        originLng,
        destination: dest,
        destinationQuery: dest.label,
        transportMode,
        rankingMode,
        overrides: {
          enabled: Boolean(
            action.avoidStairs || action.avoidSteepSlopes || action.preferLessWalking != null
          ),
          stairPreference: action.avoidStairs ? 'NO' : undefined,
          slopePreference: action.avoidSteepSlopes ? 'NO' : undefined,
          preferLessWalking: action.preferLessWalking,
        },
      });

      const { ranked } = await computeAndRankFromDraft(bridge, {
        originLabel,
        originLat,
        originLng,
        destination: dest,
        transportMode,
        rankingMode,
        avoidStairs: action.avoidStairs,
        avoidSteepSlopes: action.avoidSteepSlopes,
        preferLessWalking: action.preferLessWalking,
      });

      const best = ranked.find((r) => !r.excluded)?.route ?? ranked[0]?.route;
      if (!best) {
        return {
          type: action.type,
          ok: false,
          summary: `No routes could be calculated to ${dest.label}.`,
        };
      }

      bridge.updateJourneyDraft({ selectedRoute: best });
      return {
        type: action.type,
        ok: true,
        rankedRoutes: ranked,
        selectedRoute: best,
        summary: `Calculated ${ranked.length} ${rankingMode.toLowerCase()} route(s) to ${dest.label}. Top option: ${best.summary} (${best.durationMinutes} min, ${best.totalDistanceMeters}m, ${best.walkingDistanceMeters}m walking).`,
      };
    }

    case 'EXPLAIN_ROUTES': {
      if (bridge.latestComputedRoutes.length === 0) {
        return {
          type: action.type,
          ok: false,
          summary: 'No routes have been calculated yet. Tell me a destination first.',
        };
      }
      const lines = bridge.latestComputedRoutes
        .slice(0, 3)
        .map(
          (r, i) =>
            `Option ${i + 1}: ${r.summary}, ${r.durationMinutes} min, ${r.walkingDistanceMeters}m walking, accessibility ${r.accessibilityStatus}.`
        );
      return {
        type: action.type,
        ok: true,
        summary: lines.join(' '),
      };
    }

    case 'SELECT_ROUTE': {
      const idx = action.routeIndex ?? 0;
      const chosen =
        (action.routeId
          ? bridge.latestComputedRoutes.find((r) => r.id === action.routeId)
          : undefined) ??
        bridge.latestComputedRoutes[idx] ??
        bridge.journeyDraft.selectedRoute;
      if (!chosen) {
        return {
          type: action.type,
          ok: false,
          summary: 'No computed route is available to select.',
        };
      }
      bridge.updateJourneyDraft({ selectedRoute: chosen });
      return {
        type: action.type,
        ok: true,
        selectedRoute: chosen,
        summary: `Selected route: ${chosen.summary} (${chosen.durationMinutes} min).`,
      };
    }

    // ─── Navigation Control ─────────────────────────────────────────────────
    case 'START_NAVIGATION': {
      let route =
        bridge.journeyDraft.selectedRoute ?? bridge.latestComputedRoutes[0];
      if (!route) {
        const fallbackDest =
          bridge.journeyDraft.destination ?? bridge.lastSearchResults[0];
        if (fallbackDest) {
          const gps = await getCurrentCoordinatesOnDevice(false);
          const { ranked } = await computeAndRankFromDraft(bridge, {
            originLabel: bridge.journeyDraft.originLabel || 'Current Location',
            originLat: gps?.latitude ?? bridge.journeyDraft.originLat,
            originLng: gps?.longitude ?? bridge.journeyDraft.originLng,
            destination: fallbackDest,
            transportMode: bridge.journeyDraft.transportMode,
            rankingMode: bridge.journeyDraft.rankingMode,
          });
          route = ranked.find((r) => !r.excluded)?.route ?? ranked[0]?.route;
        }
      }
      if (!route) {
        return {
          type: action.type,
          ok: false,
          summary: 'No route is selected yet. Ask me to find a route to a destination first.',
        };
      }
      await bridge.selectRouteForNavigation(route);
      void recordPlannedJourneyInAws({
        originLabel: bridge.journeyDraft.originLabel,
        originLat: bridge.journeyDraft.originLat,
        originLng: bridge.journeyDraft.originLng,
        destinationLabel: bridge.journeyDraft.destination?.label || route.summary,
        destinationLat: bridge.journeyDraft.destination?.latitude,
        destinationLng: bridge.journeyDraft.destination?.longitude,
        transportMode: bridge.journeyDraft.transportMode,
        rankingMode: bridge.journeyDraft.rankingMode,
        selectedRoute: route,
      });
      router.push('/journey/navigate');
      return {
        type: action.type,
        ok: true,
        selectedRoute: route,
        summary: `Starting live navigation. ${route.steps[0]?.instruction ?? route.summary}`,
      };
    }

    case 'PAUSE_NAVIGATION':
      if (!bridge.navigationState.isNavigating) {
        return { type: action.type, ok: false, summary: 'No navigation is currently active.' };
      }
      bridge.pauseNavigation();
      Speech.stop();
      return { type: action.type, ok: true, summary: 'Navigation paused.' };

    case 'RESUME_NAVIGATION':
      if (!bridge.navigationState.isNavigating) {
        return { type: action.type, ok: false, summary: 'No navigation is currently active.' };
      }
      bridge.resumeNavigation();
      return {
        type: action.type,
        ok: true,
        summary: `Resuming navigation. ${bridge.navigationState.currentInstruction ?? ''}`.trim(),
      };

    case 'END_NAVIGATION':
      bridge.clearNavigationState();
      Speech.stop();
      router.replace('/(tabs)');
      return { type: action.type, ok: true, summary: 'Navigation ended.' };

    case 'NAVIGATION_STATUS': {
      const nav = bridge.navigationState;
      if (!nav.isNavigating) {
        return { type: action.type, ok: true, summary: 'No active navigation right now.' };
      }
      return {
        type: action.type,
        ok: true,
        summary: `${nav.isPaused ? 'Paused' : 'Active'} navigation: step ${nav.stepIndex + 1} of ${nav.totalSteps}, ${nav.remainingMeters} meters remaining (~${nav.remainingMinutes} min, ETA ${nav.arrivalText ?? 'unavailable'}). Current instruction: ${nav.currentInstruction ?? 'follow route'}.`,
      };
    }

    case 'NEXT_MANEUVER': {
      const route = bridge.journeyDraft.selectedRoute;
      const nextStep = route?.steps[bridge.navigationState.stepIndex + 1];
      if (!nextStep) {
        return {
          type: action.type,
          ok: true,
          summary: bridge.navigationState.currentInstruction || 'You are on the final step.',
        };
      }
      return {
        type: action.type,
        ok: true,
        summary: `Next maneuver: ${nextStep.instruction}`,
      };
    }

    case 'REPEAT_LAST_INSTRUCTION': {
      const instr =
        bridge.navigationState.lastSpokenInstruction ||
        bridge.navigationState.currentInstruction;
      if (!instr) {
        return { type: action.type, ok: false, summary: 'No navigation instruction has been spoken yet.' };
      }
      Speech.stop();
      Speech.speak(instr, {
        language: getSpeechLocale(bridge.profile.personal.preferredLanguage),
        rate: bridge.profile.interfacePrefs.speechSpeed,
      });
      return { type: action.type, ok: true, summary: instr };
    }

    case 'REROUTE_FROM_GPS': {
      const dest = bridge.journeyDraft.destination;
      if (!dest) {
        return { type: action.type, ok: false, summary: 'No destination set to reroute to.' };
      }
      const gps = await getCurrentCoordinatesOnDevice(true);
      if (!gps) {
        return { type: action.type, ok: false, summary: 'Current GPS location is unavailable.' };
      }
      const { ranked } = await computeAndRankFromDraft(bridge, {
        originLabel: 'Current Location',
        originLat: gps.latitude,
        originLng: gps.longitude,
        destination: dest,
        transportMode: bridge.journeyDraft.transportMode,
        rankingMode: bridge.journeyDraft.rankingMode,
      });
      const best = ranked.find((r) => !r.excluded)?.route ?? ranked[0]?.route;
      if (!best) {
        return { type: action.type, ok: false, summary: 'Unable to recalculate route from GPS.' };
      }
      await bridge.selectRouteForNavigation(best);
      return {
        type: action.type,
        ok: true,
        selectedRoute: best,
        summary: `Rerouted from your current GPS location. ${best.durationMinutes} min remaining (${best.totalDistanceMeters}m).`,
      };
    }

    case 'ADD_STOP': {
      const rawStopQ = (action.stopQuery || action.destinationQuery || '').trim();
      const isPronounRef =
        !rawStopQ ||
        /^(it|that|this|one|first|second|third)$/i.test(rawStopQ);
      let stop: PlaceCandidate | undefined;
      if (action.placeIndex != null || isPronounRef) {
        stop = bridge.lastSearchResults[action.placeIndex ?? 0];
      }
      if (!stop && rawStopQ && !isPronounRef) {
        const searchRes = await getMappingProvider().searchPlaces(rawStopQ);
        stop = searchRes.places[0];
      }
      if (!stop) {
        return {
          type: action.type,
          ok: false,
          summary: rawStopQ
            ? `Could not find stop "${rawStopQ}".`
            : 'Ask me to find a stop first, or tell me the stop name.',
        };
      }
      bridge.addWaypoint(stop);

      // Recalculate remaining journey through the new stop if a destination exists
      const dest = bridge.journeyDraft.destination;
      if (dest) {
        const gps = await getCurrentCoordinatesOnDevice(false);
        const startLat = gps?.latitude ?? bridge.journeyDraft.originLat ?? stop.latitude;
        const startLng = gps?.longitude ?? bridge.journeyDraft.originLng ?? stop.longitude;
        const leg1 = await getMappingProvider().computeRoutes({
          originText: 'Current Location',
          destinationText: stop.label,
          originLat: startLat,
          originLng: startLng,
          destinationLat: stop.latitude,
          destinationLng: stop.longitude,
          transportMode: bridge.journeyDraft.transportMode,
          preferLessWalking: bridge.profile.mobility.preferLessWalking,
        });
        const leg2 = await getMappingProvider().computeRoutes({
          originText: stop.label,
          destinationText: dest.label,
          originLat: stop.latitude,
          originLng: stop.longitude,
          destinationLat: dest.latitude,
          destinationLng: dest.longitude,
          transportMode: bridge.journeyDraft.transportMode,
          preferLessWalking: bridge.profile.mobility.preferLessWalking,
        });
        const r1 = leg1.routes[0];
        const r2 = leg2.routes[0];
        if (r1 && r2) {
          const combined: RouteOption = {
            ...r1,
            id: `multi-${Date.now()}`,
            summary: `Via ${stop.label} to ${dest.label}`,
            durationMinutes: r1.durationMinutes + r2.durationMinutes,
            totalDistanceMeters: r1.totalDistanceMeters + r2.totalDistanceMeters,
            walkingDistanceMeters: r1.walkingDistanceMeters + r2.walkingDistanceMeters,
            steps: [...r1.steps, ...r2.steps],
            polylinePoints: [
              ...(r1.polylinePoints ?? []),
              ...(r2.polylinePoints ?? []),
            ],
          };
          bridge.setLatestComputedRoutes([combined]);
          if (bridge.navigationState.isNavigating) {
            await bridge.selectRouteForNavigation(combined);
          } else {
            bridge.updateJourneyDraft({ selectedRoute: combined });
          }
          return {
            type: action.type,
            ok: true,
            selectedRoute: combined,
            summary: `Added stop "${stop.label}" and updated your route to ${dest.label} (${combined.durationMinutes} min total, ${combined.totalDistanceMeters}m).`,
          };
        }
      }

      return {
        type: action.type,
        ok: true,
        places: [stop],
        summary: `Added stop: ${stop.label}.`,
      };
    }

    case 'REMOVE_STOP': {
      const target = action.stopQuery ?? action.stopIndex ?? 0;
      bridge.removeWaypoint(target);
      return {
        type: action.type,
        ok: true,
        summary: 'Removed stop from your journey.',
      };
    }

    case 'REORDER_STOPS': {
      if (action.fromIndex == null || action.toIndex == null) {
        return { type: action.type, ok: false, summary: 'Specify which stop positions to swap.' };
      }
      bridge.reorderWaypoints(action.fromIndex, action.toIndex);
      return {
        type: action.type,
        ok: true,
        summary: `Moved stop ${action.fromIndex + 1} to position ${action.toIndex + 1}.`,
      };
    }

    // ─── Accessibility & Profile ────────────────────────────────────────────
    case 'GET_MOBILITY_PREFERENCES': {
      const m = bridge.profile.mobility;
      return {
        type: action.type,
        ok: true,
        summary: `Walking limit ${m.walkingDistanceLimitMeters}m, stairs: ${m.stairPreference}, slopes: ${m.slopePreference}, mobility aid: ${m.mobilityAid}, prefer less walking: ${m.preferLessWalking ? 'yes' : 'no'}.`,
      };
    }

    case 'UPDATE_MOBILITY_PREFERENCES': {
      const patch: Partial<MobilityPreferences> = {};
      if (action.walkingDistanceLimitMeters != null) {
        const buckets: MobilityPreferences['walkingDistanceLimitMeters'][] = [
          100, 300, 500, 1000, 2000,
        ];
        const target = action.walkingDistanceLimitMeters;
        patch.walkingDistanceLimitMeters = buckets.reduce((best, cur) =>
          Math.abs(cur - target) < Math.abs(best - target) ? cur : best
        );
      }
      if (action.avoidStairs != null) {
        patch.stairPreference = action.avoidStairs ? 'NO' : 'YES';
      }
      if (action.avoidSteepSlopes != null) {
        patch.slopePreference = action.avoidSteepSlopes ? 'NO' : 'YES';
      }
      if (action.preferLessWalking != null) {
        patch.preferLessWalking = action.preferLessWalking;
      }
      bridge.updateMobilityDraft(patch);
      await bridge.saveProfileChanges();
      return {
        type: action.type,
        ok: true,
        summary: 'Updated and saved your mobility preferences.',
      };
    }

    case 'UPDATE_INTERFACE_PREFERENCES': {
      const patch: Partial<InterfacePreferences> = {};
      if (action.speechSpeed != null) {
        patch.speechSpeed = Math.min(1.5, Math.max(0.6, action.speechSpeed));
      }
      if (action.audioAlerts != null) patch.audioAlerts = action.audioAlerts;
      if (action.visualAlerts != null) patch.visualAlerts = action.visualAlerts;
      if (action.vibrationEnabled != null) patch.vibrationEnabled = action.vibrationEnabled;
      if (action.voiceGuidance != null) patch.voiceGuidance = action.voiceGuidance;
      bridge.updateInterfaceDraft(patch);
      if (action.preferredLanguage) {
        bridge.updatePersonalDraft?.({ preferredLanguage: action.preferredLanguage });
      } else {
        await bridge.saveProfileChanges();
      }
      return {
        type: action.type,
        ok: true,
        summary: action.preferredLanguage
          ? action.preferredLanguage === 'HI'
            ? 'भाषा हिन्दी में बदल दी गई है।'
            : action.preferredLanguage === 'TE'
              ? 'భాష తెలుగులోకి మార్చబడింది.'
              : 'Language switched to English.'
          : 'Updated your guidance and interface preferences.',
      };
    }

    // ─── Community Accessibility Reports ────────────────────────────────────
    case 'LIST_REPORTS': {
      const active = bridge.reports.filter(
        (r) => r.verificationStatus !== 'RESOLVED' && r.verificationStatus !== 'EXPIRED'
      );
      if (active.length === 0) {
        return { type: action.type, ok: true, summary: 'No active accessibility reports nearby.' };
      }
      const preview = active
        .slice(0, 3)
        .map((r) => `${r.locationLabel}: ${r.issueCategory.replace(/_/g, ' ').toLowerCase()}`)
        .join('; ');
      return {
        type: action.type,
        ok: true,
        summary: `${active.length} active report(s): ${preview}.`,
      };
    }

    case 'CREATE_REPORT': {
      if (action.requiresConfirmation !== false) {
        return {
          type: action.type,
          ok: true,
          requiresUserConfirmation: true,
          summary: `Ready to submit report at "${action.destinationQuery || 'current location'}" (${action.issueCategory ?? 'OTHER'}). Please confirm to publish.`,
        };
      }
      const gps = await getCurrentCoordinatesOnDevice(false);
      await bridge.addAccessibilityReport({
        latitude: gps?.latitude ?? 17.385,
        longitude: gps?.longitude ?? 78.4867,
        locationLabel: action.destinationQuery || 'Current Location',
        issueCategory: action.issueCategory ?? 'OTHER',
        description: action.reportDescription || 'Reported via Margdarshan voice assistant.',
      });
      return {
        type: action.type,
        ok: true,
        summary: 'Accessibility report submitted.',
      };
    }

    case 'UPDATE_REPORT': {
      if (!action.reportId) {
        return { type: action.type, ok: false, summary: 'Specify which report ID to update.' };
      }
      const updated = await bridge.updateAccessibilityReport(action.reportId, {
        ...(action.reportDescription ? { description: action.reportDescription } : {}),
        ...(action.issueCategory ? { issueCategory: action.issueCategory } : {}),
      });
      return {
        type: action.type,
        ok: updated,
        summary: updated
          ? 'Accessibility report updated.'
          : 'You can only update reports you created.',
      };
    }

    default:
      return { type: action.type, ok: false, summary: 'Unsupported action.' };
  }
}
