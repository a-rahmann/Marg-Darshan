import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ScreenContainer } from '../../components/ScreenContainer';
import { StepProgressHeader } from '../../components/StepProgressHeader';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import {
  MobilityAidType,
  MobilityPreferences,
  StairSlopePreference,
} from '../../types/domain';
import { getTranslations } from '../../i18n';

const WALK_DISTANCES: { value: MobilityPreferences['walkingDistanceLimitMeters']; label: string }[] = [
  { value: 100, label: '100m' },
  { value: 300, label: '300m' },
  { value: 500, label: '500m' },
  { value: 1000, label: '1 km' },
  { value: 2000, label: '> 1 km' },
];

const STAIR_SLOPE_OPTIONS: { value: StairSlopePreference; label: string }[] = [
  { value: 'YES', label: 'Yes' },
  { value: 'WITH_DIFFICULTY', label: 'With difficulty' },
  { value: 'NO', label: 'No' },
];

const AID_OPTIONS: {
  value: MobilityAidType;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: 'NONE', label: 'None', icon: 'walk-outline' },
  { value: 'WALKING_STICK', label: 'Walking stick', icon: 'git-commit-outline' },
  { value: 'WALKER', label: 'Walker', icon: 'accessibility-outline' },
  { value: 'WHEELCHAIR', label: 'Wheelchair', icon: 'accessibility' },
  { value: 'OTHER', label: 'Other', icon: 'ellipsis-horizontal-circle-outline' },
];

function SegmentedPills<T extends string | number>({
  items,
  selected,
  onSelect,
}: {
  items: { value: T; label: string }[];
  selected: T;
  onSelect: (v: T) => void;
}) {
  const theme = useAppTheme();
  const wrapChips = items.length > 3;
  return (
    <View style={wrapChips ? styles.pillWrapRow : styles.pillRow}>
      {items.map((item) => {
        const active = item.value === selected;
        return (
          <Pressable
            key={String(item.value)}
            onPress={() => onSelect(item.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={[
              wrapChips ? styles.pillChip : styles.pill,
              {
                backgroundColor: active ? theme.colors.primary : theme.colors.surface,
                borderColor: active ? theme.colors.primary : theme.colors.border,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit={!wrapChips}
              minimumFontScale={0.85}
              style={{
                color: active ? theme.colors.primaryText : theme.colors.textPrimary,
                fontSize: 12.5,
                fontWeight: '700',
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function MobilityAssessmentScreen() {
  const theme = useAppTheme();
  const { profile, updateMobilityDraft } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);
  const m = profile.mobility;

  const cardStyle = [
    styles.sectionCard,
    { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
  ];
  const labelStyle = {
    color: theme.colors.textPrimary,
    fontSize: 14,
    fontWeight: '700' as const,
    marginBottom: 8,
  };

  return (
    <ScreenContainer>
      <StepProgressHeader
        step={4}
        totalSteps={6}
        title={t.onboarding.mobilityTitle}
        subtitle={t.onboarding.mobilityDisclaimer}
        onBack={() => router.back()}
      />

      <View style={cardStyle}>
        <Text style={labelStyle}>1. Comfortable walking distance</Text>
        <SegmentedPills
          items={WALK_DISTANCES}
          selected={m.walkingDistanceLimitMeters}
          onSelect={(walkingDistanceLimitMeters) =>
            updateMobilityDraft({ walkingDistanceLimitMeters })
          }
        />
      </View>

      <View style={cardStyle}>
        <Text style={labelStyle}>2. Can you use stairs?</Text>
        <SegmentedPills
          items={STAIR_SLOPE_OPTIONS}
          selected={m.stairPreference}
          onSelect={(stairPreference) => updateMobilityDraft({ stairPreference })}
        />
        <Text style={[labelStyle, { marginTop: 14 }]}>3. Can you walk on slopes?</Text>
        <SegmentedPills
          items={STAIR_SLOPE_OPTIONS}
          selected={m.slopePreference}
          onSelect={(slopePreference) => updateMobilityDraft({ slopePreference })}
        />
      </View>

      <View style={cardStyle}>
        <Text style={labelStyle}>4. Walking assistance</Text>
        <View style={styles.aidGrid}>
          {AID_OPTIONS.map((aid) => {
            const active = m.mobilityAid === aid.value;
            return (
              <Pressable
                key={aid.value}
                onPress={() => updateMobilityDraft({ mobilityAid: aid.value })}
                style={[
                  styles.aidChip,
                  {
                    backgroundColor: active
                      ? theme.colors.accentSurface
                      : theme.colors.background,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                    borderWidth: active ? 2 : 1,
                  },
                ]}
              >
                <Ionicons
                  name={aid.icon}
                  size={16}
                  color={active ? theme.colors.primary : theme.colors.textSecondary}
                />
                <Text
                  style={{
                    color: active ? theme.colors.primary : theme.colors.textPrimary,
                    fontSize: 12.5,
                    fontWeight: active ? '700' : '600',
                  }}
                >
                  {aid.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {m.mobilityAid === 'OTHER' ? (
          <View style={{ marginTop: 10 }}>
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
      </View>

      <View style={cardStyle}>
        <Text style={labelStyle}>5. Frequent rest breaks needed?</Text>
        <SegmentedPills
          items={[
            { value: 'YES', label: 'Yes' },
            { value: 'NO', label: 'No' },
          ]}
          selected={m.requiresFrequentRestBreaks ? 'YES' : 'NO'}
          onSelect={(v) =>
            updateMobilityDraft({ requiresFrequentRestBreaks: v === 'YES' })
          }
        />

        <Text style={[labelStyle, { marginTop: 14 }]}>6. Prefer routes with less walking?</Text>
        <SegmentedPills
          items={[
            { value: 'YES', label: 'Yes' },
            { value: 'NO', label: 'No' },
          ]}
          selected={m.preferLessWalking ? 'YES' : 'NO'}
          onSelect={(v) => updateMobilityDraft({ preferLessWalking: v === 'YES' })}
        />
      </View>

      <View style={{ height: theme.spacing.sm }} />
      <AccessibleButton
        label={t.onboarding.next}
        onPress={() => router.push('/(onboarding)/interface-prefs')}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 6,
  },
  pill: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pillChip: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aidGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  aidChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
});
