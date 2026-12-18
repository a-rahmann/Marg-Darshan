import {
  AccessibilityRequirementKey,
  EmergencyContact,
  FontSizeScale,
  FullUserProfile,
  LanguageCode,
  MobilityAidType,
  StairSlopePreference,
} from '../../types/domain';
import { DEFAULT_INTERFACE_PREFS } from '../../theme/ThemeContext';
import { hasLiveAmplifyOutputs } from './amplifyConfig';
import { getAmplifyDataClient } from './awsConnectivity';

export interface ProfileSyncResult {
  synced: boolean;
  reason?: string;
}

const VALID_WALK_LIMITS = [100, 300, 500, 1000, 2000] as const;

function clampWalkLimit(val: number | undefined): 100 | 300 | 500 | 1000 | 2000 {
  if (val && VALID_WALK_LIMITS.includes(val as 100 | 300 | 500 | 1000 | 2000)) {
    return val as 100 | 300 | 500 | 1000 | 2000;
  }
  return 500;
}

/**
 * Loads the authenticated owner's 4 DynamoDB profile models via AppSync.
 * Returns null if the user has not yet created their profile in DynamoDB.
 */
export async function loadProfileFromAws(
  userId: string,
  fallbackEmail: string
): Promise<FullUserProfile | null> {
  if (!hasLiveAmplifyOutputs()) return null;

  const client = getAmplifyDataClient();
  const [userRes, contactsRes, mobilityRes, interfaceRes] = await Promise.all([
    client.models.UserProfile.list(),
    client.models.EmergencyContact.list(),
    client.models.MobilityPreferences.list(),
    client.models.InterfacePreferences.list(),
  ]);

  const userRow = userRes.data[0];
  if (!userRow) return null;

  const mobRow = mobilityRes.data[0];
  const uiRow = interfaceRes.data[0];

  const homeAddress =
    userRow.homeAddressFull
      ? {
          label: userRow.homeAddressLabel ?? 'Home',
          fullAddress: userRow.homeAddressFull,
          landmark: userRow.homeAddressLandmark ?? undefined,
          latitude: userRow.homeAddressLat ?? undefined,
          longitude: userRow.homeAddressLng ?? undefined,
        }
      : undefined;

  const emergencyContacts: EmergencyContact[] = contactsRes.data.map((c) => ({
    id: c.id,
    ownerId: userId,
    contactName: c.contactName,
    relationship: c.relationship,
    phoneNumber: c.phoneNumber,
    isPrimary: c.isPrimary,
  }));

  return {
    personal: {
      id: userRow.id,
      fullName: userRow.fullName,
      email: userRow.email || fallbackEmail,
      phone: userRow.phone ?? '',
      ageRange: userRow.ageRange ?? undefined,
      preferredLanguage: (userRow.preferredLanguage as LanguageCode) ?? 'EN',
      accessibilityRequirements: ((userRow.accessibilityRequirements ?? []).filter(
        Boolean
      ) as AccessibilityRequirementKey[]),
      accessibilityOtherNote: userRow.accessibilityOtherNote ?? undefined,
      homeAddress,
      homeAddressCompleted: Boolean(userRow.homeAddressCompleted ?? homeAddress),
      onboardingCompleted: userRow.onboardingCompleted,
      createdAt: userRow.createdAt,
      updatedAt: userRow.updatedAt,
    },
    emergencyContacts,
    mobility: {
      walkingDistanceLimitMeters: clampWalkLimit(mobRow?.walkingDistanceLimitMeters),
      stairPreference: (mobRow?.stairPreference as StairSlopePreference) ?? 'YES',
      slopePreference: (mobRow?.slopePreference as StairSlopePreference) ?? 'YES',
      mobilityAid: (mobRow?.mobilityAid as MobilityAidType) ?? 'NONE',
      mobilityAidOther: mobRow?.mobilityAidOther ?? undefined,
      requiresFrequentRestBreaks: mobRow?.requiresFrequentRestBreaks ?? false,
      preferLessWalking: mobRow?.preferLessWalking ?? false,
    },
    interfacePrefs: uiRow
      ? {
          fontSizeScale: (uiRow.fontSizeScale as FontSizeScale) ?? 'STANDARD',
          fontBoldness: uiRow.fontBoldness,
          highContrast: uiRow.highContrast,
          largeButtons: uiRow.largeButtons,
          simplifiedInterface: uiRow.simplifiedInterface,
          screenReaderOptimized: uiRow.screenReaderOptimized,
          voiceGuidance: uiRow.voiceGuidance,
          textGuidance: uiRow.textGuidance,
          visualGuidance: uiRow.visualGuidance,
          voiceAssistantEnabled: uiRow.voiceAssistantEnabled,
          wakeWordEnabled: uiRow.wakeWordEnabled,
          speechSpeed: uiRow.speechSpeed,
          vibrationEnabled: uiRow.vibrationEnabled,
          audioAlerts: uiRow.audioAlerts,
          visualAlerts: uiRow.visualAlerts,
          missedTurnReminders: uiRow.missedTurnReminders,
          approachingStopReminders: uiRow.approachingStopReminders,
        }
      : DEFAULT_INTERFACE_PREFS,
  };
}

