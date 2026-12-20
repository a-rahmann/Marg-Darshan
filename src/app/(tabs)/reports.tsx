import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { ReportVerificationStatus } from '../../types/domain';
import { getTranslations } from '../../i18n';

const STATUS_TONE: Record<
  ReportVerificationStatus,
  'success' | 'warning' | 'danger' | 'neutral' | 'info'
> = {
  CONFIRMED: 'success',
  PENDING: 'warning',
  DISPUTED: 'danger',
  RESOLVED: 'info',
  EXPIRED: 'neutral',
};

function iconForIssue(cat: string): { icon: keyof typeof Ionicons.glyphMap; bg: string; fg: string } {
  if (cat.includes('LIFT')) return { icon: 'swap-vertical', bg: '#FEE2E2', fg: '#DC2626' };
  if (cat.includes('RAMP')) return { icon: 'trending-up', bg: '#FEF3C7', fg: '#D97706' };
  if (cat.includes('CONSTRUCTION')) return { icon: 'construct', bg: '#FFEDD5', fg: '#EA580C' };
  if (cat.includes('FOOTPATH') || cat.includes('UNEVEN')) {
    return { icon: 'walk', bg: '#E0F2FE', fg: '#0284C7' };
  }
  return { icon: 'alert-circle', bg: '#F3E8FF', fg: '#7C3AED' };
}

export default function ReportsScreen() {
  const theme = useAppTheme();
  const { profile, reports } = useAppState();
  const t = getTranslations(profile.personal.preferredLanguage);
  const [filter, setFilter] = useState<'ALL' | 'CONFIRMED' | 'PENDING'>('ALL');

  const filteredReports = useMemo(() => {
    if (filter === 'ALL') return reports;
    return reports.filter((r) => r.verificationStatus === filter);
  }, [filter, reports]);

  return (
    <ScreenContainer contentStyle={{ paddingBottom: 100 }}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text
            accessibilityRole="header"
            style={{
              color: theme.colors.textPrimary,
              fontSize: theme.typography.title,
              fontWeight: theme.typography.weightBold,
            }}
          >
            {t.tabs.reports}
          </Text>
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: 13,
              marginTop: 2,
            }}
          >
            Verified community obstacle & accessibility updates
          </Text>
        </View>
      </View>

      <View style={{ marginVertical: theme.spacing.sm }}>
        <AccessibleButton
          label="Report an accessibility obstacle"
          onPress={() => router.push('/reports/submit')}
        />
      </View>

      <View style={styles.filterRow}>
        {(
          [
            { id: 'ALL', label: `All (${reports.length})` },
            {
              id: 'CONFIRMED',
              label: `Confirmed (${reports.filter((r) => r.verificationStatus === 'CONFIRMED').length})`,
            },
            {
              id: 'PENDING',
              label: `Pending (${reports.filter((r) => r.verificationStatus === 'PENDING').length})`,
            },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setFilter(tab.id)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active
                    ? theme.colors.primary
                    : theme.colors.surface,
                  borderColor: active ? theme.colors.primary : theme.colors.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  color: active ? theme.colors.primaryText : theme.colors.textPrimary,
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {filteredReports.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Ionicons name="shield-checkmark-outline" size={34} color={theme.colors.primary} />
          <Text
            style={{
              color: theme.colors.textPrimary,
              fontSize: theme.typography.subheading,
              fontWeight: theme.typography.weightBold,
              marginTop: 8,
            }}
          >
            No active barrier reports
          </Text>
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: 13,
              textAlign: 'center',
              marginTop: 4,
            }}
          >
            Paths look clear! Tap above anytime to report a broken lift, blocked footpath, or missing ramp.
          </Text>
        </View>
      ) : (
        filteredReports.map((rep) => {
          const visual = iconForIssue(rep.issueCategory);
          return (
            <View
              key={rep.id}
              style={[
                styles.reportCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  borderWidth: theme.highContrast ? 2 : 1,
                },
              ]}
            >
              <View style={styles.cardTopRow}>
                <View style={[styles.catCircle, { backgroundColor: visual.bg }]}>
                  <Ionicons name={visual.icon} size={20} color={visual.fg} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: theme.colors.textPrimary,
                      fontSize: theme.typography.body,
                      fontWeight: theme.typography.weightBold,
                    }}
                  >
                    {rep.locationLabel}
                  </Text>
                  <Text
                    style={{
                      color: theme.colors.textSecondary,
                      fontSize: 12,
                      marginTop: 1,
                    }}
                  >
                    {rep.issueCategory.replace(/_/g, ' ')}
                  </Text>
                </View>
                <StatusBadge
                  label={rep.verificationStatus}
                  tone={STATUS_TONE[rep.verificationStatus]}
                />
              </View>
              <Text
                style={{
                  color: theme.colors.textSecondary,
                  fontSize: 13,
                  lineHeight: 19,
                  marginTop: 10,
                }}
              >
                {rep.description}
              </Text>
            </View>
          );
        })
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
  },
  reportCard: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  catCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
