import {
  ConverseCommand,
  type ConverseCommandInput,
  type ConverseCommandOutput,
  type Message,
  type Tool,
} from '@aws-sdk/client-bedrock-runtime';

export const MAX_USER_MESSAGE_CHARS = 1000;
export const MAX_HISTORY_TURNS = 8;
export const MAX_HISTORY_TURN_CHARS = 600;
export const BEDROCK_MAX_OUTPUT_TOKENS = 512;
export const BEDROCK_TIMEOUT_MS = 18000;

export const ALLOWED_ACTION_TYPES = [
  'NONE',
  'OPEN_HOME',
  'OPEN_PLANNER',
  'OPEN_ASSISTANT',
  'OPEN_PROFILE',
  'OPEN_REPORTS',
  'OPEN_ROUTES',
  'SEARCH_DESTINATION',
  'SEARCH_NEARBY',
  'GET_PLACE_DETAILS',
  'FIND_CLOSEST_SEARCH_RESULT',
  'SELECT_SEARCH_RESULT',
  'PLAN_ROUTE',
  'EXPLAIN_ROUTES',
  'SELECT_ROUTE',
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
  'GET_MOBILITY_PREFERENCES',
  'UPDATE_MOBILITY_PREFERENCES',
  'UPDATE_INTERFACE_PREFERENCES',
  'LIST_REPORTS',
  'CREATE_REPORT',
  'UPDATE_REPORT',
] as const;

export type AssistantActionType = (typeof ALLOWED_ACTION_TYPES)[number];
export type AllowedTransportMode = 'DRIVE' | 'TRANSIT' | 'WALK' | 'MULTIMODAL';
export type AllowedRankingMode = 'FASTEST' | 'CHEAPEST' | 'BALANCED';

export interface ValidatedAssistantAction {
  type: AssistantActionType;
  requiresConfirmation: boolean;
  destinationQuery?: string;
  originText?: string;
  stopQuery?: string;
  stopIndex?: number;
  placeIndex?: number;
  referencePoint?: 'HOME' | 'GPS';
  fromIndex?: number;
  toIndex?: number;
  routeIndex?: number;
  transportMode?: AllowedTransportMode;
  rankingMode?: AllowedRankingMode;
  preferLessWalking?: boolean;
  avoidStairs?: boolean;
  avoidSteepSlopes?: boolean;
  walkingDistanceLimitMeters?: number;
  speechSpeed?: number;
  audioAlerts?: boolean;
  visualAlerts?: boolean;
  vibrationEnabled?: boolean;
  voiceGuidance?: boolean;
  followUpActions?: ValidatedAssistantAction[];
}

export interface HistoryTurnInput {
  role: 'user' | 'assistant';
  text: string;
}

export interface AssistantExecutionResult {
  status:
    | 'OK'
    | 'INVALID_REQUEST'
    | 'THROTTLED'
    | 'TIMEOUT'
    | 'UNAVAILABLE'
    | 'MODEL_ERROR';
  reply: string;
  suggestedActionJson: string;
}

const DEFAULT_ACTION: ValidatedAssistantAction = {
  type: 'NONE',
  requiresConfirmation: false,
};

