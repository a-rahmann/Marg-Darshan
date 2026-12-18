import React from 'react';
import { Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StepProgressHeader } from '../../components/StepProgressHeader';
import { ChoiceGroup, ChoiceItem } from '../../components/ChoiceGroup';
import { AccessibleButton } from '../../components/AccessibleButton';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { FontSizeScale } from '../../types/domain';
import { triggerNavigationHaptic } from '../../services/navigation/haptics';
import { en } from '../../i18n/en';

const FONT_SCALES: ChoiceItem<FontSizeScale>[] = [
  { value: 'STANDARD', label: 'Standard text size' },
  { value: 'LARGE', label: 'Large text size' },
  { value: 'EXTRA_LARGE', label: 'Extra large text size' },
];

const SPEECH_SPEEDS: ChoiceItem<number>[] = [
  { value: 0.75, label: 'Slower (0.75x)' },
  { value: 1.0, label: 'Normal (1.0x)' },
  { value: 1.25, label: 'Faster (1.25x)' },
];

function ToggleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
}) {
  const theme = useAppTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.border,
        borderWidth: theme.highContrast ? 2 : 1,
        borderRadius: theme.radii.md,
        padding: theme.spacing.md,
        marginBottom: theme.spacing.sm,
      }}
    >
      <Text
        style={{
          flex: 1,
          color: theme.colors.textPrimary,
          fontSize: theme.typography.body,
          fontWeight: theme.typography.weightMedium,
          marginRight: 12,
        }}
      >
        {label}
      </Text>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} />
    </View>
  );
}

function SectionHeading({ title }: { title: string }) {
  const theme = useAppTheme();
  return (
    <Text
      style={{
        color: theme.colors.textPrimary,
        fontSize: theme.typography.subheading,
        fontWeight: theme.typography.weightBold,
        marginTop: theme.spacing.lg,
        marginBottom: theme.spacing.sm,
      }}
    >
      {title}
    </Text>
  );
}

export default function InterfacePreferencesScreen() {
  const theme = useAppTheme();
  const { profile, updateInterfaceDraft } = useAppState();
  const prefs = profile.interfacePrefs;

  return (
    <ScreenContainer>
      <StepProgressHeader
        step={5}
        totalSteps={6}
        title={en.onboarding.interfaceTitle}
        subtitle="Changes apply immediately so you can preview comfort and contrast."
        onBack={() => router.back()}
      />

      <SectionHeading title="Visual preferences" />
      <ChoiceGroup
        items={FONT_SCALES}
        selectedValues={[prefs.fontSizeScale]}
        onToggle={(fontSizeScale) => updateInterfaceDraft({ fontSizeScale })}
      />
      <View style={{ height: theme.spacing.sm }} />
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
        label="Screen-reader compatibility hints"
        value={prefs.screenReaderOptimized}
        onChange={(screenReaderOptimized) =>
          updateInterfaceDraft({ screenReaderOptimized })
        }
      />

      <SectionHeading title="Communication preferences" />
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
      <ChoiceGroup
        items={SPEECH_SPEEDS}
        selectedValues={[prefs.speechSpeed]}
        onToggle={(speechSpeed) => updateInterfaceDraft({ speechSpeed })}
      />

      <SectionHeading title="Notification preferences" />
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
      />

      <AccessibleButton
        label="Test turn vibration pattern"
        variant="outline"
        onPress={() =>
          void triggerNavigationHaptic('APPROACHING_TURN', prefs.vibrationEnabled)
        }
      />
      <View style={{ height: theme.spacing.md }} />
      <AccessibleButton
        label={en.onboarding.next}
        onPress={() => router.push('/(onboarding)/review')}
      />
    </ScreenContainer>
  );
}
