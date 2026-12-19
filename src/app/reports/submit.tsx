import React, { useState } from 'react';
import { Text, View } from 'react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { ChoiceGroup, ChoiceItem } from '../../components/ChoiceGroup';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';
import { reverseGeocodePlace } from '../../services/mapping/mappingProvider';
import { ReportCategory } from '../../types/domain';

const REPORT_CATEGORIES: ChoiceItem<ReportCategory>[] = [
  { value: 'BLOCKED_FOOTPATH', label: 'Blocked footpath' },
  { value: 'UNAVAILABLE_RAMP', label: 'Unavailable ramp' },
  { value: 'BROKEN_LIFT', label: 'Broken lift / elevator' },
  { value: 'CONSTRUCTION', label: 'Construction work' },
  { value: 'UNEVEN_SURFACE', label: 'Uneven surface' },
  { value: 'CROSSING_ISSUE', label: 'Pedestrian crossing problem' },
  { value: 'OTHER', label: 'Other accessibility obstacle' },
];

export default function SubmitReportScreen() {
  const theme = useAppTheme();
  const { addAccessibilityReport } = useAppState();

  const [category, setCategory] = useState<ReportCategory>('BLOCKED_FOOTPATH');
  const [locationLabel, setLocationLabel] = useState('');
  const [coords, setCoords] = useState({ latitude: 17.4344, longitude: 78.5013 });
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [locLoading, setLocLoading] = useState(false);

  const captureGps = async () => {
    setLocLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission denied. Enter the location description manually.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coordsObj = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      setCoords(coordsObj);
      if (!locationLabel.trim()) {
        const resolved = await reverseGeocodePlace(coordsObj, 'Captured Location');
        setLocationLabel(resolved.label || resolved.address);
      }
    } finally {
      setLocLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!locationLabel.trim() || !description.trim()) {
      setError('Please enter both a location name and a brief description.');
      return;
    }
    setError('');
    await addAccessibilityReport({
      latitude: coords.latitude,
      longitude: coords.longitude,
      locationLabel: locationLabel.trim(),
      issueCategory: category,
      description: description.trim(),
    });
    router.back();
  };

  return (
    <ScreenContainer showDevNotice>
      <Text
        accessibilityRole="header"
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.title,
          fontWeight: theme.typography.weightBold,
          marginBottom: 8,
        }}
      >
        Report Obstacle
      </Text>
      <View style={{ marginBottom: theme.spacing.md }}>
        <StatusBadge
          label="New submissions start as PENDING verification"
          tone="warning"
        />
      </View>

      <Text
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.subheading,
          fontWeight: theme.typography.weightBold,
          marginBottom: theme.spacing.sm,
        }}
      >
        Issue category
      </Text>
      <ChoiceGroup
        items={REPORT_CATEGORIES}
        selectedValues={[category]}
        onToggle={setCategory}
      />

      <View style={{ height: theme.spacing.md }} />
      <AccessibleInput
        label="Location"
        value={locationLabel}
        onChangeText={setLocationLabel}
        placeholder="e.g., Metro Gate 2 East Footpath"
      />
      <AccessibleButton
        label="Capture current GPS coordinates"
        variant="outline"
        loading={locLoading}
        onPress={() => void captureGps()}
      />

      <View style={{ height: theme.spacing.md }} />
      <AccessibleInput
        label="Description"
        value={description}
        onChangeText={setDescription}
        multiline
        numberOfLines={3}
        placeholder="Describe the obstacle clearly"
        error={error}
      />

      <AccessibleButton label="Submit report" onPress={() => void handleSubmit()} />
      <View style={{ height: theme.spacing.sm }} />
      <AccessibleButton label="Cancel" variant="outline" onPress={() => router.back()} />
    </ScreenContainer>
  );
}
