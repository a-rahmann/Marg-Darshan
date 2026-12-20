import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  AccessibilityReportRecord,
  ActiveNavigationState,
  EmergencyContact,
  FullUserProfile,
  GenderOption,
  HomeAddress,
  InterfacePreferences,
  LanguageCode,
  MapDetailsConfig,
  MapTypeOption,
  MobilityPreferences,
  PlaceCandidate,
  RankingMode,
  RouteOption,
  TemporaryJourneyOverrides,
  TransportMode,
  UserProfile,
} from '../types/domain';
import { DEFAULT_INTERFACE_PREFS } from '../theme/ThemeContext';
import {
  DEFAULT_MAP_DETAILS,
  loadFavoritePlaces,
  loadLocalReports,
  loadMapDetails,
  loadMapType,
  loadRecentPlaces,
  loadStoredProfile,
  saveFavoritePlaces,
  saveLocalReports,
  saveMapDetails,
  saveMapType,
  saveRecentPlaces,
  saveStoredProfile,
} from '../services/storage/localStore';
import { DEV_SAMPLE_PLACES } from '../services/mapping/devFallbackProvider';
import { hasLiveAmplifyOutputs } from '../services/aws/amplifyConfig';
import {
  AppAuthSession,
  SignInFlowResult,
  SignUpFlowResult,
  authConfirmPasswordReset,
  authConfirmSignUp,
  authRequestPasswordReset,
  authResendSignUpCode,
  authSignIn,
  authSignOut,
  authSignUp,
  getRestoredSession,
} from '../services/aws/authService';
import {
  loadProfileFromAws,
  saveProfileToAws,
} from '../services/aws/profileSync';

const DEFAULT_MOBILITY: MobilityPreferences = {
  walkingDistanceLimitMeters: 500,
  stairPreference: 'YES',
  slopePreference: 'YES',
  mobilityAid: 'NONE',
  requiresFrequentRestBreaks: false,
  preferLessWalking: false,
};

function createEmptyProfile(userId: string, email: string): FullUserProfile {
  const now = new Date().toISOString();
  return {
    personal: {
      id: userId,
      fullName: '',
      email,
      phone: '',
      preferredLanguage: 'EN',
      accessibilityRequirements: [],
      homeAddressCompleted: false,
      onboardingCompleted: false,
      createdAt: now,
      updatedAt: now,
    },
    emergencyContacts: [],
    mobility: DEFAULT_MOBILITY,
    interfacePrefs: DEFAULT_INTERFACE_PREFS,
  };
}

export interface JourneyDraft {
  originLabel: string;
  originLat?: number;
  originLng?: number;
  destination?: PlaceCandidate;
  destinationQuery: string;
  waypoints?: PlaceCandidate[];
  transportMode: TransportMode;
  rankingMode: RankingMode;
  overrides: TemporaryJourneyOverrides;
  selectedRoute?: RouteOption;
}

export type ProfileSyncStatus = 'SYNCED' | 'LOCAL_ONLY' | 'SYNC_ERROR';

