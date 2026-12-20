import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useVoiceRecognition } from '../../services/voice/speechRecognitionService';
import {
  buildWakeAcknowledgement,
  isWakeWordOnly,
  speakAssistantResponse,
  stopAllVoiceOutput,
  stripWakeWordPrefix,
} from '../../services/voice/voicePipelineService';
import {
  AppActionContextBridge,
  AppActionPayload,
  executeAppAction,
} from '../../services/assistant/appActionRegistry';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { getSpeechLocale, getTranslations } from '../../i18n';
import {
  AssistantChatTurn,
  ValidatedAssistantAction,
  askMargdarshanAssistant,
} from '../../services/assistant/assistantService';
import {
  geocodeAddressOnDevice,
  getMappingProvider,
} from '../../services/mapping/mappingProvider';
import { RankedRouteResult, rankRoutes } from '../../ranking/routeRanking';
import { PlaceCandidate, RouteOption } from '../../types/domain';

const QUICK_PROMPTS = [
  'Find Secunderabad Station',
  'Plan a route avoiding stairs',
  'How much distance is remaining?',
  'Repeat last instruction',
];

export default function AssistantScreen() {
  const theme = useAppTheme();
  const {
    profile,
    journeyDraft,
    navigationState,
    latestComputedRoutes,
    lastSearchResults,
    reports,
    updateJourneyDraft,
    setLatestComputedRoutes,
    setLastSearchResults,
    selectRouteForNavigation,
    pauseNavigation,
    resumeNavigation,
    clearNavigationState,
    addWaypoint,
    removeWaypoint,
    reorderWaypoints,
    updateMobilityDraft,
    updateInterfaceDraft,
    updatePersonalDraft,
    saveProfileChanges,
    addAccessibilityReport,
    updateAccessibilityReport,
  } = useAppState();

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [twoWayVoice, setTwoWayVoice] = useState(true);
  const t = getTranslations(profile.personal.preferredLanguage);
  const [waveAnim] = useState(() => new Animated.Value(0.4));
  const [planningAction, setPlanningAction] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [sourceBadge, setSourceBadge] = useState<{
    label: string;
    tone: 'info' | 'warning' | 'success';
  }>({
    label: 'Amazon Bedrock (apac.amazon.nova-lite-v1:0)',
    tone: 'info',
  });
  const [sourceNotice, setSourceNotice] = useState<string | undefined>();
  const [pendingAction, setPendingAction] =
    useState<ValidatedAssistantAction | null>(null);
  const [resolvedRoutes, setResolvedRoutes] = useState<RankedRouteResult[]>([]);
  const [routePlanNotice, setRoutePlanNotice] = useState<string | undefined>();
  const msgCounterRef = useRef(0);
  const nextMessageId = (prefix: 'u' | 'a') => {
    msgCounterRef.current += 1;
    return `${prefix}-${msgCounterRef.current}`;
  };

  const [messages, setMessages] = useState<AssistantChatTurn[]>([
    {
      id: 'welcome-1',
      sender: 'ASSISTANT',
      text: `Hello${profile.personal.fullName ? ` ${profile.personal.fullName.split(' ')[0]}` : ''}. Ask me to find a destination, plan an accessible route, explain available routes, or check active navigation.`,
    },
  ]);

  const twoWayVoiceRef = useRef(twoWayVoice);
  React.useEffect(() => {
    twoWayVoiceRef.current = twoWayVoice;
  }, [twoWayVoice]);

  const voice = useVoiceRecognition({
    lang: getSpeechLocale(profile.personal.preferredLanguage),
    continuous: true,
    silentIfNotGranted: true,
    onPartialResult: (transcript) => {
      setInput(transcript);
    },
    onFinalResult: (transcript) => {
      setErrorText('');
      setInput('');
      if (isWakeWordOnly(transcript)) {
        const ack = buildWakeAcknowledgement(
          profile.personal.gender,
          profile.personal.preferredLanguage
        );
        const ackMsg: AssistantChatTurn = {
          id: nextMessageId('a'),
          sender: 'ASSISTANT',
          text: ack,
        };
        setMessages((prev) => [...prev, ackMsg]);
        speakAssistantResponse({
          text: ack,
          language: profile.personal.preferredLanguage,
          speechSpeed: profile.interfacePrefs.speechSpeed,
          onStart: () => setSpeaking(true),
          onStopped: () => setSpeaking(false),
          onDone: () => {
            setSpeaking(false);
            if (voice.available) {
              void voice.startListening();
            }
          },
        });
        return;
      }
      const commandText = stripWakeWordPrefix(transcript) || transcript;
      void handleSend(commandText);
    },
    onError: (msg) => {
      setErrorText(msg);
    },
  });

  React.useEffect(() => {
    if (!voice.listening) {
      waveAnim.setValue(0.4);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(waveAnim, {
          toValue: 1,
          duration: 450,
          useNativeDriver: true,
        }),
        Animated.timing(waveAnim, {
          toValue: 0.35,
          duration: 450,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [voice.listening, waveAnim]);

  React.useEffect(() => {
    if (!voice.listening) {
      waveAnim.setValue(0.4);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(waveAnim, {
          toValue: 1,
          duration: 450,
          useNativeDriver: true,
        }),
        Animated.timing(waveAnim, {
          toValue: 0.35,
          duration: 450,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [voice.listening, waveAnim]);

  React.useEffect(() => {
    if (!twoWayVoice || !voice.available || voice.listening || speaking || sending) {
      return;
    }
    const t = setTimeout(() => {
      void voice.startListening();
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [twoWayVoice, voice.available, voice.listening, speaking, sending]);

  const speak = (text: string, autoContinueListening = false) => {
    if (!profile.interfacePrefs.voiceAssistantEnabled && !profile.interfacePrefs.voiceGuidance) {
      return;
    }
    speakAssistantResponse({
      text,
      language: profile.personal.preferredLanguage,
      speechSpeed: profile.interfacePrefs.speechSpeed,
      onStart: () => setSpeaking(true),
      onStopped: () => setSpeaking(false),
      onDone: () => {
        setSpeaking(false);
        if (autoContinueListening && twoWayVoiceRef.current && voice.available) {
          void voice.startListening();
        }
      },
    });
  };

  const actionBridge: AppActionContextBridge = {
    profile,
    journeyDraft,
    navigationState,
    latestComputedRoutes,
    lastSearchResults,
    reports,
    updateJourneyDraft,
    setLatestComputedRoutes,
    setLastSearchResults,
    selectRouteForNavigation,
    pauseNavigation,
    resumeNavigation,
    clearNavigationState,
    addWaypoint,
    removeWaypoint,
    reorderWaypoints,
    updateMobilityDraft,
    updateInterfaceDraft,
    updatePersonalDraft,
    saveProfileChanges,
    addAccessibilityReport,
    updateAccessibilityReport,
  };

  const handleSend = async (overrideText?: string) => {
    const rawTrimmed = (overrideText ?? input).trim();
    if (!rawTrimmed || sending) return;

    if (isWakeWordOnly(rawTrimmed)) {
      if (!overrideText) setInput('');
      const ack = buildWakeAcknowledgement(
        profile.personal.gender,
        profile.personal.preferredLanguage
      );
      setMessages((prev) => [
        ...prev,
        { id: nextMessageId('u'), sender: 'USER', text: rawTrimmed },
        { id: nextMessageId('a'), sender: 'ASSISTANT', text: ack },
      ]);
      speakAssistantResponse({
        text: ack,
        language: profile.personal.preferredLanguage,
        speechSpeed: profile.interfacePrefs.speechSpeed,
        onStart: () => setSpeaking(true),
        onStopped: () => setSpeaking(false),
        onDone: () => {
          setSpeaking(false);
          if (voice.available) {
            void voice.startListening();
          }
        },
      });
      return;
    }

    const trimmed = stripWakeWordPrefix(rawTrimmed) || rawTrimmed;
    setErrorText('');
    setRoutePlanNotice(undefined);
    const userMsg: AssistantChatTurn = {
      id: nextMessageId('u'),
      sender: 'USER',
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideText) setInput('');
    setSending(true);

    try {
      const outcome = await askMargdarshanAssistant({
        message: trimmed,
        history: nextHistory,
        profile,
        journeyDraft,
        navigationState,
        latestComputedRoutes,
      });

      const botMsg: AssistantChatTurn = {
        id: nextMessageId('a'),
        sender: 'ASSISTANT',
        text: outcome.reply,
      };
      setMessages((prev) => [...prev, botMsg]);
      setSourceBadge(
        outcome.source === 'BEDROCK_CONVERSE'
          ? { label: 'Amazon Bedrock (Nova Lite APAC)', tone: 'success' }
          : { label: 'Offline Assistant Fallback', tone: 'warning' }
      );
      setSourceNotice(outcome.notice);

      const actionChain: AppActionPayload[] = [
        outcome.action as AppActionPayload,
        ...((outcome.action.followUpActions ?? []) as AppActionPayload[]),
      ];

      if (outcome.action.type === 'CREATE_REPORT') {
        setPendingAction(outcome.action);
        setResolvedRoutes([]);
        speak(outcome.reply, twoWayVoiceRef.current);
      } else if (outcome.action.type !== 'NONE') {
        setPendingAction(null);
        const execSummaries: string[] = [];
        for (const step of actionChain) {
          const res = await executeAppAction(step, actionBridge);
          if (res.rankedRoutes?.length) {
            setResolvedRoutes(res.rankedRoutes);
          }
          if (res.summary) {
            execSummaries.push(res.summary);
          }
        }
        const finalReply =
          execSummaries.length > 0 && outcome.source === 'OFFLINE_FALLBACK'
            ? execSummaries.join(' ')
            : outcome.reply;
        if (finalReply !== outcome.reply) {
          setMessages((prev) =>
            prev.map((m) => (m.id === botMsg.id ? { ...m, text: finalReply } : m))
          );
        }
        speak(finalReply, twoWayVoiceRef.current);
      } else {
        setPendingAction(null);
        speak(outcome.reply, twoWayVoiceRef.current);
      }
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Unable to reach assistant right now.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleConfirmRouteAction = async () => {
    if (!pendingAction || planningAction) return;
    setPlanningAction(true);
    setErrorText('');
    setRoutePlanNotice(undefined);

    try {
      const destQuery =
        pendingAction.destinationQuery ||
        journeyDraft.destination?.label ||
        journeyDraft.destinationQuery ||
        '';
      const originLabel = pendingAction.originText || journeyDraft.originLabel;
      const transportMode = pendingAction.transportMode || journeyDraft.transportMode;
      const rankingMode = pendingAction.rankingMode || journeyDraft.rankingMode;

      const overrides = {
        ...journeyDraft.overrides,
        enabled:
          journeyDraft.overrides.enabled ||
          Boolean(pendingAction.preferLessWalking) ||
          Boolean(pendingAction.avoidStairs) ||
          Boolean(pendingAction.avoidSteepSlopes),
        ...(pendingAction.preferLessWalking ? { preferLessWalking: true } : {}),
        ...(pendingAction.avoidStairs ? { stairPreference: 'NO' as const } : {}),
        ...(pendingAction.avoidSteepSlopes ? { slopePreference: 'NO' as const } : {}),
      };

      const provider = getMappingProvider();
      let pickedDestination: PlaceCandidate | undefined = journeyDraft.destination;

      if (destQuery) {
        const searchRes = await provider.searchPlaces(destQuery);
        if (searchRes.places.length > 0) {
          pickedDestination = searchRes.places[0];
        } else {
          pickedDestination = (await geocodeAddressOnDevice(destQuery)) ?? undefined;
        }
      }

      if (!pickedDestination && !destQuery) {
        setErrorText('Please specify a destination name first.');
        return;
      }

      updateJourneyDraft({
        originLabel,
        destinationQuery: destQuery || pickedDestination?.label || '',
        ...(pickedDestination ? { destination: pickedDestination } : {}),
        transportMode,
        rankingMode,
        overrides,
      });

      if (pendingAction.type === 'SEARCH_DESTINATION' && pickedDestination) {
        const msg: AssistantChatTurn = {
          id: nextMessageId('a'),
          sender: 'ASSISTANT',
          text: `Found destination "${pickedDestination.label}" (${pickedDestination.address || 'Coordinates pinned'}). You can open Journey Planner or tap below to calculate routes.`,
        };
        setMessages((prev) => [...prev, msg]);
        setPendingAction({
          ...pendingAction,
          type: 'PLAN_ROUTE',
          destinationQuery: pickedDestination.label,
        });
        speak(msg.text);
        return;
      }

      const routeRes = await provider.computeRoutes({
        originText: originLabel,
        destinationText: pickedDestination?.label || destQuery,
        originLat: journeyDraft.originLat,
        originLng: journeyDraft.originLng,
        destinationLat: pickedDestination?.latitude,
        destinationLng: pickedDestination?.longitude,
        transportMode,
        preferLessWalking:
          overrides.enabled && overrides.preferLessWalking != null
            ? overrides.preferLessWalking
            : profile.mobility.preferLessWalking,
      });

      setLatestComputedRoutes(routeRes.routes);
      const ranked = rankRoutes(
        routeRes.routes,
        profile.mobility,
        rankingMode,
        reports,
        overrides
      );
      setResolvedRoutes(ranked);
      setRoutePlanNotice(routeRes.notice);
      setPendingAction(null);

      const summaryReply =
        ranked.length > 0
          ? `Found ${ranked.length} route option(s) to ${pickedDestination?.label || destQuery} via ${routeRes.source === 'AMAZON_LOCATION_ROUTES' ? 'Amazon Location' : 'Development Fallback'}.`
          : `No routes were returned for ${pickedDestination?.label || destQuery}.`;
      setMessages((prev) => [
        ...prev,
        { id: nextMessageId('a'), sender: 'ASSISTANT', text: summaryReply },
      ]);
      speak(summaryReply);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Route calculation failed.'
      );
    } finally {
      setPlanningAction(false);
    }
  };

  const handleStartSuggestedRoute = async (route: RouteOption) => {
    await selectRouteForNavigation(route);
    router.push('/journey/navigate');
  };

  const actionPreviewLabel = useMemo(() => {
    if (!pendingAction) return '';
    const bits: string[] = [];
    if (pendingAction.destinationQuery) {
      bits.push(`Destination: ${pendingAction.destinationQuery}`);
    }
    if (pendingAction.transportMode) {
      bits.push(`Mode: ${pendingAction.transportMode}`);
    }
    if (pendingAction.avoidStairs) bits.push('Avoid stairs');
    if (pendingAction.preferLessWalking) bits.push('Less walking');
    return bits.join(' • ') || 'Open trip calculation';
  }, [pendingAction]);

  return (
    <ScreenContainer contentStyle={{ paddingBottom: 100 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <Text
          accessibilityRole="header"
          style={{
            flex: 1,
            color: theme.colors.textPrimary,
            fontSize: theme.typography.title,
            fontWeight: theme.typography.weightBold,
          }}
        >
          {t.assistant.title}
        </Text>

        <Pressable
          onPress={() => {
            const next = !twoWayVoice;
            setTwoWayVoice(next);
            if (!next) {
              voice.stopListening();
              Speech.stop();
              setSpeaking(false);
            }
          }}
          accessibilityRole="switch"
          accessibilityState={{ checked: twoWayVoice }}
          accessibilityLabel="Toggle 2-way voice conversation"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 99,
            backgroundColor: twoWayVoice
              ? theme.colors.accentSurface
              : theme.colors.surfaceMuted,
            borderWidth: 1,
            borderColor: twoWayVoice ? theme.colors.primary : theme.colors.border,
          }}
        >
          <Ionicons
            name={twoWayVoice ? 'volume-high' : 'volume-mute-outline'}
            size={15}
            color={twoWayVoice ? theme.colors.primary : theme.colors.textSecondary}
          />
          <Text
            style={{
              fontSize: 11.5,
              fontWeight: '700',
              color: twoWayVoice ? theme.colors.primary : theme.colors.textSecondary,
            }}
          >
            {twoWayVoice ? 'Voice ON' : 'Voice OFF'}
          </Text>
        </Pressable>
      </View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          marginTop: 6,
          marginBottom: theme.spacing.sm,
        }}
      >
        <StatusBadge label={sourceBadge.label} tone={sourceBadge.tone} />
        {navigationState.isNavigating ? (
          <StatusBadge
            label={`Active Nav: ${navigationState.remainingMeters}m left`}
            tone="info"
          />
        ) : null}
      </View>

      {sourceNotice ? (
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.caption,
            marginBottom: theme.spacing.md,
          }}
        >
          {sourceNotice}
        </Text>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: theme.spacing.md,
        }}
      >
        {QUICK_PROMPTS.map((q) => (
          <Pressable
            key={q}
            onPress={() => void handleSend(q)}
            disabled={sending}
            accessibilityRole="button"
            style={{
              backgroundColor: theme.colors.surfaceMuted,
              borderColor: theme.colors.border,
              borderWidth: 1,
              borderRadius: theme.radii.md,
              paddingHorizontal: 10,
              paddingVertical: 6,
            }}
          >
            <Text
              style={{
                color: theme.colors.textPrimary,
                fontSize: theme.typography.caption,
              }}
            >
              {q}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.md }}>
        {messages.map((m) => (
          <View
            key={m.id}
            style={{
              alignSelf: m.sender === 'USER' ? 'flex-end' : 'flex-start',
              maxWidth: '88%',
              backgroundColor:
                m.sender === 'USER'
                  ? theme.colors.primary
                  : theme.colors.surface,
              borderColor: theme.colors.border,
              borderWidth: m.sender === 'USER' ? 0 : theme.highContrast ? 2 : 1,
              borderRadius: theme.radii.md,
              padding: theme.spacing.md,
            }}
          >
            <Text
              style={{
                color:
                  m.sender === 'USER'
                    ? theme.colors.primaryText
                    : theme.colors.textPrimary,
                fontSize: theme.typography.body,
                lineHeight: theme.typography.body * 1.4,
              }}
            >
              {m.text}
            </Text>
          </View>
        ))}
      </View>

      {sending ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginBottom: theme.spacing.md,
          }}
        >
          <ActivityIndicator size="small" color={theme.colors.primary} />
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.caption,
            }}
          >
            Contacting assistant...
          </Text>
        </View>
      ) : null}

      {errorText ? (
        <Text
          accessibilityRole="alert"
          style={{
            color: theme.colors.danger,
            fontSize: theme.typography.caption,
            marginBottom: theme.spacing.md,
          }}
        >
          {errorText}
        </Text>
      ) : null}

      {pendingAction ? (
        <View
          style={{
            backgroundColor: theme.colors.accentSurface,
            borderColor: theme.colors.primary,
            borderWidth: 1.5,
            borderRadius: theme.radii.md,
            padding: theme.spacing.md,
            marginBottom: theme.spacing.md,
          }}
        >
          <Text
            style={{
              color: theme.colors.textPrimary,
              fontSize: theme.typography.body,
              fontWeight: theme.typography.weightBold,
            }}
          >
            Confirm Journey Request
          </Text>
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.caption,
              marginTop: 4,
              marginBottom: theme.spacing.sm,
            }}
          >
            {actionPreviewLabel}
          </Text>
          <AccessibleButton
            label={
              planningAction
                ? 'Calculating routes...'
                : pendingAction.type === 'SEARCH_DESTINATION'
                  ? 'Confirm & Find Destination'
                  : 'Confirm & Calculate Routes'
            }
            disabled={planningAction}
            onPress={() => void handleConfirmRouteAction()}
          />
          <View style={{ height: theme.spacing.xs }} />
          <AccessibleButton
            label="Dismiss"
            variant="outline"
            onPress={() => setPendingAction(null)}
          />
        </View>
      ) : null}

      {resolvedRoutes.length > 0 ? (
        <View style={{ marginBottom: theme.spacing.md, gap: theme.spacing.sm }}>
          {routePlanNotice ? (
            <Text
              style={{
                color: theme.colors.textSecondary,
                fontSize: theme.typography.caption,
              }}
            >
              {routePlanNotice}
            </Text>
          ) : null}
          {resolvedRoutes.slice(0, 2).map((item) => (
            <View
              key={item.route.id}
              style={{
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderWidth: 1,
                borderRadius: theme.radii.md,
                padding: theme.spacing.md,
              }}
            >
              <Text
                style={{
                  color: theme.colors.textPrimary,
                  fontSize: theme.typography.body,
                  fontWeight: theme.typography.weightBold,
                }}
              >
                {item.route.summary}
              </Text>
              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: theme.typography.caption,
                  marginTop: 4,
                }}
              >
                {item.route.durationMinutes} min • {item.route.walkingDistanceMeters}m walk •{' '}
                {item.route.accessibilityStatus}
              </Text>
              <Text
                style={{
                  color: item.excluded ? theme.colors.danger : theme.colors.primary,
                  fontSize: theme.typography.caption,
                  marginTop: 4,
                }}
              >
                {item.excluded
                  ? `Excluded: ${item.exclusionReason}`
                  : item.route.recommendationReason}
              </Text>
              {!item.excluded ? (
                <View style={{ marginTop: theme.spacing.sm }}>
                  <AccessibleButton
                    label="Start Navigation"
                    onPress={() => void handleStartSuggestedRoute(item.route)}
                  />
                </View>
              ) : null}
            </View>
          ))}
          <AccessibleButton
            label="Compare All Routes"
            variant="outline"
            onPress={() => router.push('/journey/routes')}
          />
        </View>
      ) : null}

      {voice.listening ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 8,
            marginBottom: theme.spacing.sm,
            borderRadius: theme.radii.md,
            backgroundColor: theme.colors.accentSurface,
          }}
        >
          {[0.6, 1, 0.75, 0.9, 0.5].map((h, i) => (
            <Animated.View
              key={i}
              style={{
                width: 4,
                height: 20 * h,
                borderRadius: 2,
                backgroundColor: theme.colors.primary,
                transform: [{ scaleY: waveAnim }],
              }}
            />
          ))}
          <Text
            style={{
              marginLeft: 8,
              color: theme.colors.primary,
              fontSize: 12.5,
              fontWeight: '700',
            }}
          >
            {t.assistant.listening}
          </Text>
        </View>
      ) : null}

      {speaking ? (
        <Pressable
          onPress={() => {
            stopAllVoiceOutput();
            setSpeaking(false);
          }}
          accessibilityRole="button"
          accessibilityLabel="Stop speaking"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 8,
            marginBottom: theme.spacing.sm,
            borderRadius: theme.radii.md,
            backgroundColor: theme.colors.danger,
          }}
        >
          <Ionicons name="volume-mute" size={18} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }}>
            Stop Speaking
          </Text>
        </Pressable>
      ) : null}

      {/* Inline input box with integrated mic & send button */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.primary,
          borderWidth: 1.5,
          borderRadius: 26,
          paddingLeft: 14,
          paddingRight: 6,
          minHeight: 50,
          marginBottom: theme.spacing.sm,
        }}
      >
        <TextInput
          value={input}
          onChangeText={setInput}
          onFocus={() => {
            if (voice.listening) {
              voice.stopListening();
            }
          }}
          placeholder={t.assistant.askPlaceholder}
          placeholderTextColor={theme.colors.textSecondary}
          returnKeyType="send"
          onSubmitEditing={() => void handleSend()}
          style={{
            flex: 1,
            color: theme.colors.textPrimary,
            fontSize: theme.typography.body,
            paddingVertical: 10,
          }}
        />
        <Pressable
          onPress={() => {
            stopAllVoiceOutput();
            setSpeaking(false);
            if (voice.listening) {
              voice.stopListening();
            } else {
              void voice.startListening();
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={voice.listening ? 'Stop listening' : 'Speak to assistant'}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 4,
            backgroundColor: voice.listening
              ? theme.colors.danger
              : theme.colors.accentSurface,
          }}
        >
          <Ionicons
            name={voice.listening ? 'stop' : 'mic-outline'}
            size={18}
            color={voice.listening ? '#FFFFFF' : theme.colors.primary}
          />
        </Pressable>
        <Pressable
          onPress={() => void handleSend()}
          disabled={sending || !input.trim()}
          accessibilityRole="button"
          accessibilityLabel={t.assistant.sendMessage}
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor:
              sending || !input.trim()
                ? theme.colors.surfaceMuted
                : theme.colors.primary,
          }}
        >
          <Ionicons
            name="arrow-up"
            size={18}
            color={
              sending || !input.trim()
                ? theme.colors.textSecondary
                : theme.colors.primaryText
            }
          />
        </Pressable>
      </View>

      <AccessibleButton
        label={t.assistant.openPlanner}
        variant="outline"
        onPress={() => router.push('/journey/planner')}
      />
    </ScreenContainer>
  );
}