/**
 * Persists the 4 owner-scoped profile models to DynamoDB via Amplify Data.
 */
export async function saveProfileToAws(
  profile: FullUserProfile
): Promise<ProfileSyncResult> {
  if (!hasLiveAmplifyOutputs()) {
    return { synced: false, reason: 'Amplify outputs not deployed yet.' };
  }

  try {
    const client = getAmplifyDataClient();
    const [existingUsers, existingContacts, existingMob, existingUi] =
      await Promise.all([
        client.models.UserProfile.list(),
        client.models.EmergencyContact.list(),
        client.models.MobilityPreferences.list(),
        client.models.InterfacePreferences.list(),
      ]);

    const userPayload = {
      fullName: profile.personal.fullName || 'Margdarshan User',
      email: profile.personal.email,
      phone: profile.personal.phone || undefined,
      ageRange: profile.personal.ageRange || undefined,
      preferredLanguage: profile.personal.preferredLanguage,
      accessibilityRequirements: profile.personal.accessibilityRequirements,
      accessibilityOtherNote: profile.personal.accessibilityOtherNote || undefined,
      homeAddressLabel: profile.personal.homeAddress?.label,
      homeAddressFull: profile.personal.homeAddress?.fullAddress,
      homeAddressLandmark: profile.personal.homeAddress?.landmark,
      homeAddressLat: profile.personal.homeAddress?.latitude,
      homeAddressLng: profile.personal.homeAddress?.longitude,
      homeAddressCompleted: profile.personal.homeAddressCompleted,
      onboardingCompleted: profile.personal.onboardingCompleted,
    };

    if (existingUsers.data[0]) {
      await client.models.UserProfile.update({
        id: existingUsers.data[0].id,
        ...userPayload,
      });
    } else {
      await client.models.UserProfile.create(userPayload);
    }

    const mobPayload = {
      walkingDistanceLimitMeters: profile.mobility.walkingDistanceLimitMeters,
      stairPreference: profile.mobility.stairPreference,
      slopePreference: profile.mobility.slopePreference,
      mobilityAid: profile.mobility.mobilityAid,
      mobilityAidOther: profile.mobility.mobilityAidOther || undefined,
      requiresFrequentRestBreaks: profile.mobility.requiresFrequentRestBreaks,
      preferLessWalking: profile.mobility.preferLessWalking,
    };

    if (existingMob.data[0]) {
      await client.models.MobilityPreferences.update({
        id: existingMob.data[0].id,
        ...mobPayload,
      });
    } else {
      await client.models.MobilityPreferences.create(mobPayload);
    }

    const uiPayload = { ...profile.interfacePrefs };
    if (existingUi.data[0]) {
      await client.models.InterfacePreferences.update({
        id: existingUi.data[0].id,
        ...uiPayload,
      });
    } else {
      await client.models.InterfacePreferences.create(uiPayload);
    }

    // Replace existing emergency contact records cleanly to avoid duplicates
    await Promise.all(
      existingContacts.data.map((row) =>
        client.models.EmergencyContact.delete({ id: row.id })
      )
    );
    await Promise.all(
      profile.emergencyContacts.map((c) =>
        client.models.EmergencyContact.create({
          contactName: c.contactName,
          relationship: c.relationship,
          phoneNumber: c.phoneNumber,
          isPrimary: c.isPrimary,
        })
      )
    );

    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      reason: err instanceof Error ? err.message : 'Cloud sync failed.',
    };
  }
}