const SENSITIVE_FIELD_KEYS = new Set([
  'emergencycontacts',
  'emergencycontact',
  'email',
  'phone',
  'phonenumber',
  'personal',
  'homeaddress',
  'homeaddressfull',
  'homeaddresslandmark',
  'password',
  'token',
  'accesstoken',
  'idtoken',
  'secret',
  'credentials',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

function safeParseJson(raw: unknown): unknown {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      return JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object' && raw !== null) {
    return raw;
  }
  return null;
}

function cleanString(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function cleanBool(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function cleanNum(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * Strips sensitive keys recursively before any context reaches Amazon Bedrock.
 */
export function stripDisallowedPrivacyFields(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripDisallowedPrivacyFields);
  }
  if (!isPlainObject(value)) {
    return value;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_FIELD_KEYS.has(key.toLowerCase())) {
      continue;
    }
    clean[key] = stripDisallowedPrivacyFields(val);
  }
  return clean;
}

/**
 * Extracts only the minimum journey, mobility, active navigation, and optional weather
 * metadata needed to answer navigation/routing questions cleanly.
 */
export function sanitizeActiveJourneyContext(raw: unknown): Record<string, unknown> | null {
  const parsed = safeParseJson(raw);
  if (!isPlainObject(parsed)) return null;

  const stripped = stripDisallowedPrivacyFields(parsed);
  if (!isPlainObject(stripped)) return null;

  const out: Record<string, unknown> = {};

  const originLabel = cleanString(stripped.originLabel, 120);
  if (originLabel) out.originLabel = originLabel;

  const destinationQuery = cleanString(stripped.destinationQuery, 120);
  if (destinationQuery) out.destinationQuery = destinationQuery;

  const destinationLabel = cleanString(stripped.destinationLabel, 120);
  if (destinationLabel) out.destinationLabel = destinationLabel;

  if (
    stripped.transportMode === 'DRIVE' ||
    stripped.transportMode === 'TRANSIT' ||
    stripped.transportMode === 'WALK' ||
    stripped.transportMode === 'MULTIMODAL'
  ) {
    out.transportMode = stripped.transportMode;
  }

  if (
    stripped.rankingMode === 'FASTEST' ||
    stripped.rankingMode === 'CHEAPEST' ||
    stripped.rankingMode === 'BALANCED'
  ) {
    out.rankingMode = stripped.rankingMode;
  }

  if (isPlainObject(stripped.mobility)) {
    const mob: Record<string, unknown> = {};
    const limit = cleanNum(stripped.mobility.walkingDistanceLimitMeters);
    if (limit != null) mob.walkingDistanceLimitMeters = limit;
    if (typeof stripped.mobility.stairPreference === 'string') {
      mob.stairPreference = stripped.mobility.stairPreference;
    }
    if (typeof stripped.mobility.slopePreference === 'string') {
      mob.slopePreference = stripped.mobility.slopePreference;
    }
    if (typeof stripped.mobility.mobilityAid === 'string') {
      mob.mobilityAid = stripped.mobility.mobilityAid;
    }
    if (typeof stripped.mobility.requiresFrequentRestBreaks === 'boolean') {
      mob.requiresFrequentRestBreaks = stripped.mobility.requiresFrequentRestBreaks;
    }
    if (typeof stripped.mobility.preferLessWalking === 'boolean') {
      mob.preferLessWalking = stripped.mobility.preferLessWalking;
    }
    if (Object.keys(mob).length > 0) out.mobility = mob;
  }

  if (Array.isArray(stripped.candidateRoutes)) {
    const compactRoutes = stripped.candidateRoutes
      .slice(0, 4)
      .filter(isPlainObject)
      .map((r) => ({
        id: cleanString(r.id, 60),
        summary: cleanString(r.summary, 160),
        transportMode: cleanString(r.transportMode, 20),
        durationMinutes: cleanNum(r.durationMinutes),
        totalDistanceMeters: cleanNum(r.totalDistanceMeters),
        walkingDistanceMeters: cleanNum(r.walkingDistanceMeters),
        transfers: cleanNum(r.transfers),
        accessibilityStatus: cleanString(r.accessibilityStatus, 24),
        hasKnownStairs: typeof r.hasKnownStairs === 'boolean' || r.hasKnownStairs === null ? r.hasKnownStairs : null,
        hasKnownSteepSlopes: typeof r.hasKnownSteepSlopes === 'boolean' || r.hasKnownSteepSlopes === null ? r.hasKnownSteepSlopes : null,
        fareAmountInr: cleanNum(r.fareAmountInr),
        fareCurrency: cleanString(r.fareCurrency, 10),
        fareStatus: cleanString(r.fareStatus, 20),
        recommendationReason: cleanString(r.recommendationReason, 180),
        isDevelopmentFallback: cleanBool(r.isDevelopmentFallback),
      }));
    if (compactRoutes.length > 0) out.candidateRoutes = compactRoutes;
  }

  if (isPlainObject(stripped.activeNavigation)) {
    const nav: Record<string, unknown> = {
      isNavigating: Boolean(stripped.activeNavigation.isNavigating),
      isPaused: Boolean(stripped.activeNavigation.isPaused),
    };
    const stepIndex = cleanNum(stripped.activeNavigation.stepIndex);
    const totalSteps = cleanNum(stripped.activeNavigation.totalSteps);
    const remainingMeters = cleanNum(stripped.activeNavigation.remainingMeters);
    const remainingMinutes = cleanNum(stripped.activeNavigation.remainingMinutes);
    const currentInstruction = cleanString(stripped.activeNavigation.currentInstruction, 280);
    const lastSpokenInstruction = cleanString(stripped.activeNavigation.lastSpokenInstruction, 280);
    const arrivalText = cleanString(stripped.activeNavigation.arrivalText, 80);
    if (stepIndex != null) nav.stepIndex = stepIndex;
    if (totalSteps != null) nav.totalSteps = totalSteps;
    if (remainingMeters != null) nav.remainingMeters = remainingMeters;
    if (remainingMinutes != null) nav.remainingMinutes = remainingMinutes;
    if (currentInstruction) nav.currentInstruction = currentInstruction;
    if (lastSpokenInstruction) nav.lastSpokenInstruction = lastSpokenInstruction;
    if (arrivalText) nav.arrivalText = arrivalText;
    if (isPlainObject(stripped.activeNavigation.currentGps)) {
      const lat = cleanNum(stripped.activeNavigation.currentGps.latitude);
      const lng = cleanNum(stripped.activeNavigation.currentGps.longitude);
      if (lat != null && lng != null) {
        nav.currentGps = {
          latitude: Number(lat.toFixed(4)),
          longitude: Number(lng.toFixed(4)),
        };
      }
    }
    out.activeNavigation = nav;
  }

  if (Array.isArray(stripped.waypoints)) {
    const stops = stripped.waypoints
      .slice(0, 6)
      .filter(isPlainObject)
      .map((w) => cleanString(w.label, 100))
      .filter((l): l is string => Boolean(l));
    if (stops.length > 0) out.waypoints = stops;
  }

  if (isPlainObject(stripped.weather)) {
    const w: Record<string, unknown> = {};
    const temp = cleanNum(stripped.weather.temperatureC);
    const rain = cleanNum(stripped.weather.rainProbabilityPct);
    const cond = cleanString(stripped.weather.conditionLabel, 100);
    const adv = cleanString(stripped.weather.advisory, 200);
    if (temp != null) w.temperatureC = temp;
    if (rain != null) w.rainProbabilityPct = rain;
    if (cond) w.conditionLabel = cond;
    if (adv) w.advisory = adv;
    if (typeof stripped.weather.isDevelopmentFallback === 'boolean') {
      w.isDevelopmentFallback = stripped.weather.isDevelopmentFallback;
    }
    if (Object.keys(w).length > 0) out.weather = w;
  }

  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Parses, truncates, caps, and normalizes conversation history so Bedrock Converse
 * always receives strictly alternating user/assistant messages starting with 'user'.
 */
export function parseAndCapConversationHistory(raw: unknown): HistoryTurnInput[] {
  const parsed = safeParseJson(raw);
  if (!Array.isArray(parsed)) return [];

  const cleaned: HistoryTurnInput[] = [];
  for (const item of parsed) {
    if (!isPlainObject(item)) continue;
    const rawRole = typeof item.sender === 'string' ? item.sender : item.role;
    const normalizedRole =
      typeof rawRole === 'string' && rawRole.toUpperCase() === 'USER'
        ? 'user'
        : typeof rawRole === 'string' && rawRole.toUpperCase() === 'ASSISTANT'
          ? 'assistant'
          : null;
    const text = cleanString(item.text, MAX_HISTORY_TURN_CHARS);
    if (!normalizedRole || !text) continue;

    // Merge consecutive turns of the same role to satisfy Converse alternation rules.
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.role === normalizedRole) {
      prev.text = `${prev.text}\n${text}`.slice(0, MAX_HISTORY_TURN_CHARS);
    } else {
      cleaned.push({ role: normalizedRole, text });
    }
  }

  const bounded = cleaned.slice(-MAX_HISTORY_TURNS);
  while (bounded.length > 0 && bounded[0].role !== 'user') {
    bounded.shift();
  }
  return bounded;
}

export function validateSuggestedAction(raw: unknown): ValidatedAssistantAction {
  if (!isPlainObject(raw)) {
    return { ...DEFAULT_ACTION };
  }
  const rawType = typeof raw.type === 'string' ? raw.type : raw.actionType;
  if (
    typeof rawType !== 'string' ||
    !(ALLOWED_ACTION_TYPES as readonly string[]).includes(rawType)
  ) {
    return { ...DEFAULT_ACTION };
  }
  const type = rawType as AssistantActionType;

  const destinationQuery = cleanString(raw.destinationQuery, 120);
  const originText = cleanString(raw.originText, 120);
  const stopQuery = cleanString(raw.stopQuery, 120);
  const stopIndex = cleanNum(raw.stopIndex);
  const placeIndex = cleanNum(raw.placeIndex);
  const referencePoint =
    raw.referencePoint === 'HOME' || raw.referencePoint === 'GPS'
      ? raw.referencePoint
      : undefined;
  const fromIndex = cleanNum(raw.fromIndex);
  const toIndex = cleanNum(raw.toIndex);
  const routeIndex = cleanNum(raw.routeIndex);
  const transportMode =
    raw.transportMode === 'DRIVE' ||
    raw.transportMode === 'TRANSIT' ||
    raw.transportMode === 'WALK' ||
    raw.transportMode === 'MULTIMODAL'
      ? raw.transportMode
      : undefined;
  const rankingMode =
    raw.rankingMode === 'FASTEST' ||
    raw.rankingMode === 'CHEAPEST' ||
    raw.rankingMode === 'BALANCED'
      ? raw.rankingMode
      : undefined;
  const preferLessWalking = cleanBool(raw.preferLessWalking);
  const avoidStairs = cleanBool(raw.avoidStairs);
  const avoidSteepSlopes = cleanBool(raw.avoidSteepSlopes);
  const walkingDistanceLimitMeters = cleanNum(raw.walkingDistanceLimitMeters);
  const speechSpeed = cleanNum(raw.speechSpeed);
  const audioAlerts = cleanBool(raw.audioAlerts);
  const visualAlerts = cleanBool(raw.visualAlerts);
  const vibrationEnabled = cleanBool(raw.vibrationEnabled);
  const voiceGuidance = cleanBool(raw.voiceGuidance);
  const requiresConfirmation =
    type === 'PLAN_ROUTE' || type === 'SEARCH_DESTINATION' || type === 'CREATE_REPORT'
      ? true
      : Boolean(raw.requiresConfirmation);

  const followUpActions = Array.isArray(raw.followUpActions)
    ? raw.followUpActions
        .slice(0, 4)
        .map((step) => validateSuggestedAction(step))
        .filter((step) => step.type !== 'NONE')
    : undefined;

  return {
    type,
    requiresConfirmation,
    ...(destinationQuery ? { destinationQuery } : {}),
    ...(originText ? { originText } : {}),
    ...(stopQuery ? { stopQuery } : {}),
    ...(stopIndex != null ? { stopIndex } : {}),
    ...(placeIndex != null ? { placeIndex } : {}),
    ...(referencePoint ? { referencePoint } : {}),
    ...(fromIndex != null ? { fromIndex } : {}),
    ...(toIndex != null ? { toIndex } : {}),
    ...(routeIndex != null ? { routeIndex } : {}),
    ...(transportMode ? { transportMode } : {}),
    ...(rankingMode ? { rankingMode } : {}),
    ...(preferLessWalking != null ? { preferLessWalking } : {}),
    ...(avoidStairs != null ? { avoidStairs } : {}),
    ...(avoidSteepSlopes != null ? { avoidSteepSlopes } : {}),
    ...(walkingDistanceLimitMeters != null ? { walkingDistanceLimitMeters } : {}),
    ...(speechSpeed != null ? { speechSpeed } : {}),
    ...(audioAlerts != null ? { audioAlerts } : {}),
    ...(visualAlerts != null ? { visualAlerts } : {}),
    ...(vibrationEnabled != null ? { vibrationEnabled } : {}),
    ...(voiceGuidance != null ? { voiceGuidance } : {}),
    ...(followUpActions && followUpActions.length > 0 ? { followUpActions } : {}),
  };
}

export function buildAssistantSystemPrompt(
  languageCode: string,
  sanitizedContext: Record<string, unknown> | null
): string {
  const contextText = sanitizedContext
    ? JSON.stringify(sanitizedContext)
    : 'null';

  return [
    'You are Margdarshan Assistant, an inclusive navigation and accessibility companion.',
    `Respond concisely and calmly in language code "${languageCode}".`,
    'STRICT GROUNDING RULES:',
    '- NEVER invent routes, road names, travel times, fares, transit schedules, live traffic, remaining distance, navigation instructions, weather forecasts, or accessibility guarantees.',
    '- Use ONLY facts present in the supplied ACTIVE_CONTEXT JSON below. If weather, route results, or active navigation data are missing, explicitly state that they are unavailable right now.',
    '- Always respond by invoking the tool `propose_navigation_action` with a helpful, grounded `reply` and the single best `actionType` from the allowlist.',
    '- For destination search or trip planning (`SEARCH_DESTINATION` / `PLAN_ROUTE`), set `requiresConfirmation: true` so the app confirms before invoking backend `planRoutes`.',
    '- Never suggest terminal commands, payments, messaging/calling people, or account changes.',
    `ACTIVE_CONTEXT=${contextText}`,
  ].join('\n');
}

export const ASSISTANT_TOOLS: Tool[] = [
  {
    toolSpec: {
      name: 'propose_navigation_action',
      description:
        'Return the grounded assistant reply and at most one safe navigation/journey action for the Margdarshan app.',
      inputSchema: {
        json: {
          type: 'object',
          properties: {
            reply: {
              type: 'string',
              description:
                'Short, accessible assistant reply grounded strictly in ACTIVE_CONTEXT.',
            },
            actionType: {
              type: 'string',
              enum: [...ALLOWED_ACTION_TYPES],
            },
            requiresConfirmation: {
              type: 'boolean',
              description:
                'True when the user should confirm before searching or calculating routes.',
            },
            destinationQuery: { type: 'string' },
            originText: { type: 'string' },
            stopQuery: { type: 'string' },
            stopIndex: { type: 'number' },
            fromIndex: { type: 'number' },
            toIndex: { type: 'number' },
            routeIndex: { type: 'number' },
            transportMode: {
              type: 'string',
              enum: ['DRIVE', 'TRANSIT', 'WALK', 'MULTIMODAL'],
            },
            rankingMode: {
              type: 'string',
              enum: ['FASTEST', 'CHEAPEST', 'BALANCED'],
            },
            preferLessWalking: { type: 'boolean' },
            avoidStairs: { type: 'boolean' },
            avoidSteepSlopes: { type: 'boolean' },
            walkingDistanceLimitMeters: { type: 'number' },
            speechSpeed: { type: 'number' },
            audioAlerts: { type: 'boolean' },
            visualAlerts: { type: 'boolean' },
            vibrationEnabled: { type: 'boolean' },
            voiceGuidance: { type: 'boolean' },
            followUpActions: {
              type: 'array',
              description: 'Optional chained actions to run after the primary action.',
              items: {
                type: 'object',
                properties: {
                  actionType: { type: 'string', enum: [...ALLOWED_ACTION_TYPES] },
                  destinationQuery: { type: 'string' },
                  stopQuery: { type: 'string' },
                  routeIndex: { type: 'number' },
                },
              },
            },
          },
          required: ['reply', 'actionType'],
        },
      },
    },
  },
];

export function parseConverseOutput(response: ConverseCommandOutput): {
  ok: boolean;
  reply: string;
  action: ValidatedAssistantAction;
} {
  const blocks = response.output?.message?.content;
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return {
      ok: false,
      reply: 'The assistant returned an empty response. Please try again.',
      action: { ...DEFAULT_ACTION },
    };
  }

  const toolUse = blocks.find((b) => b.toolUse)?.toolUse;
  if (toolUse && toolUse.name === 'propose_navigation_action') {
    if (!isPlainObject(toolUse.input)) {
      return {
        ok: false,
        reply: 'The assistant returned malformed action parameters. Please rephrase your request.',
        action: { ...DEFAULT_ACTION },
      };
    }
    const reply = cleanString(toolUse.input.reply, 1200);
    if (!reply) {
      return {
        ok: false,
        reply: 'The assistant response lacked text output. Please try again.',
        action: { ...DEFAULT_ACTION },
      };
    }
    return {
      ok: true,
      reply,
      action: validateSuggestedAction(toolUse.input),
    };
  }

  const text = blocks
    .map((b) => (typeof b.text === 'string' ? b.text : ''))
    .join('\n')
    .trim();

  if (!text) {
    return {
      ok: false,
      reply: 'The assistant response could not be understood. Please try again.',
      action: { ...DEFAULT_ACTION },
    };
  }

  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as unknown;
      if (isPlainObject(parsed)) {
        const reply = cleanString(parsed.reply, 1200);
        if (!reply) {
          return {
            ok: false,
            reply: 'The assistant returned incomplete JSON output. Please try again.',
            action: { ...DEFAULT_ACTION },
          };
        }
        const action = validateSuggestedAction(parsed.action ?? parsed);
        return { ok: true, reply, action };
      }
    } catch {
      return {
        ok: false,
        reply: 'The assistant returned malformed JSON output. Please try again.',
        action: { ...DEFAULT_ACTION },
      };
    }
  }

  return {
    ok: true,
    reply: text.slice(0, 1200),
    action: { ...DEFAULT_ACTION },
  };
}