interface AppContextValue {
  hydrated: boolean;
  authMode: 'COGNITO' | 'DEVELOPMENT_LOCAL';
  session: AppAuthSession | null;
  profile: FullUserProfile;
  syncStatus: ProfileSyncStatus;
  syncNote?: string;
  recentDestinations: PlaceCandidate[];
  favoritePlaces: PlaceCandidate[];
  lastSearchResults: PlaceCandidate[];
  reports: AccessibilityReportRecord[];
  mapType: MapTypeOption;
  mapDetails: MapDetailsConfig;
  journeyDraft: JourneyDraft;
  navigationState: ActiveNavigationState;
  latestComputedRoutes: RouteOption[];
  signIn: (email: string, password: string) => Promise<SignInFlowResult>;
  signUp: (
    email: string,
    password: string,
    fullName: string,
    gender?: GenderOption
  ) => Promise<SignUpFlowResult>;
  confirmSignUp: (email: string, code: string, password?: string) => Promise<void>;
  resendSignUpCode: (email: string) => Promise<void>;
  requestPasswordReset: (
    email: string
  ) => Promise<{ mode: 'COGNITO' | 'DEVELOPMENT_LOCAL' }>;
  confirmPasswordReset: (
    email: string,
    code: string,
    newPassword: string
  ) => Promise<void>;
  signOut: () => Promise<void>;
  updatePersonalDraft: (patch: Partial<UserProfile>) => void;
  updateEmergencyContactsDraft: (contacts: EmergencyContact[]) => void;
  updateMobilityDraft: (patch: Partial<MobilityPreferences>) => void;
  updateInterfaceDraft: (patch: Partial<InterfacePreferences>) => void;
  saveCompleteProfile: () => Promise<void>;
  saveHomeAddress: (address?: HomeAddress) => Promise<void>;
  saveProfileChanges: () => Promise<void>;
  setPreferredLanguage: (language: LanguageCode) => Promise<void>;
  updateJourneyDraft: (patch: Partial<JourneyDraft>) => void;
  addRecentDestination: (place: PlaceCandidate) => Promise<void>;
  toggleFavoritePlace: (place: PlaceCandidate) => Promise<void>;
  saveSavedPlace: (place: PlaceCandidate) => Promise<void>;
  updateMapType: (mapType: MapTypeOption) => Promise<void>;
  updateMapDetails: (patch: Partial<MapDetailsConfig>) => Promise<void>;
  updateNavigationState: (next: ActiveNavigationState) => void;
  pauseNavigation: () => void;
  resumeNavigation: () => void;
  clearNavigationState: () => void;
  setLastSpokenInstruction: (instruction: string) => void;
  addWaypoint: (stop: PlaceCandidate) => void;
  removeWaypoint: (stopIdOrIndex: string | number) => void;
  reorderWaypoints: (fromIndex: number, toIndex: number) => void;
  setLatestComputedRoutes: (routes: RouteOption[]) => void;
  setLastSearchResults: (places: PlaceCandidate[]) => void;
  selectRouteForNavigation: (route: RouteOption) => Promise<void>;
  addAccessibilityReport: (
    report: Omit<
      AccessibilityReportRecord,
      'id' | 'reporterId' | 'createdAt' | 'expiresAt' | 'verificationStatus'
    >
  ) => Promise<void>;
  updateAccessibilityReport: (
    reportId: string,
    patch: Partial<Pick<AccessibilityReportRecord, 'description' | 'issueCategory' | 'verificationStatus'>>
  ) => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

const INITIAL_JOURNEY_DRAFT: JourneyDraft = {
  originLabel: 'Current Location',
  destinationQuery: '',
  transportMode: 'TRANSIT',
  rankingMode: 'BALANCED',
  overrides: { enabled: false },
};

const INITIAL_NAVIGATION_STATE: ActiveNavigationState = {
  isNavigating: false,
  stepIndex: 0,
  totalSteps: 0,
  remainingMeters: 0,
  remainingMinutes: 0,
};

const SEEDED_COMMUNITY_REPORTS: AccessibilityReportRecord[] = [];

export function AppProvider({ children }: { children: React.ReactNode }) {
  const authMode = hasLiveAmplifyOutputs() ? 'COGNITO' : 'DEVELOPMENT_LOCAL';
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState<AppAuthSession | null>(null);
  const [profile, setProfile] = useState<FullUserProfile>(() =>
    createEmptyProfile('local-dev-user', '')
  );
  const [syncStatus, setSyncStatus] = useState<ProfileSyncStatus>('LOCAL_ONLY');
  const [syncNote, setSyncNote] = useState<string | undefined>();
  const [recentDestinations, setRecentDestinations] = useState<PlaceCandidate[]>([]);
  const [favoritePlaces, setFavoritePlaces] = useState<PlaceCandidate[]>([]);
  const [lastSearchResults, setLastSearchResults] = useState<PlaceCandidate[]>([]);
  const [reports, setReports] = useState<AccessibilityReportRecord[]>(SEEDED_COMMUNITY_REPORTS);
  const [mapType, setMapType] = useState<MapTypeOption>('Standard');
  const [mapDetails, setMapDetails] = useState<MapDetailsConfig>(DEFAULT_MAP_DETAILS);
  const [journeyDraft, setJourneyDraft] = useState<JourneyDraft>(INITIAL_JOURNEY_DRAFT);
  const [navigationState, setNavigationState] = useState<ActiveNavigationState>(
    INITIAL_NAVIGATION_STATE
  );
  const [latestComputedRoutes, setLatestComputedRoutes] = useState<RouteOption[]>([]);

  const hydrateUserProfile = async (activeSession: AppAuthSession) => {
    const cached = await loadStoredProfile();
    if (activeSession.mode === 'COGNITO') {
      try {
        const cloudProfile = await loadProfileFromAws(
          activeSession.userId,
          activeSession.email
        );
        if (cloudProfile) {
          setProfile(cloudProfile);
          await saveStoredProfile(cloudProfile);
          setSyncStatus('SYNCED');
          setSyncNote('Synced with AWS DynamoDB');
          return;
        }
      } catch (err) {
        setSyncStatus('SYNC_ERROR');
        setSyncNote(
          err instanceof Error
            ? `Using cached profile (${err.message})`
            : 'Using local profile cache'
        );
      }
    }

    if (
      cached &&
      cached.personal.email.toLowerCase() === activeSession.email.toLowerCase()
    ) {
      setProfile(cached);
    } else {
      const fresh = createEmptyProfile(activeSession.userId, activeSession.email);
      setProfile(fresh);
      await saveStoredProfile(fresh);
    }
    if (activeSession.mode === 'DEVELOPMENT_LOCAL') {
      setSyncStatus('LOCAL_ONLY');
      setSyncNote('Local cache (deploy AWS sandbox for DynamoDB sync)');
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [
          restored,
          storedRecent,
          storedFavorites,
          storedReports,
          storedMapType,
          storedMapDetails,
        ] = await Promise.all([
          getRestoredSession(),
          loadRecentPlaces(),
          loadFavoritePlaces(),
          loadLocalReports(),
          loadMapType(),
          loadMapDetails(),
        ]);
        if (!active) return;
        setSession(restored);
        if (restored) {
          await hydrateUserProfile(restored);
        }
        setRecentDestinations(
          storedRecent.length > 0 ? storedRecent : DEV_SAMPLE_PLACES.slice(0, 2)
        );
        setFavoritePlaces(storedFavorites);
        if (storedReports.length > 0) {
          setReports(storedReports);
        }
        setMapType(storedMapType);
        setMapDetails(storedMapDetails);
      } finally {
        if (active) setHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const persistProfileEverywhere = async (nextProfile: FullUserProfile) => {
    setProfile(nextProfile);
    await saveStoredProfile(nextProfile);

    if (session?.mode === 'COGNITO') {
      const res = await saveProfileToAws(nextProfile);
      if (res.synced) {
        setSyncStatus('SYNCED');
        setSyncNote('Synced with AWS DynamoDB');
      } else {
        setSyncStatus('SYNC_ERROR');
        setSyncNote(res.reason ?? 'Saved locally; AWS sync pending.');
      }
    } else {
      setSyncStatus('LOCAL_ONLY');
    }
  };

  const signIn = async (email: string, password: string) => {
    const result = await authSignIn(email, password);
    if (result.status === 'SIGNED_IN') {
      setSession(result.session);
      await hydrateUserProfile(result.session);
    }
    return result;
  };

  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    gender?: GenderOption
  ) => {
    const result = await authSignUp(email, password, fullName);
    if (result.status === 'SIGNED_IN') {
      setSession(result.session);
      const fresh = createEmptyProfile(result.session.userId, result.session.email);
      fresh.personal.fullName = fullName.trim();
      if (gender) fresh.personal.gender = gender;
      setProfile(fresh);
      await saveStoredProfile(fresh);
    }
    return result;
  };

  const confirmSignUp = async (email: string, code: string, password?: string) => {
    await authConfirmSignUp(email, code);
    if (password) {
      const signInRes = await authSignIn(email, password);
      if (signInRes.status === 'SIGNED_IN') {
        setSession(signInRes.session);
        await hydrateUserProfile(signInRes.session);
      }
    }
  };

  const resendSignUpCode = async (email: string) => {
    await authResendSignUpCode(email);
  };

  const requestPasswordReset = async (email: string) => {
    return authRequestPasswordReset(email);
  };

  const confirmPasswordReset = async (
    email: string,
    code: string,
    newPassword: string
  ) => {
    await authConfirmPasswordReset(email, code, newPassword);
  };

  const signOut = async () => {
    await authSignOut();
    setSession(null);
  };

  const updatePersonalDraft = (patch: Partial<UserProfile>) => {
    setProfile((prev) => ({
      ...prev,
      personal: {
        ...prev.personal,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  const updateEmergencyContactsDraft = (contacts: EmergencyContact[]) => {
    setProfile((prev) => ({
      ...prev,
      emergencyContacts: contacts,
    }));
  };

  const updateMobilityDraft = (patch: Partial<MobilityPreferences>) => {
    setProfile((prev) => ({
      ...prev,
      mobility: {
        ...prev.mobility,
        ...patch,
      },
    }));
  };

  const updateInterfaceDraft = (patch: Partial<InterfacePreferences>) => {
    setProfile((prev) => ({
      ...prev,
      interfacePrefs: {
        ...prev.interfacePrefs,
        ...patch,
      },
    }));
  };

  const saveCompleteProfile = async () => {
    const completed: FullUserProfile = {
      ...profile,
      personal: {
        ...profile.personal,
        onboardingCompleted: true,
        updatedAt: new Date().toISOString(),
      },
    };
    await persistProfileEverywhere(completed);
  };

  const saveHomeAddress = async (address?: HomeAddress) => {
    const updated: FullUserProfile = {
      ...profile,
      personal: {
        ...profile.personal,
        homeAddress: address,
        homeAddressCompleted: true,
        updatedAt: new Date().toISOString(),
      },
    };
    await persistProfileEverywhere(updated);
  };

  const saveProfileChanges = async () => {
    const updated: FullUserProfile = {
      ...profile,
      personal: {
        ...profile.personal,
        updatedAt: new Date().toISOString(),
      },
    };
    await persistProfileEverywhere(updated);
  };

  const setPreferredLanguage = async (language: LanguageCode) => {
    const updated: FullUserProfile = {
      ...profile,
      personal: {
        ...profile.personal,
        preferredLanguage: language,
        updatedAt: new Date().toISOString(),
      },
    };
    await persistProfileEverywhere(updated);
  };

  const updateJourneyDraft = (patch: Partial<JourneyDraft>) => {
    setJourneyDraft((prev) => ({ ...prev, ...patch }));
  };

  const addRecentDestination = async (place: PlaceCandidate) => {
    const updated = [
      place,
      ...recentDestinations.filter((d) => d.id !== place.id),
    ].slice(0, 12);
    setRecentDestinations(updated);
    await saveRecentPlaces(updated);
  };

  const toggleFavoritePlace = async (place: PlaceCandidate) => {
    const exists = favoritePlaces.some((f) => f.id === place.id);
    const updated = exists
      ? favoritePlaces.filter((f) => f.id !== place.id)
      : [place, ...favoritePlaces];
    setFavoritePlaces(updated);
    await saveFavoritePlaces(updated);
  };

  const saveSavedPlace = async (place: PlaceCandidate) => {
    const updated = [
      place,
      ...favoritePlaces.filter((f) => f.id !== place.id),
    ];
    setFavoritePlaces(updated);
    await saveFavoritePlaces(updated);
  };

  const updateMapType = async (nextType: MapTypeOption) => {
    setMapType(nextType);
    await saveMapType(nextType);
  };

  const updateMapDetails = async (patch: Partial<MapDetailsConfig>) => {
    const next = { ...mapDetails, ...patch };
    setMapDetails(next);
    await saveMapDetails(next);
  };

  const updateNavigationState = (next: ActiveNavigationState) => {
    setNavigationState(next);
  };

  const pauseNavigation = () => {
    setNavigationState((prev) =>
      prev.isNavigating ? { ...prev, isPaused: true } : prev
    );
  };

  const resumeNavigation = () => {
    setNavigationState((prev) =>
      prev.isNavigating ? { ...prev, isPaused: false } : prev
    );
  };

  const clearNavigationState = () => {
    setNavigationState(INITIAL_NAVIGATION_STATE);
  };

  const setLastSpokenInstruction = (instruction: string) => {
    setNavigationState((prev) => ({
      ...prev,
      lastSpokenInstruction: instruction,
    }));
  };

  const addWaypoint = (stop: PlaceCandidate) => {
    setJourneyDraft((prev) => ({
      ...prev,
      waypoints: [...(prev.waypoints ?? []), stop],
    }));
  };

  const removeWaypoint = (stopIdOrIndex: string | number) => {
    setJourneyDraft((prev) => {
      const list = [...(prev.waypoints ?? [])];
      if (typeof stopIdOrIndex === 'number') {
        if (stopIdOrIndex >= 0 && stopIdOrIndex < list.length) {
          list.splice(stopIdOrIndex, 1);
        }
      } else {
        const filtered = list.filter(
          (w) =>
            w.id !== stopIdOrIndex &&
            w.label.toLowerCase() !== stopIdOrIndex.toLowerCase()
        );
        return { ...prev, waypoints: filtered };
      }
      return { ...prev, waypoints: list };
    });
  };

  const reorderWaypoints = (fromIndex: number, toIndex: number) => {
    setJourneyDraft((prev) => {
      const list = [...(prev.waypoints ?? [])];
      if (
        fromIndex < 0 ||
        fromIndex >= list.length ||
        toIndex < 0 ||
        toIndex >= list.length
      ) {
        return prev;
      }
      const [item] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, item);
      return { ...prev, waypoints: list };
    });
  };

  const selectRouteForNavigation = async (route: RouteOption) => {
    setJourneyDraft((prev) => ({ ...prev, selectedRoute: route }));
    setNavigationState({
      isNavigating: true,
      stepIndex: 0,
      totalSteps: route.steps.length,
      currentInstruction: route.steps[0]?.instruction,
      remainingMeters: route.totalDistanceMeters,
      remainingMinutes: route.durationMinutes,
      arrivalText: route.arrivalText,
    });
    if (journeyDraft.destination) {
      await addRecentDestination(journeyDraft.destination);
    }
  };

  const addAccessibilityReport = async (
    input: Omit<
      AccessibilityReportRecord,
      'id' | 'reporterId' | 'createdAt' | 'expiresAt' | 'verificationStatus'
    >
  ) => {
    const now = new Date();
    const expires = new Date(now.getTime() + 72 * 3600 * 1000);
    const newReport: AccessibilityReportRecord = {
      ...input,
      id: `rep-${Date.now()}`,
      reporterId: session?.userId ?? 'local-user',
      verificationStatus: 'PENDING',
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    };
    const next = [newReport, ...reports];
    setReports(next);
    await saveLocalReports(next);
  };

  const updateAccessibilityReport = async (
    reportId: string,
    patch: Partial<Pick<AccessibilityReportRecord, 'description' | 'issueCategory' | 'verificationStatus'>>
  ): Promise<boolean> => {
    const ownerId = session?.userId ?? 'local-user';
    const target = reports.find((r) => r.id === reportId);
    if (!target || target.reporterId !== ownerId) {
      return false;
    }
    const next = reports.map((r) =>
      r.id === reportId ? { ...r, ...patch } : r
    );
    setReports(next);
    await saveLocalReports(next);
    return true;
  };

  return (
    <AppContext.Provider
      value={{
        hydrated,
        authMode,
        session,
        profile,
        syncStatus,
        syncNote,
        recentDestinations,
        favoritePlaces,
        lastSearchResults,
        reports,
        mapType,
        mapDetails,
        journeyDraft,
        navigationState,
        latestComputedRoutes,
        signIn,
        signUp,
        confirmSignUp,
        resendSignUpCode,
        requestPasswordReset,
        confirmPasswordReset,
        signOut,
        updatePersonalDraft,
        updateEmergencyContactsDraft,
        updateMobilityDraft,
        updateInterfaceDraft,
        saveCompleteProfile,
        saveHomeAddress,
        saveProfileChanges,
        setPreferredLanguage,
        updateJourneyDraft,
        addRecentDestination,
        toggleFavoritePlace,
        saveSavedPlace,
        updateMapType,
        updateMapDetails,
        updateNavigationState,
        pauseNavigation,
        resumeNavigation,
        clearNavigationState,
        setLastSpokenInstruction,
        addWaypoint,
        removeWaypoint,
        reorderWaypoints,
        setLatestComputedRoutes,
        setLastSearchResults,
        selectRouteForNavigation,
        addAccessibilityReport,
        updateAccessibilityReport,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppState must be used inside AppProvider');
  return ctx;
}
