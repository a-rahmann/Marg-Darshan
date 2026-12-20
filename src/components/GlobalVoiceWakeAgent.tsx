import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSegments } from 'expo-router';
import { useAppState } from '../context/AppContext';
import { useAppTheme } from '../theme/ThemeContext';
import { useVoiceRecognition } from '../services/voice/speechRecognitionService';
import {
  buildWakeAcknowledgement,
  isWakeWordOnly,
  speakAssistantResponse,
  stopAllVoiceOutput,
  stripWakeWordPrefix,
} from '../services/voice/voicePipelineService';
import { askMargdarshanAssistant } from '../services/assistant/assistantService';
import {
  AppActionContextBridge,
  AppActionPayload,
  executeAppAction,
} from '../services/assistant/appActionRegistry';
import { getSpeechLocale } from '../i18n';

/**
 * Global foreground wake-word & command listener active across all screens
 * once onboarding is complete. Listens for "Hey Margdarshan" / "Margdarshan",
 * responds with "Yes, sir." / "Yes, ma'am.", and executes the user's command.
 */
export function GlobalVoiceWakeAgent() {
  const theme = useAppTheme();
  const segments = useSegments();
  const {
    hydrated,
    session,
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

  const [awaitingCommand, setAwaitingCommand] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [needsMicPermission, setNeedsMicPermission] = useState(false);
  const awaitingCommandRef = useRef(false);
  const busyRef = useRef(false);
  const speakingRef = useRef(false);
  const lastWakeAtRef = useRef(false);

  const isOnAssistantTab =
    Array.isArray(segments) && segments.includes('assistant');

  const enabled =
    hydrated &&
    Boolean(session) &&
    profile.personal.onboardingCompleted &&
    profile.interfacePrefs.voiceAssistantEnabled &&
    !isOnAssistantTab;

  const actionBridgeRef = useRef<AppActionContextBridge | null>(null);
  useEffect(() => {
    actionBridgeRef.current = {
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
  });

  const triggerWakeAck = () => {
    if (lastWakeAtRef.current) return;
    lastWakeAtRef.current = true;
    setTimeout(() => {
      lastWakeAtRef.current = false;
    }, 2200);
    const ack = buildWakeAcknowledgement(
      profile.personal.gender,
      profile.personal.preferredLanguage
    );
    awaitingCommandRef.current = true;
    setAwaitingCommand(true);
    setStatusLabel(ack);
    speakingRef.current = true;
    voice.stopListening();
    speakAssistantResponse({
      text: ack,
      language: profile.personal.preferredLanguage,
      speechSpeed: profile.interfacePrefs.speechSpeed,
      onDone: () => {
        speakingRef.current = false;
        if (enabled && voice.available) {
          void voice.startListening();
        }
      },
      onStopped: () => {
        speakingRef.current = false;
      },
    });
  };

  const voice = useVoiceRecognition({
    lang: getSpeechLocale(profile.personal.preferredLanguage),
    continuous: true,
    silentIfNotGranted: true,
    onPartialResult: (partial) => {
      if (!busyRef.current && !speakingRef.current && !awaitingCommandRef.current) {
        if (isWakeWordOnly(partial)) {
          triggerWakeAck();
        }
      }
    },
    onFinalResult: (transcript) => {
      const text = transcript.trim();
      if (!text || busyRef.current) return;

      // Wake word detected anywhere in the app
      if (isWakeWordOnly(text)) {
        triggerWakeAck();
        return;
      }

      // Either user spoke "Hey Margdarshan <command>" in one breath OR followed up after "Yes, sir/ma'am."
      const stripped = stripWakeWordPrefix(text);
      const hadWakePrefix = stripped.length > 0 && stripped.length < text.length;
      if (!awaitingCommandRef.current && !hadWakePrefix) {
        return;
      }

      const command = hadWakePrefix ? stripped : text;
      awaitingCommandRef.current = false;
      setAwaitingCommand(false);
      busyRef.current = true;
      setStatusLabel(`Running: "${command}"`);

      void (async () => {
        try {
          const outcome = await askMargdarshanAssistant({
            message: command,
            history: [],
            profile,
            journeyDraft,
            navigationState,
            latestComputedRoutes,
          });
          let replyText = outcome.reply;
          if (
            outcome.action.type !== 'NONE' &&
            outcome.action.type !== 'CREATE_REPORT' &&
            actionBridgeRef.current
          ) {
            const chain: AppActionPayload[] = [
              outcome.action as AppActionPayload,
              ...((outcome.action.followUpActions ?? []) as AppActionPayload[]),
            ];
            const summaries: string[] = [];
            for (const step of chain) {
              const res = await executeAppAction(step, actionBridgeRef.current);
              if (res.summary) summaries.push(res.summary);
            }
            if (summaries.length > 0 && outcome.source === 'OFFLINE_FALLBACK') {
              replyText = summaries.join(' ');
            }
          }
          setStatusLabel(replyText);
          speakingRef.current = true;
          speakAssistantResponse({
            text: replyText,
            language: profile.personal.preferredLanguage,
            speechSpeed: profile.interfacePrefs.speechSpeed,
            onDone: () => {
              speakingRef.current = false;
              setStatusLabel(null);
              busyRef.current = false;
            },
            onStopped: () => {
              speakingRef.current = false;
              busyRef.current = false;
            },
          });
        } catch {
          speakingRef.current = false;
          setStatusLabel(null);
          busyRef.current = false;
        }
      })();
    },
    onError: () => {
      // Keep awaitingCommandRef if we just said "Yes, sir." so next restart captures command
    },
  });

  useEffect(() => {
    if (!enabled || !voice.available) {
      voice.stopListening();
      return;
    }

    let cancelled = false;
    const tryStart = async () => {
      if (
        cancelled ||
        voice.listening ||
        busyRef.current ||
        speakingRef.current ||
        AppState.currentState !== 'active'
      ) {
        return;
      }
      const started = await voice.startListening();
      if (!cancelled) {
        setNeedsMicPermission(!started);
      }
    };

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && enabled && !cancelled) {
        void tryStart();
      } else if (state !== 'active') {
        voice.stopListening();
      }
    });

    const interval = setInterval(() => {
      if (!voice.listening && !busyRef.current && !speakingRef.current) {
        void tryStart();
      }
    }, 1500);

    void tryStart();
    return () => {
      cancelled = true;
      clearInterval(interval);
      sub.remove();
      voice.stopListening();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, voice.available, voice.listening]);

  if (!awaitingCommand && !statusLabel && !needsMicPermission) {
    return null;
  }

  if (needsMicPermission && !awaitingCommand && !statusLabel && enabled && voice.available) {
    return (
      <View pointerEvents="box-none" style={styles.bannerWrap}>
        <Pressable
          onPress={async () => {
            const expoGlobal = globalThis as {
              expo?: { modules?: Record<string, { requestPermissionsAsync?: () => Promise<{ granted: boolean }> }> };
            };
            const mod = expoGlobal.expo?.modules?.ExpoSpeechRecognition;
            if (mod?.requestPermissionsAsync) {
              const res = await mod.requestPermissionsAsync();
              if (res.granted) {
                setNeedsMicPermission(false);
                void voice.startListening();
              }
            }
          }}
          style={[styles.banner, { backgroundColor: theme.colors.primary }]}
        >
          <Ionicons name="mic-outline" size={18} color={theme.colors.primaryText} />
          <Text style={{ flex: 1, color: theme.colors.primaryText, fontSize: 13, fontWeight: '700' }}>
            Tap to enable &ldquo;Hey Aira&rdquo; voice wake
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View pointerEvents="box-none" style={styles.bannerWrap}>
      <View
        style={[
          styles.banner,
          {
            backgroundColor: theme.colors.primary,
          },
        ]}
      >
        <Ionicons name="mic" size={18} color={theme.colors.primaryText} />
        <Text
          numberOfLines={2}
          style={{
            flex: 1,
            color: theme.colors.primaryText,
            fontSize: 13,
            fontWeight: '700',
          }}
        >
          {statusLabel || 'Listening for your command...'}
        </Text>
        <Pressable
          onPress={() => {
            awaitingCommandRef.current = false;
            busyRef.current = false;
            setAwaitingCommand(false);
            setStatusLabel(null);
            stopAllVoiceOutput();
            voice.stopListening();
          }}
          accessibilityRole="button"
          accessibilityLabel="Dismiss voice agent"
        >
          <Ionicons name="close" size={18} color={theme.colors.primaryText} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bannerWrap: {
    position: 'absolute',
    top: 46,
    left: 16,
    right: 16,
    zIndex: 999,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
});