function classifyBedrockError(err: unknown): {
  status: AssistantExecutionResult['status'];
  reply: string;
} {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : '';

  if (name === 'AbortError' || name === 'TimeoutError' || name === 'ModelTimeoutException') {
    return {
      status: 'TIMEOUT',
      reply:
        'The AI assistant timed out while contacting Amazon Bedrock. You can continue using the Journey Planner directly.',
    };
  }
  if (name === 'ThrottlingException' || /throttl|rate/i.test(msg)) {
    return {
      status: 'THROTTLED',
      reply:
        'The AI assistant is temporarily busy (rate limited). Please wait a moment and try again.',
    };
  }
  if (name === 'AccessDeniedException' || name === 'ResourceNotFoundException') {
    return {
      status: 'UNAVAILABLE',
      reply:
        'Amazon Bedrock model access is not active for this environment yet. You can continue planning journeys directly.',
    };
  }
  return {
    status: 'MODEL_ERROR',
    reply:
      'Unable to complete the AI request right now. All navigation and route-planning features remain available.',
  };
}

export async function executeAssistantQuery(
  args: {
    message: string;
    conversationHistoryJson?: unknown;
    activeJourneyJson?: unknown;
    language?: string | null;
  },
  deps: {
    modelId: string;
    sendConverse: (
      input: ConverseCommandInput,
      abortSignal: AbortSignal
    ) => Promise<ConverseCommandOutput>;
  }
): Promise<AssistantExecutionResult> {
  const cleanMessage = cleanString(args.message, MAX_USER_MESSAGE_CHARS);
  if (!cleanMessage) {
    return {
      status: 'INVALID_REQUEST',
      reply: 'Please enter a question or navigation request for Margdarshan Assistant.',
      suggestedActionJson: JSON.stringify(DEFAULT_ACTION),
    };
  }

  const languageCode =
    args.language === 'HI' || args.language === 'TE' ? args.language : 'EN';
  const history = parseAndCapConversationHistory(args.conversationHistoryJson);
  const sanitizedContext = sanitizeActiveJourneyContext(args.activeJourneyJson);

  // If history already ends with a user turn matching this message, replace/merge so Converse sees strict alternation.
  const messages: Message[] = history.map((h) => ({
    role: h.role,
    content: [{ text: h.text }],
  }));
  const lastMsg = messages[messages.length - 1];
  if (lastMsg?.role === 'user') {
    lastMsg.content = [{ text: cleanMessage }];
  } else {
    messages.push({ role: 'user', content: [{ text: cleanMessage }] });
  }

  const commandInput: ConverseCommandInput = {
    modelId: deps.modelId,
    system: [{ text: buildAssistantSystemPrompt(languageCode, sanitizedContext) }],
    messages,
    inferenceConfig: {
      maxTokens: BEDROCK_MAX_OUTPUT_TOKENS,
      temperature: 0.2,
    },
    toolConfig: {
      tools: ASSISTANT_TOOLS,
    },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BEDROCK_TIMEOUT_MS);

  try {
    const response = await deps.sendConverse(commandInput, controller.signal);
    const parsed = parseConverseOutput(response);
    if (!parsed.ok) {
      return {
        status: 'MODEL_ERROR',
        reply: parsed.reply,
        suggestedActionJson: JSON.stringify(DEFAULT_ACTION),
      };
    }
    return {
      status: 'OK',
      reply: parsed.reply,
      suggestedActionJson: JSON.stringify(parsed.action),
    };
  } catch (err) {
    const classified = classifyBedrockError(err);
    return {
      status: classified.status,
      reply: classified.reply,
      suggestedActionJson: JSON.stringify(DEFAULT_ACTION),
    };
  } finally {
    clearTimeout(timer);
  }
}

export { ConverseCommand };
