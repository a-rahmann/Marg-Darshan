import {
  ActiveNavigationState,
  FullUserProfile,
  LanguageCode,
  MobilityPreferences,
  PlaceCandidate,
  RankingMode,
  RouteOption,
  TemporaryJourneyOverrides,
  TransportMode,
  WeatherSummary,
} from '../../types/domain';

export const MAX_ASSISTANT_MESSAGE_CHARS = 1000;
export const MAX_ASSISTANT_HISTORY_TURNS = 8;
export const MAX_ASSISTANT_HISTORY_CHARS = 600;

export const ALLOWED_ASSISTANT_ACTIONS = [
  'NONE',
  'SEARCH_DESTINATION',
  'PLAN_ROUTE',
  'EXPLAIN_ROUTES',
  'REPEAT_LAST_INSTRUCTION',
  'NAVIGATION_STATUS',
] as const;

export type AssistantActionType = (typeof ALLOWED_ASSISTANT_ACTIONS)[number];

export interface ValidatedAssistantAction {
  type: AssistantActionType;
  requiresConfirmation: boolean;
  destinationQuery?: string;
  originText?: string;
  transportMode?: TransportMode;
  rankingMode?: RankingMode;
  preferLessWalking?: boolean;
  avoidStairs?: boolean;
  avoidSteepSlopes?: boolean;
}

export interface AssistantChatTurn {
  id: string;
  sender: 'USER' | 'ASSISTANT';
  text: string;
}

export interface AssistantJourneySnapshot {
  originLabel: string;
  destinationQuery: string;
  destination?: PlaceCandidate;
  transportMode: TransportMode;
  rankingMode: RankingMode;
  overrides: TemporaryJourneyOverrides;
  selectedRoute?: RouteOption;
}

export interface AssistantResponseOutcome {
  reply: string;
  source: 'BEDROCK_CONVERSE' | 'OFFLINE_FALLBACK';
  backendStatus: string;
  notice?: string;
  action: ValidatedAssistantAction;
}

export interface AskAssistantBackendResult {
  status: string;
  reply: string;
  suggestedActionJson?: unknown;
}

export type AskAssistantCaller = (params: {
  message: string;
  conversationHistoryJson: string;
  activeJourneyJson: string;
  language: string;
}) => Promise<AskAssistantBackendResult>;

const DEFAULT_ACTION: ValidatedAssistantAction = {
  type: 'NONE',
  requiresConfirmation: false,
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

function trimString(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

/**
 * Validates model- or network-returned actions against an explicit allowlist.
 * Unknown types (e.g., shell commands, payments, account actions) default to NONE.
 */
export function parseAndValidateAssistantAction(
  raw: unknown
): ValidatedAssistantAction {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return { ...DEFAULT_ACTION };
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return { ...DEFAULT_ACTION };
    }
  }

  if (!isPlainObject(obj)) {
    return { ...DEFAULT_ACTION };
  }

  const rawType = typeof obj.type === 'string' ? obj.type : obj.actionType;
  if (
    typeof rawType !== 'string' ||
    !(ALLOWED_ASSISTANT_ACTIONS as readonly string[]).includes(rawType)
  ) {
    return { ...DEFAULT_ACTION };
  }
  const type = rawType as AssistantActionType;

  const destinationQuery = trimString(obj.destinationQuery, 120);
  const originText = trimString(obj.originText, 120);
  const transportMode =
    obj.transportMode === 'DRIVE' ||
    obj.transportMode === 'TRANSIT' ||
    obj.transportMode === 'WALK' ||
    obj.transportMode === 'MULTIMODAL'
      ? obj.transportMode
      : undefined;
  const rankingMode =
    obj.rankingMode === 'FASTEST' ||
    obj.rankingMode === 'CHEAPEST' ||
    obj.rankingMode === 'BALANCED'
      ? obj.rankingMode
      : undefined;
  const preferLessWalking =
    typeof obj.preferLessWalking === 'boolean' ? obj.preferLessWalking : undefined;
  const avoidStairs =
    typeof obj.avoidStairs === 'boolean' ? obj.avoidStairs : undefined;
  const avoidSteepSlopes =
    typeof obj.avoidSteepSlopes === 'boolean' ? obj.avoidSteepSlopes : undefined;
  const requiresConfirmation =
    type === 'PLAN_ROUTE' || type === 'SEARCH_DESTINATION'
      ? true
      : Boolean(obj.requiresConfirmation);

  return {
    type,
    requiresConfirmation,
    ...(destinationQuery ? { destinationQuery } : {}),
    ...(originText ? { originText } : {}),
    ...(transportMode ? { transportMode } : {}),
    ...(rankingMode ? { rankingMode } : {}),
    ...(preferLessWalking != null ? { preferLessWalking } : {}),
    ...(avoidStairs != null ? { avoidStairs } : {}),
    ...(avoidSteepSlopes != null ? { avoidSteepSlopes } : {}),
  };
}

