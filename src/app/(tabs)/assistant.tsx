import React, { useState } from 'react';
import { Text, View } from 'react-native';
import * as Speech from 'expo-speech';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { getSpeechLocale } from '../../i18n';

interface ChatMessage {
  id: string;
  sender: 'USER' | 'ASSISTANT';
  text: string;
}

export default function AssistantScreen() {
  const theme = useAppTheme();
  const { profile, updateJourneyDraft } = useAppState();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      sender: 'ASSISTANT',
      text: `Hello${profile.personal.fullName ? ` ${profile.personal.fullName.split(' ')[0]}` : ''}. I am Margdarshan Assistant. Ask me to plan a trip or explain your saved accessibility profile. (Phase 5 connects Amazon Bedrock & "Hey Margdarshan" wake-word.)`,
    },
  ]);

  const speak = (text: string) => {
    if (!profile.interfacePrefs.voiceAssistantEnabled) return;
    Speech.stop();
    Speech.speak(text, {
      language: getSpeechLocale(profile.personal.preferredLanguage),
      rate: profile.interfacePrefs.speechSpeed,
    });
  };

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'USER',
      text: trimmed,
    };

    const lower = trimmed.toLowerCase();
    let reply =
      'I can open the Journey Planner with your saved accessibility profile or read your current mobility limits. Live conversational routing via Bedrock connects in Phase 5.';

    if (lower.includes('profile') || lower.includes('walk') || lower.includes('stair')) {
      reply = `Your saved profile limits walking to ${profile.mobility.walkingDistanceLimitMeters}m, stair preference "${profile.mobility.stairPreference}", and mobility aid "${profile.mobility.mobilityAid}".`;
    } else if (lower.includes('route') || lower.includes('go to') || lower.includes('plan')) {
      updateJourneyDraft({ destinationQuery: trimmed });
      reply =
        'I have pre-filled your request in the Smart Journey Planner. Tap "Open Journey Planner" below to compare routes.';
    }

    const botMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      sender: 'ASSISTANT',
      text: reply,
    };
    setMessages((prev) => [...prev, userMsg, botMsg]);
    setInput('');
    speak(reply);
  };

  return (
    <ScreenContainer showDevNotice>
      <Text
        accessibilityRole="header"
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.title,
          fontWeight: theme.typography.weightBold,
        }}
      >
        Margdarshan Assistant
      </Text>
      <View style={{ marginTop: 6, marginBottom: theme.spacing.md }}>
        <StatusBadge
          label={`Wake-word "Hey Margdarshan": ${profile.interfacePrefs.wakeWordEnabled ? 'Opted in (Phase 5)' : 'Disabled'}`}
          tone="info"
        />
      </View>

      <View style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.lg }}>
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

      <AccessibleInput
        label="Ask Margdarshan Assistant"
        value={input}
        onChangeText={setInput}
        placeholder="e.g., Plan a step-free route to Secunderabad Station"
        onSubmitEditing={handleSend}
      />
      <AccessibleButton label="Send message" onPress={handleSend} />
      <View style={{ height: theme.spacing.sm }} />
      <AccessibleButton
        label="Open Journey Planner"
        variant="outline"
        onPress={() => router.push('/journey/planner')}
      />
    </ScreenContainer>
  );
}
