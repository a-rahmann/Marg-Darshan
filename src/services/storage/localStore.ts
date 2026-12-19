import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AccessibilityReportRecord,
  FullUserProfile,
  PlaceCandidate,
} from '../../types/domain';

const KEYS = {
  SESSION: 'margdarshan:session:v1',
  PROFILE: 'margdarshan:profile:v1',
  RECENT_PLACES: 'margdarshan:recent_places:v1',
  FAVORITE_PLACES: 'margdarshan:favorite_places:v1',
  REPORTS: 'margdarshan:reports:v1',
};

export interface LocalSession {
  userId: string;
  email: string;
  mode: 'DEVELOPMENT_LOCAL';
}

export async function loadSession(): Promise<LocalSession | null> {
  const raw = await AsyncStorage.getItem(KEYS.SESSION);
  return raw ? (JSON.parse(raw) as LocalSession) : null;
}

export async function saveSession(session: LocalSession | null): Promise<void> {
  if (!session) {
    await AsyncStorage.removeItem(KEYS.SESSION);
    return;
  }
  await AsyncStorage.setItem(KEYS.SESSION, JSON.stringify(session));
}

export async function loadStoredProfile(): Promise<FullUserProfile | null> {
  const raw = await AsyncStorage.getItem(KEYS.PROFILE);
  return raw ? (JSON.parse(raw) as FullUserProfile) : null;
}

export async function saveStoredProfile(profile: FullUserProfile | null): Promise<void> {
  if (!profile) {
    await AsyncStorage.removeItem(KEYS.PROFILE);
    return;
  }
  await AsyncStorage.setItem(KEYS.PROFILE, JSON.stringify(profile));
}

export async function loadRecentPlaces(): Promise<PlaceCandidate[]> {
  const raw = await AsyncStorage.getItem(KEYS.RECENT_PLACES);
  return raw ? (JSON.parse(raw) as PlaceCandidate[]) : [];
}

export async function saveRecentPlaces(places: PlaceCandidate[]): Promise<void> {
  await AsyncStorage.setItem(KEYS.RECENT_PLACES, JSON.stringify(places.slice(0, 12)));
}

export async function loadFavoritePlaces(): Promise<PlaceCandidate[]> {
  const raw = await AsyncStorage.getItem(KEYS.FAVORITE_PLACES);
  return raw ? (JSON.parse(raw) as PlaceCandidate[]) : [];
}

export async function saveFavoritePlaces(places: PlaceCandidate[]): Promise<void> {
  await AsyncStorage.setItem(KEYS.FAVORITE_PLACES, JSON.stringify(places));
}

export async function loadLocalReports(): Promise<AccessibilityReportRecord[]> {
  const raw = await AsyncStorage.getItem(KEYS.REPORTS);
  return raw ? (JSON.parse(raw) as AccessibilityReportRecord[]) : [];
}

export async function saveLocalReports(reports: AccessibilityReportRecord[]): Promise<void> {
  await AsyncStorage.setItem(KEYS.REPORTS, JSON.stringify(reports));
}