/**
 * Privacy filter: builds the minimal journey, mobility, active navigation, and
 * non-fallback weather payload for Bedrock. Never includes emergency contacts,
 * phone numbers, email addresses, full home address, or user names.
 */
export function buildSanitizedJourneyContext(params: {
  mobility: MobilityPreferences;
  journeyDraft: AssistantJourneySnapshot;
  navigationState: ActiveNavigationState;
  latestComputedRoutes: RouteOption[];
  weather?: WeatherSummary;
}): Record<string, unknown> {
  const { mobility, journeyDraft, navigationState, latestComputedRoutes, weather } =
    params;

  const effectiveMobility = journeyDraft.overrides.enabled
    ? {
        walkingDistanceLimitMeters:
          journeyDraft.overrides.walkingDistanceLimitMeters ??
          mobility.walkingDistanceLimitMeters,
        stairPreference:
          journeyDraft.overrides.stairPreference ?? mobility.stairPreference,
        slopePreference:
          journeyDraft.overrides.slopePreference ?? mobility.slopePreference,
        mobilityAid: mobility.mobilityAid,
        requiresFrequentRestBreaks:
          journeyDraft.overrides.requiresFrequentRestBreaks ??
          mobility.requiresFrequentRestBreaks,
        preferLessWalking:
          journeyDraft.overrides.preferLessWalking ?? mobility.preferLessWalking,
      }
    : {
        walkingDistanceLimitMeters: mobility.walkingDistanceLimitMeters,
        stairPreference: mobility.stairPreference,
        slopePreference: mobility.slopePreference,
        mobilityAid: mobility.mobilityAid,
        requiresFrequentRestBreaks: mobility.requiresFrequentRestBreaks,
        preferLessWalking: mobility.preferLessWalking,
      };

  const context: Record<string, unknown> = {
    originLabel:
      journeyDraft.originLabel.toLowerCase().includes('home')
        ? 'Home Address'
        : journeyDraft.originLabel,
    destinationQuery: journeyDraft.destinationQuery || undefined,
    destinationLabel: journeyDraft.destination?.label,
    transportMode: journeyDraft.transportMode,
    rankingMode: journeyDraft.rankingMode,
    mobility: effectiveMobility,
    activeNavigation: navigationState.isNavigating
      ? {
          isNavigating: true,
          stepIndex: navigationState.stepIndex,
          totalSteps: navigationState.totalSteps,
          currentInstruction: navigationState.currentInstruction,
          remainingMeters: navigationState.remainingMeters,
          remainingMinutes: navigationState.remainingMinutes,
          arrivalText: navigationState.arrivalText,
        }
      : { isNavigating: false },
  };

  if (latestComputedRoutes.length > 0) {
    context.candidateRoutes = latestComputedRoutes.slice(0, 4).map((r) => ({
      id: r.id,
      summary: r.summary,
      transportMode: r.transportMode,
      durationMinutes: r.durationMinutes,
      totalDistanceMeters: r.totalDistanceMeters,
      walkingDistanceMeters: r.walkingDistanceMeters,
      transfers: r.transfers,
      accessibilityStatus: r.accessibilityStatus,
      hasKnownStairs: r.hasKnownStairs,
      hasKnownSteepSlopes: r.hasKnownSteepSlopes,
      fareAmountInr: r.fareAmountInr,
      fareCurrency: r.fareCurrency,
      fareStatus: r.fareStatus,
      recommendationReason: r.recommendationReason,
      isDevelopmentFallback: r.isDevelopmentFallback,
    }));
  }

  // Only include weather when actual live weather data exists (never dev sample weather).
  if (weather && !weather.isDevelopmentFallback) {
    context.weather = {
      temperatureC: weather.temperatureC,
      rainProbabilityPct: weather.rainProbabilityPct,
      conditionLabel: weather.conditionLabel,
      advisory: weather.advisory,
      isDevelopmentFallback: false,
    };
  }

  return context;
}

