import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StepProgressHeader } from '../../components/StepProgressHeader';
import { ChoiceGroup, ChoiceItem } from '../../components/ChoiceGroup';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import {
  MobilityAidType,
  MobilityPreferences,
  StairSlopePreference,
} from '../../types/domain';
import { en } from '../../i18n/en';

const WALK_DISTANCES: ChoiceItem<MobilityPreferences['walkingDistanceLimitMeters']>[] = [
  { value: 100, label: '100 metres' },
  { value: 300, label: '300 metres' },
  { value: 500, label: '500 metres' },
  { value: 1000, label: '1 kilometre' },
  { value: 2000, label: 'More than 1 kilometre' },
];

const STAIR_SLOPE_OPTIONS: ChoiceItem<StairSlopePreference>[] = [
  { value: 'YES', label: 'Yes' },
  { value: 'WITH_DIFFICULTY', label: 'With difficulty' },
  { value: 'NO', label: 'No' },
];

const AID_OPTIONS: ChoiceItem<MobilityAidType>[] = [
  { value: 'NONE', label: 'None' },
  { value: 'WALKING_STICK', label: 'Walking stick' },
  { value: 'WALKER', label: 'Walker' },
  { value: 'WHEELCHAIR', label: 'Wheelchair' },
  { value: 'OTHER', label: 'Other' },
];

const YES_NO: ChoiceItem<'YES' | 'NO'>[] = [
  { value: 'YES', label: 'Yes' },
  { value: 'NO', label: 'No' },
];

function SectionLabel({ text }: { text: string }) {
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
      {text}
    </Text>
  );
}

export default function MobilityAssessmentScreen() {
  const theme = useAppTheme();
  const { profile, updateMobilityDraft } = useAppState();
  const m = profile.mobility;

  return (
    <ScreenContainer>
      <StepProgressHeader
        step={4}
        totalSteps={6}
        title={en.onboarding.mobilityTitle}
        subtitle={en.onboarding.mobilityDisclaimer}
        onBack={() => router.back()}
      />

      <SectionLabel text="1. How far can you comfortably walk?" />
      <ChoiceGroup
        items={WALK_DISTANCES}
        selectedValues={[m.walkingDistanceLimitMeters]}
        onToggle={(walkingDistanceLimitMeters) =>
          updateMobilityDraft({ walkingDistanceLimitMeters })
        }
      />

      <SectionLabel text="2. Can you use stairs?" />
      <ChoiceGroup
        items={STAIR_SLOPE_OPTIONS}
        selectedValues={[m.stairPreference]}
        onToggle={(stairPreference) => updateMobilityDraft({ stairPreference })}
      />

      <SectionLabel text="3. Can you walk on slopes?" />
      <ChoiceGroup
        items={STAIR_SLOPE_OPTIONS}
        selectedValues={[m.slopePreference]}
        onToggle={(slopePreference) => updateMobilityDraft({ slopePreference })}
      />

      <SectionLabel text="4. Do you use any walking assistance?" />
      <ChoiceGroup
        items={AID_OPTIONS}
        selectedValues={[m.mobilityAid]}
        onToggle={(mobilityAid) => updateMobilityDraft({ mobilityAid })}
      />
      {m.mobilityAid === 'OTHER' ? (
        <View style={{ marginTop: 12 }}>
          <AccessibleInput
            label="Specify assistance type"
            value={m.mobilityAidOther ?? ''}
            onChangeText={(mobilityAidOther) =>
              updateMobilityDraft({ mobilityAidOther })
            }
            placeholder="e.g., Crutches"
          />
        </View>
      ) : null}

      <SectionLabel text="5. Do you require frequent rest breaks?" />
      <ChoiceGroup
        items={YES_NO}
        selectedValues={[m.requiresFrequentRestBreaks ? 'YES' : 'NO']}
        onToggle={(v) =>
          updateMobilityDraft({ requiresFrequentRestBreaks: v === 'YES' })
        }
      />

      <SectionLabel text="6. Would you prefer routes with less walking?" />
      <ChoiceGroup
        items={YES_NO}
        selectedValues={[m.preferLessWalking ? 'YES' : 'NO']}
        onToggle={(v) => updateMobilityDraft({ preferLessWalking: v === 'YES' })}
      />

      <View style={{ height: theme.spacing.lg }} />
      <AccessibleButton
        label={en.onboarding.next}
        onPress={() => router.push('/(onboarding)/interface-prefs')}
      />
    </ScreenContainer>
  );
}
