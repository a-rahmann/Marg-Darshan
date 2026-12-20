import React, { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AccessibleButton } from '../../components/AccessibleButton';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppTheme } from '../../theme/ThemeContext';
import { useAppState } from '../../context/AppContext';

const PRESET_AVATARS = [
  { id: 'preset:compass:#0F766E', icon: 'compass' as const, bg: '#0F766E' },
  { id: 'preset:walk:#2563EB', icon: 'walk' as const, bg: '#2563EB' },
  { id: 'preset:leaf:#16A34A', icon: 'leaf' as const, bg: '#16A34A' },
  { id: 'preset:star:#7C3AED', icon: 'star' as const, bg: '#7C3AED' },
  { id: 'preset:sunny:#D97706', icon: 'sunny' as const, bg: '#D97706' },
];

export default function EditProfileScreen() {
  const theme = useAppTheme();
  const {
    profile,
    syncStatus,
    syncNote,
    updatePersonalDraft,
    saveProfileChanges,
  } = useAppState();
  const [saving, setSaving] = useState(false);

  const currentAvatar = profile.personal.avatarUri;
  const isPreset = currentAvatar?.startsWith('preset:');
  const presetParts = isPreset ? currentAvatar!.split(':') : null;

  const handlePickDevicePhoto = async () => {
    const expoGlobal = globalThis as {
      expo?: { modules?: Record<string, unknown> };
    };
    if (!expoGlobal.expo?.modules?.ExponentImagePicker) {
      Alert.alert(
        'Device Gallery Unavailable',
        'Preset avatars work right now. Rebuild your Development Build APK to enable picking photos from your device gallery.'
      );
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Photo Library Permission',
          'Please allow photo library access to choose a profile picture.'
        );
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        updatePersonalDraft({ avatarUri: res.assets[0].uri });
      }
    } catch {
      Alert.alert(
        'Device Gallery Unavailable',
        'Preset avatars work right now. Rebuild your Development Build APK to enable device photo picking.'
      );
    }
  };

  const handleSaveAndReturn = async () => {
    setSaving(true);
    try {
      await saveProfileChanges();
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <Text
        accessibilityRole="header"
        style={{
          color: theme.colors.textPrimary,
          fontSize: theme.typography.title,
          fontWeight: theme.typography.weightBold,
        }}
      >
        Edit Profile
      </Text>
      <Text
        style={{
          color: theme.colors.textSecondary,
          fontSize: theme.typography.body,
          marginTop: 6,
          marginBottom: theme.spacing.md,
        }}
      >
        Customize your avatar and profile details, then tap Save Changes.
      </Text>

      {/* Avatar Picker Card */}
      <View
        style={[
          styles.avatarCard,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
        ]}
      >
        <View style={styles.avatarPreviewRow}>
          {currentAvatar && !isPreset ? (
            <Image source={{ uri: currentAvatar }} style={styles.avatarImg} />
          ) : (
            <View
              style={[
                styles.avatarImg,
                {
                  backgroundColor: presetParts?.[2] ?? theme.colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                },
              ]}
            >
              <Ionicons
                name={
                  (presetParts?.[1] as keyof typeof Ionicons.glyphMap) ?? 'person'
                }
                size={30}
                color="#FFFFFF"
              />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text
              style={{
                color: theme.colors.textPrimary,
                fontSize: theme.typography.body,
                fontWeight: theme.typography.weightBold,
              }}
            >
              Profile Avatar
            </Text>
            <Pressable
              onPress={() => void handlePickDevicePhoto()}
              style={[
                styles.devicePhotoBtn,
                {
                  backgroundColor: theme.colors.accentSurface,
                  borderColor: theme.colors.primary,
                },
              ]}
            >
              <Ionicons name="image-outline" size={16} color={theme.colors.primary} />
              <Text
                style={{
                  color: theme.colors.primary,
                  fontSize: 12.5,
                  fontWeight: '700',
                }}
              >
                Choose from Device
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.presetsRow}>
          {PRESET_AVATARS.map((p) => {
            const active = currentAvatar === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => updatePersonalDraft({ avatarUri: p.id })}
                style={[
                  styles.presetCircle,
                  {
                    backgroundColor: p.bg,
                    borderWidth: active ? 3 : 0,
                    borderColor: theme.colors.textPrimary,
                  },
                ]}
              >
                <Ionicons name={p.icon} size={20} color="#FFFFFF" />
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ marginBottom: theme.spacing.md }}>
        <StatusBadge
          label={`Profile sync: ${syncStatus}${syncNote ? ` • ${syncNote}` : ''}`}
          tone={
            syncStatus === 'SYNCED'
              ? 'success'
              : syncStatus === 'SYNC_ERROR'
                ? 'danger'
                : 'info'
          }
        />
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <AccessibleButton
          label="Personal Information & Language"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/personal-info')}
        />
        <AccessibleButton
          label="Home Address"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/home-address?mode=edit')}
        />
        <AccessibleButton
          label="Accessibility Requirements"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/accessibility')}
        />
        <AccessibleButton
          label="Emergency Contacts"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/emergency-contacts')}
        />
        <AccessibleButton
          label="Mobility Assessment"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/mobility')}
        />
        <AccessibleButton
          label="Interface, Voice & Haptics"
          variant="secondary"
          onPress={() => router.push('/(onboarding)/interface-prefs')}
        />
      </View>

      <View style={{ height: theme.spacing.lg }} />
      <AccessibleButton
        label="Save Changes & Done"
        loading={saving}
        onPress={() => void handleSaveAndReturn()}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  avatarCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    gap: 12,
  },
  avatarPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarImg: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  devicePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  presetCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