export function capConversationHistory(
  history: AssistantChatTurn[]
): { sender: 'USER' | 'ASSISTANT'; text: string }[] {
  return history
    .slice(-MAX_ASSISTANT_HISTORY_TURNS)
    .map((h) => ({
      sender: h.sender,
      text: h.text.trim().slice(0, MAX_ASSISTANT_HISTORY_CHARS),
    }))
    .filter((h) => h.text.length > 0);
}

function extractDestinationPhrase(message: string): string | undefined {
  const m = message.match(
    /(?:to|towards|for|find|search)\s+([a-zA-Z0-9 ,.-]{2,80}?)(?:\s+(?:with|avoiding|avoid|without|by|on|via)\b|$)/i
  );
  return m?.[1]?.trim();
}

export function buildVerifiedNavigationReply(
  actionType: 'REPEAT_LAST_INSTRUCTION' | 'NAVIGATION_STATUS',
  nav: ActiveNavigationState
): string {
  if (!nav.isNavigating) {
    return 'No live navigation session is currently active. Select a route first to start step-by-step guidance.';
  }
  if (actionType === 'REPEAT_LAST_INSTRUCTION') {
    if (!nav.currentInstruction) {
      return `Navigation is active (${nav.remainingMeters}m remaining, about ${nav.remainingMinutes} min left), but no step instruction is loaded.`;
    }
    return `Step ${nav.stepIndex + 1} of ${nav.totalSteps}: ${nav.currentInstruction} (${nav.remainingMeters}m remaining).`;
  }
  return `Remaining distance: ${nav.remainingMeters}m (~${nav.remainingMinutes} min). Current step ${nav.stepIndex + 1} of ${nav.totalSteps}: ${nav.currentInstruction ?? 'Follow route guidance.'}`;
}

export function buildVerifiedRouteSummaryReply(
  routes: RouteOption[],
  weather?: WeatherSummary
): string {
  if (routes.length === 0) {
    return 'No calculated routes are loaded yet. Ask me to plan a route to a destination or open the Journey Planner.';
  }
  const top = routes[0];
  const farePart =
    top.fareStatus === 'UNAVAILABLE'
      ? 'fare unavailable'
      : `${top.fareStatus === 'APPROXIMATE' ? 'est. fare' : 'fare'} ${top.fareCurrency ?? 'INR'} ${top.fareAmountInr}`;
  const weatherPart =
    weather && !weather.isDevelopmentFallback
      ? ` Weather: ${weather.temperatureC}°C (${weather.conditionLabel}).`
      : '';
  return `Showing ${routes.length} calculated option(s). Top option: "${top.summary}" — ${top.durationMinutes} min, ${top.walkingDistanceMeters}m walking, ${top.transfers} transfers, accessibility ${top.accessibilityStatus}, ${farePart}.${weatherPart}`;
}

/**
 * Deterministic offline / fallback assistant when AWS is unconfigured, offline,
 * throttled, or returns an error. Never invents routes, fares, or navigation state.
 */
