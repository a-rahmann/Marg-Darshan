import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { ReportVerificationStatus } from '../../types/domain';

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

export default function ReportsScreen() {
  const theme = useAppTheme();
  const { reports } = useAppState();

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
        Community Reports
      </Text>
      <Text
        style={{
          color: theme.colors.textSecondary,
          fontSize: theme.typography.body,
          marginTop: 4,
          marginBottom: theme.spacing.md,
        }}
      >
        Only confirmed, active reports influence route ranking. Submitter details remain private.
      </Text>

      <AccessibleButton
        label="Report an accessibility obstacle"
        onPress={() => router.push('/reports/submit')}
      />

      <View style={{ height: theme.spacing.lg }} />
      {reports.map((rep) => (
        <View
          key={rep.id}
          style={{
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            borderWidth: theme.highContrast ? 2 : 1,
            borderRadius: theme.radii.md,
            padding: theme.spacing.md,
            marginBottom: theme.spacing.sm,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <StatusBadge
              label={rep.issueCategory.replace(/_/g, ' ')}
              tone="info"
            />
            <StatusBadge
              label={rep.verificationStatus}
              tone={STATUS_TONE[rep.verificationStatus]}
            />
          </View>
          <Text
            style={{
              color: theme.colors.textPrimary,
              fontSize: theme.typography.subheading,
              fontWeight: theme.typography.weightBold,
            }}
          >
            {rep.locationLabel}
          </Text>
          <Text
            style={{
              color: theme.colors.textSecondary,
              fontSize: theme.typography.body,
              marginTop: 4,
            }}
          >
            {rep.description}
          </Text>
        </View>
      ))}
    </ScreenContainer>
  );
}
