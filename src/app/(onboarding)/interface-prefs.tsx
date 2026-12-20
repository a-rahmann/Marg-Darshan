import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StepProgressHeader } from '../../components/StepProgressHeader';
import { AccessibleButton } from '../../components/AccessibleButton';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { FontSizeScale } from '../../types/domain';
import { getTranslations } from '../../i18n';

const FONT_SCALES: { value: FontSizeScale; label: string }[] = [
  { value: 'STANDARD', label: 'Standard' },
  { value: 'LARGE', label: 'Large' },
  { value: 'EXTRA_LARGE', label: 'Extra Large' },
];

const SPEECH_SPEEDS: { value: number; label: string }[] = [
  { value: 0.75, label: '0.75x Slow' },
  { value: 1.0, label: '1.0x Normal' },
  { value: 1.25, label: '1.25x Fast' },
];

function ToggleRow({
  label,
  value,
  onChange,
  isLast = false,
}: {
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
  isLast?: boolean;
}) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        styles.toggleRow,
        !isLast && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.colors.border,
        },
      ]}
    >
      <Text
        style={{
          flex: 1,
          color: theme.colors.textPrimary,
          fontSize: 14,
          fontWeight: '600',
          marginRight: 12,
        }}
      >
        {label}
      </Text>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} />
    </View>
  );
}

export default function InterfacePreferencesScreen() {
  const theme = useAppTheme();
  const { profile, updateInterfaceDraft } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);
  const prefs = profile.interfacePrefs;

  const groupStyle = [
    styles.groupCard,
    { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
  ];

  return (
    <ScreenContainer>
      <StepProgressHeader
        step={5}
        totalSteps={6}
        title={t.onboarding.interfaceTitle}
        subtitle="Changes apply immediately so you can preview comfort and contrast."
        onBack={() => router.back()}
      />

      <Text style={[styles.heading, { color: theme.colors.textPrimary }]}>
        Visual preferences
      </Text>
      <View style={groupStyle}>
        <Text style={[styles.subLabel, { color: theme.colors.textSecondary }]}>
          Text size
        </Text>
        <View style={styles.pillRow}>
          {FONT_SCALES.map((opt) => {
            const active = prefs.fontSizeScale === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => updateInterfaceDraft({ fontSizeScale: opt.value })}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active
                      ? theme.colors.primary
                      : theme.colors.background,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? theme.colors.primaryText : theme.colors.textPrimary,
                    fontSize: 12.5,
                    fontWeight: '700',
                  }}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ height: 10 }} />
        <ToggleRow
          label="Bold typography"
          value={prefs.fontBoldness}
          onChange={(fontBoldness) => updateInterfaceDraft({ fontBoldness })}
        />
        <ToggleRow
          label="High contrast mode"
          value={prefs.highContrast}
          onChange={(highContrast) => updateInterfaceDraft({ highContrast })}
        />
        <ToggleRow
          label="Large touch buttons"
          value={prefs.largeButtons}
          onChange={(largeButtons) => updateInterfaceDraft({ largeButtons })}
        />
        <ToggleRow
          label="Simplified interface"
          value={prefs.simplifiedInterface}
          onChange={(simplifiedInterface) => updateInterfaceDraft({ simplifiedInterface })}
        />
        <ToggleRow
          label="Screen-reader hints"
          value={prefs.screenReaderOptimized}
          onChange={(screenReaderOptimized) =>
            updateInterfaceDraft({ screenReaderOptimized })
          }
          isLast
        />
      </View>

      <Text style={[styles.heading, { color: theme.colors.textPrimary }]}>
        Communication preferences
      </Text>
      <View style={groupStyle}>
        <ToggleRow
          label="Voice guidance"
          value={prefs.voiceGuidance}
          onChange={(voiceGuidance) => updateInterfaceDraft({ voiceGuidance })}
        />
        <ToggleRow
          label="Text guidance"
          value={prefs.textGuidance}
          onChange={(textGuidance) => updateInterfaceDraft({ textGuidance })}
        />
        <ToggleRow
          label="Visual guidance"
          value={prefs.visualGuidance}
          onChange={(visualGuidance) => updateInterfaceDraft({ visualGuidance })}
        />
        <ToggleRow
          label="Voice assistant enabled"
          value={prefs.voiceAssistantEnabled}
          onChange={(voiceAssistantEnabled) =>
            updateInterfaceDraft({ voiceAssistantEnabled })
          }
        />
        <Text
          style={[
            styles.subLabel,
            { color: theme.colors.textSecondary, marginTop: 10 },
          ]}
        >
          Voice speed
        </Text>
        <View style={styles.pillRow}>
          {SPEECH_SPEEDS.map((opt) => {
            const active = prefs.speechSpeed === opt.value;
            return (
              <Pressable
                key={String(opt.value)}
                onPress={() => updateInterfaceDraft({ speechSpeed: opt.value })}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active
                      ? theme.colors.primary
                      : theme.colors.background,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? theme.colors.primaryText : theme.colors.textPrimary,
                    fontSize: 12.5,
                    fontWeight: '700',
                  }}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Text style={[styles.heading, { color: theme.colors.textPrimary }]}>
        Navigation alerts
      </Text>
      <View style={groupStyle}>
        <ToggleRow
          label="Vibration alerts"
          value={prefs.vibrationEnabled}
          onChange={(vibrationEnabled) => updateInterfaceDraft({ vibrationEnabled })}
        />
        <ToggleRow
          label="Audio alerts"
          value={prefs.audioAlerts}
          onChange={(audioAlerts) => updateInterfaceDraft({ audioAlerts })}
        />
        <ToggleRow
          label="Visual alerts"
          value={prefs.visualAlerts}
          onChange={(visualAlerts) => updateInterfaceDraft({ visualAlerts })}
        />
        <ToggleRow
          label="Missed-turn reminders"
          value={prefs.missedTurnReminders}
          onChange={(missedTurnReminders) => updateInterfaceDraft({ missedTurnReminders })}
        />
        <ToggleRow
          label="Approaching-stop reminders"
          value={prefs.approachingStopReminders}
          onChange={(approachingStopReminders) =>
            updateInterfaceDraft({ approachingStopReminders })
          }
          isLast
        />
      </View>

      <View style={{ height: theme.spacing.sm }} />
      <AccessibleButton
        label={t.onboarding.next}
        onPress={() => router.push('/(onboarding)/review')}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: 15.5,
    fontWeight: '800',
    marginTop: 10,
    marginBottom: 8,
  },
  subLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  groupCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 8,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 6,
  },
  pill: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
});