export function buildOfflineAssistantResponse(params: {
  message: string;
  profile: FullUserProfile;
  journeyDraft: AssistantJourneySnapshot;
  navigationState: ActiveNavigationState;
  latestComputedRoutes: RouteOption[];
  weather?: WeatherSummary;
  reasonNotice?: string;
}): AssistantResponseOutcome {
  const {
    message,
    profile,
    journeyDraft,
    navigationState,
    latestComputedRoutes,
    weather,
    reasonNotice,
  } = params;

  const lower = message.toLowerCase();
  const avoidStairs = /\b(avoid(?:ing)? stairs|no stairs|step[- ]free|without stairs)\b/i.test(
    lower
  );
  const lessWalk =
    /\b(less walk(?:ing)?|minimal walk(?:ing)?|short(?:er)? walk(?:ing)?|reduce walk(?:ing)?)\b/i.test(
      lower
    );

  if (/\b(repeat|last instruction|current instruction|what step)\b/i.test(lower)) {
    return {
      reply: buildVerifiedNavigationReply('REPEAT_LAST_INSTRUCTION', navigationState),
      source: 'OFFLINE_FALLBACK',
      backendStatus: 'OFFLINE_FALLBACK',
      notice: reasonNotice,
      action: { type: 'REPEAT_LAST_INSTRUCTION', requiresConfirmation: false },
    };
  }

  if (/\b(remaining|how far|how much distance|distance left|eta|how long left)\b/i.test(lower)) {
    return {
      reply: buildVerifiedNavigationReply('NAVIGATION_STATUS', navigationState),
      source: 'OFFLINE_FALLBACK',
      backendStatus: 'OFFLINE_FALLBACK',
      notice: reasonNotice,
      action: { type: 'NAVIGATION_STATUS', requiresConfirmation: false },
    };
  }

  if (/\b(explain|available route|compare route|why this route)\b/i.test(lower)) {
    return {
      reply: buildVerifiedRouteSummaryReply(latestComputedRoutes, weather),
      source: 'OFFLINE_FALLBACK',
      backendStatus: 'OFFLINE_FALLBACK',
      notice: reasonNotice,
      action: { type: 'EXPLAIN_ROUTES', requiresConfirmation: false },
    };
  }

  if (/\b(weather|rain|temperature|forecast|hot|fog)\b/i.test(lower)) {
    const reply =
      weather && !weather.isDevelopmentFallback
        ? `Actual weather: ${weather.temperatureC}°C, ${weather.conditionLabel}, rain probability ${weather.rainProbabilityPct}%. ${weather.advisory ?? ''}`.trim()
        : 'Live weather data is not connected in this version yet, so I cannot provide a live forecast.';
    return {
      reply,
      source: 'OFFLINE_FALLBACK',
      backendStatus: 'OFFLINE_FALLBACK',
      notice: reasonNotice,
      action: { type: 'NONE', requiresConfirmation: false },
    };
  }

  if (
    /\b(plan|route|go to|navigate|take me|directions|find|search|destination)\b/i.test(
      lower
    ) ||
    avoidStairs ||
    lessWalk
  ) {
    const dest =
      extractDestinationPhrase(message) ||
      journeyDraft.destination?.label ||
      journeyDraft.destinationQuery ||
      undefined;
    const isSearchOnly =
      /\b(find|search)\b/i.test(lower) &&
      !/\b(plan|route|go to|directions)\b/i.test(lower);
    const transportMode: TransportMode | undefined = /\bwalk/i.test(lower)
      ? /\b(less walk|avoid)\b/i.test(lower)
        ? undefined
        : 'WALK'
      : /\b(bus|metro|train|transit)\b/i.test(lower)
        ? 'TRANSIT'
        : /\b(car|drive)\b/i.test(lower)
          ? 'DRIVE'
          : undefined;

    const action: ValidatedAssistantAction = {
      type: dest
        ? isSearchOnly
          ? 'SEARCH_DESTINATION'
          : 'PLAN_ROUTE'
        : 'PLAN_ROUTE',
      requiresConfirmation: true,
      ...(dest ? { destinationQuery: dest } : {}),
      ...(transportMode ? { transportMode } : {}),
      ...(lessWalk ? { preferLessWalking: true } : {}),
      ...(avoidStairs ? { avoidStairs: true } : {}),
    };

    const noteParts: string[] = [];
    if (dest) noteParts.push(`destination "${dest}"`);
    if (avoidStairs) noteParts.push('avoiding stairs');
    if (lessWalk) noteParts.push('less walking');

    return {
      reply:
        noteParts.length > 0
          ? `Prepared a route request (${noteParts.join(', ')}). Confirm below to calculate actual routes using your accessibility preferences.`
          : 'Tell me your destination name so I can prepare a route request using your saved accessibility preferences.',
      source: 'OFFLINE_FALLBACK',
      backendStatus: 'OFFLINE_FALLBACK',
      notice: reasonNotice,
      action,
    };
  }

  if (/\b(profile|mobility|preference|limit|stair|aid)\b/i.test(lower)) {
    return {
      reply: `Your saved mobility preferences allow up to ${profile.mobility.walkingDistanceLimitMeters}m walking, stair preference "${profile.mobility.stairPreference}", slope preference "${profile.mobility.slopePreference}", and mobility aid "${profile.mobility.mobilityAid}".`,
      source: 'OFFLINE_FALLBACK',
      backendStatus: 'OFFLINE_FALLBACK',
      notice: reasonNotice,
      action: { type: 'NONE', requiresConfirmation: false },
    };
  }

  return {
    reply:
      'I can help search a destination, plan an accessible route (e.g., avoiding stairs or less walking), explain available routes, or check active navigation distance and instructions.',
    source: 'OFFLINE_FALLBACK',
    backendStatus: 'OFFLINE_FALLBACK',
    notice: reasonNotice,
    action: { type: 'NONE', requiresConfirmation: false },
  };
}

