import React, { useState } from 'react';
import { Text, View } from 'react-native';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleInput } from '../../components/AccessibleInput';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';

export default function HomeAddressScreen() {
  const theme = useAppTheme();
  const { profile, saveHomeAddress } = useAppState();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isEditMode = mode === 'edit';

  const existing = profile.personal.homeAddress;
  const [label, setLabel] = useState(existing?.label ?? 'Home');
  const [fullAddress, setFullAddress] = useState(existing?.fullAddress ?? '');
  const [landmark, setLandmark] = useState(existing?.landmark ?? '');
  const [coords, setCoords] = useState<{ latitude?: number; longitude?: number }>({
    latitude: existing?.latitude,
    longitude: existing?.longitude,
  });
  const [locLoading, setLocLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleUseCurrentLocation = async () => {
    setLocLoading(true);
    setError('');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission denied. Please type your home address below.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = pos.coords;
      setCoords({ latitude, longitude });

      try {
        const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (place) {
          const parts = [
            place.name,
            place.street,
            place.district,
            place.city,
            place.region,
            place.postalCode,
          ].filter(Boolean);
          if (parts.length > 0) {
            setFullAddress(parts.join(', '));
            return;
          }
        }
      } catch {
        // Reverse geocoding may be unavailable offline or on web; fall back to coordinates label.
      }
      setFullAddress(`GPS (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`);
    } catch {
      setError('Could not read GPS location right now. Enter your address manually.');
    } finally {
      setLocLoading(false);
    }
  };

  const handleSave = async () => {
    if (!fullAddress.trim()) {
      setError('Please enter your home address or use current GPS.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await saveHomeAddress({
        label: label.trim() || 'Home',
        fullAddress: fullAddress.trim(),
        landmark: landmark.trim() || undefined,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
      if (isEditMode) {
        router.back();
      } else {
        router.replace('/(tabs)');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setSaving(true);
    try {
      await saveHomeAddress(existing);
      router.replace('/(tabs)');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={{ marginBottom: theme.spacing.lg }}>
        <StatusBadge label="PROFILE CREATED • FINAL SETUP" tone="success" />
        <Text
          accessibilityRole="header"
          style={{
            color: theme.colors.textPrimary,
            fontSize: theme.typography.title,
            fontWeight: theme.typography.weightBold,
            marginTop: theme.spacing.sm,
          }}
        >
          Add Your Home Address
        </Text>
        <Text
          style={{
            color: theme.colors.textSecondary,
            fontSize: theme.typography.body,
            marginTop: 6,
            lineHeight: theme.typography.body * 1.4,
          }}
        >
          Save your home address for one-tap return trips and quick journey planning.
        </Text>
      </View>

      <AccessibleButton
        label="Use current GPS as home"
        variant="outline"
        loading={locLoading}
        onPress={() => void handleUseCurrentLocation()}
      />

      <View style={{ height: theme.spacing.md }} />
      <AccessibleInput
        label="Address label"
        value={label}
        onChangeText={setLabel}
        placeholder="e.g., Home"
      />
      <AccessibleInput
        label="Full home address"
        value={fullAddress}
        onChangeText={setFullAddress}
        multiline
        numberOfLines={3}
        placeholder="House/Flat no., street, locality, city"
        error={error}
      />
      <AccessibleInput
        label="Accessible entrance or landmark (optional)"
        value={landmark}
        onChangeText={setLandmark}
        placeholder="e.g., Step-free gate near main road"
      />

      <AccessibleButton
        label={isEditMode ? 'Save Home Address' : 'Save & Go to Home Screen'}
        loading={saving}
        onPress={() => void handleSave()}
      />

      <View style={{ height: theme.spacing.sm }} />
      {isEditMode ? (
        <AccessibleButton
          label="Cancel"
          variant="outline"
          onPress={() => router.back()}
        />
      ) : (
        <AccessibleButton
          label="Skip for now"
          variant="secondary"
          disabled={saving}
          onPress={() => void handleSkip()}
        />
      )}
    </ScreenContainer>
  );
}
