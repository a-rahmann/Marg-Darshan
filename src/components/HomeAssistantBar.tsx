import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../theme/ThemeContext';
import { useAppState } from '../context/AppContext';
import { useVoiceRecognition } from '../services/voice/speechRecognitionService';
import {
  speakAssistantResponse,
  stopAllVoiceOutput,
} from '../services/voice/voicePipelineService';
import { askMargdarshanAssistant } from '../services/assistant/assistantService';
import {
  AppActionContextBridge,
  AppActionPayload,
  executeAppAction,
} from '../services/assistant/appActionRegistry';
import { getSpeechLocale, getTranslations } from '../i18n';

export function HomeAssistantBar() {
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

  const t = getTranslations(profile.personal.preferredLanguage);
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [replyText, setReplyText] = useState<string | null>(null);
  const [expandAnim] = useState(() => new Animated.Value(0));
  const [pulseAnim] = useState(() => new Animated.Value(1));

  const bridge: AppActionContextBridge = {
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

  const runCommand = async (cmd: string) => {
    const clean = cmd.trim();
    if (!clean || busy) return;
    setBusy(true);
    setText('');
    try {
      const outcome = await askMargdarshanAssistant({
        message: clean,
        history: [],
        profile,
        journeyDraft,
        navigationState,
        latestComputedRoutes,
      });
      let finalReply = outcome.reply;
      if (outcome.action.type !== 'NONE' && outcome.action.type !== 'CREATE_REPORT') {
        const chain: AppActionPayload[] = [
          outcome.action as AppActionPayload,
          ...((outcome.action.followUpActions ?? []) as AppActionPayload[]),
        ];
        const summaries: string[] = [];
        for (const step of chain) {
          const res = await executeAppAction(step, bridge);
          if (res.summary) summaries.push(res.summary);
        }
        if (summaries.length > 0 && outcome.source === 'OFFLINE_FALLBACK') {
          finalReply = summaries.join(' ');
        }
      }
      setReplyText(finalReply);
      speakAssistantResponse({
        text: finalReply,
        language: profile.personal.preferredLanguage,
        speechSpeed: profile.interfacePrefs.speechSpeed,
      });
    } finally {
      setBusy(false);
    }
  };

  const voice = useVoiceRecognition({
    lang: getSpeechLocale(profile.personal.preferredLanguage),
    onPartialResult: (partial) => setText(partial),
    onFinalResult: (finalText) => {
      void runCommand(finalText);
    },
  });

  useEffect(() => {
    Animated.spring(expandAnim, {
      toValue: expanded ? 1 : 0,
      useNativeDriver: false,
      friction: 8,
      tension: 65,
    }).start();
  }, [expanded, expandAnim]);

  useEffect(() => {
    if (!voice.listening) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.18,
          duration: 550,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 550,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [voice.listening, pulseAnim]);

  if (!expanded) {
    return (
      <Pressable
        onPress={() => setExpanded(true)}
        accessibilityRole="button"
        accessibilityLabel="Open Aira Assistant"
        style={({ pressed }) => [
          styles.collapsedFab,
          {
            backgroundColor: theme.colors.primary,
            opacity: pressed ? 0.88 : 1,
          },
        ]}
      >
        <Ionicons name="sparkles" size={22} color={theme.colors.primaryText} />
      </Pressable>
    );
  }

  return (
    <Animated.View
      style={[
        styles.expandedWrap,
        {
          opacity: expandAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [0.4, 1],
          }),
        },
      ]}
    >
      {replyText ? (
        <View
          style={[
            styles.replyBubble,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Text
            numberOfLines={3}
            style={{ flex: 1, color: theme.colors.textPrimary, fontSize: 12.5 }}
          >
            {replyText}
          </Text>
          <Pressable
            onPress={() => {
              setReplyText(null);
              stopAllVoiceOutput();
            }}
            hitSlop={8}
          >
            <Ionicons name="close" size={16} color={theme.colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      <View
        style={[
          styles.inputBar,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.primary,
          },
        ]}
      >
        <Pressable
          onPress={() => {
            voice.stopListening();
            setExpanded(false);
          }}
          accessibilityLabel={t.common.close}
          style={styles.closeMiniBtn}
        >
          <Ionicons name="chevron-down" size={18} color={theme.colors.textSecondary} />
        </Pressable>

        <TextInput
          value={text}
          onChangeText={setText}
          onFocus={() => {
            if (voice.listening) {
              voice.stopListening();
            }
          }}
          onSubmitEditing={() => void runCommand(text)}
          placeholder={t.assistant.askPlaceholder}
          placeholderTextColor={theme.colors.textSecondary}
          returnKeyType="send"
          style={[styles.textInput, { color: theme.colors.textPrimary }]}
        />

        {busy ? (
          <ActivityIndicator size="small" color={theme.colors.primary} style={{ marginRight: 6 }} />
        ) : text.trim().length > 0 ? (
          <Pressable
            onPress={() => void runCommand(text)}
            accessibilityLabel={t.assistant.sendMessage}
            style={[styles.circleActionBtn, { backgroundColor: theme.colors.primary }]}
          >
            <Ionicons name="arrow-up" size={18} color={theme.colors.primaryText} />
          </Pressable>
        ) : (
          <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
            <Pressable
              onPress={() => {
                stopAllVoiceOutput();
                if (voice.listening) {
                  voice.stopListening();
                } else {
                  void voice.startListening();
                }
              }}
              accessibilityLabel={voice.listening ? t.assistant.listening : t.assistant.tapToSpeak}
              style={[
                styles.circleActionBtn,
                {
                  backgroundColor: voice.listening
                    ? theme.colors.danger
                    : theme.colors.primary,
                },
              ]}
            >
              <Ionicons
                name={voice.listening ? 'stop' : 'mic'}
                size={18}
                color={theme.colors.primaryText}
              />
            </Pressable>
          </Animated.View>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  collapsedFab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  expandedWrap: {
    flex: 1,
    marginLeft: 10,
    gap: 6,
  },
  replyBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    elevation: 6,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 26,
    borderWidth: 1.5,
    paddingLeft: 8,
    paddingRight: 5,
    minHeight: 48,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  closeMiniBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  circleActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