export async function executeAssistantTurn(params: {
  message: string;
  history: AssistantChatTurn[];
  profile: FullUserProfile;
  journeyDraft: AssistantJourneySnapshot;
  navigationState: ActiveNavigationState;
  latestComputedRoutes: RouteOption[];
  weather?: WeatherSummary;
  isAwsConfigured: boolean;
  invokeBackend?: AskAssistantCaller;
}): Promise<AssistantResponseOutcome> {
  const cleanMessage = params.message.trim().slice(0, MAX_ASSISTANT_MESSAGE_CHARS);
  if (!cleanMessage) {
    return {
      reply: 'Please enter a message or navigation question.',
      source: 'OFFLINE_FALLBACK',
      backendStatus: 'INVALID_REQUEST',
      action: { ...DEFAULT_ACTION },
    };
  }

  if (!params.isAwsConfigured || !params.invokeBackend) {
    return buildOfflineAssistantResponse({
      message: cleanMessage,
      profile: params.profile,
      journeyDraft: params.journeyDraft,
      navigationState: params.navigationState,
      latestComputedRoutes: params.latestComputedRoutes,
      weather: params.weather,
      reasonNotice: 'Offline deterministic assistant active (AWS not connected).',
    });
  }

  const sanitizedContext = buildSanitizedJourneyContext({
    mobility: params.profile.mobility,
    journeyDraft: params.journeyDraft,
    navigationState: params.navigationState,
    latestComputedRoutes: params.latestComputedRoutes,
    weather: params.weather,
  });
  const cappedHistory = capConversationHistory(params.history);
  const language: LanguageCode = params.profile.personal.preferredLanguage ?? 'EN';

  try {
    const res = await params.invokeBackend({
      message: cleanMessage,
      conversationHistoryJson: JSON.stringify(cappedHistory),
      activeJourneyJson: JSON.stringify(sanitizedContext),
      language,
    });

    if (res.status !== 'OK' || !trimString(res.reply, 2000)) {
      return buildOfflineAssistantResponse({
        message: cleanMessage,
        profile: params.profile,
        journeyDraft: params.journeyDraft,
        navigationState: params.navigationState,
        latestComputedRoutes: params.latestComputedRoutes,
        weather: params.weather,
        reasonNotice:
          res.status === 'PHASE_2_STUB'
            ? 'Deployed Lambda is still the Phase 2 stub; using offline assistant fallback.'
            : `Bedrock unavailable (${res.status}); using offline assistant fallback.`,
      });
    }

    const action = parseAndValidateAssistantAction(res.suggestedActionJson);
    let reply = res.reply.trim();

    // Enforce verified on-device truth for navigation/route inspection actions.
    if (
      action.type === 'REPEAT_LAST_INSTRUCTION' ||
      action.type === 'NAVIGATION_STATUS'
    ) {
      reply = buildVerifiedNavigationReply(action.type, params.navigationState);
    } else if (action.type === 'EXPLAIN_ROUTES' && params.latestComputedRoutes.length === 0) {
      reply = buildVerifiedRouteSummaryReply([], params.weather);
    }

    return {
      reply,
      source: 'BEDROCK_CONVERSE',
      backendStatus: 'OK',
      action,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach assistant backend';
    return buildOfflineAssistantResponse({
      message: cleanMessage,
      profile: params.profile,
      journeyDraft: params.journeyDraft,
      navigationState: params.navigationState,
      latestComputedRoutes: params.latestComputedRoutes,
      weather: params.weather,
      reasonNotice: `Cloud assistant unavailable (${msg}); using offline fallback.`,
    });
  }
}
