export type LanguageCode = 'EN' | 'HI' | 'TE';

export type GenderOption = 'MALE' | 'FEMALE';

export type AccessibilityRequirementKey =
  | 'VISUAL_IMPAIRMENT'
  | 'HEARING_IMPAIRMENT'
  | 'SPEECH_COMMUNICATION'
  | 'MOBILITY_LIMITATION'
  | 'WALKING_LONG_DISTANCES'
  | 'ELDERLY_ASSISTANCE'
  | 'TEMPORARY_INJURY'
  | 'NO_SPECIFIC'
  | 'OTHER';

export type StairSlopePreference = 'YES' | 'WITH_DIFFICULTY' | 'NO';

export type MobilityAidType =
  | 'NONE'
  | 'WALKING_STICK'
  | 'WALKER'
  | 'WHEELCHAIR'
  | 'OTHER';

export type FontSizeScale = 'STANDARD' | 'LARGE' | 'EXTRA_LARGE';

export interface HomeAddress {
  label: string;
  fullAddress: string;
  landmark?: string;
  latitude?: number;
  longitude?: number;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  avatarUri?: string;
  ageRange?: string;
  gender?: GenderOption;
  preferredLanguage: LanguageCode;
  accessibilityRequirements: AccessibilityRequirementKey[];
  accessibilityOtherNote?: string;
  homeAddress?: HomeAddress;
  homeAddressCompleted: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyContact {
  id: string;
  ownerId: string;
  contactName: string;
  relationship: string;
  phoneNumber: string;
  isPrimary: boolean;
}

export interface MobilityPreferences {
  walkingDistanceLimitMeters: 100 | 300 | 500 | 1000 | 2000;
  stairPreference: StairSlopePreference;
  slopePreference: StairSlopePreference;
  mobilityAid: MobilityAidType;
  mobilityAidOther?: string;
  requiresFrequentRestBreaks: boolean;
  preferLessWalking: boolean;
}

export interface InterfacePreferences {
  // Visual
  fontSizeScale: FontSizeScale;
  fontBoldness: boolean;
  highContrast: boolean;
  largeButtons: boolean;
  simplifiedInterface: boolean;
  screenReaderOptimized: boolean;
  // Communication
  voiceGuidance: boolean;
  textGuidance: boolean;
  visualGuidance: boolean;
  voiceAssistantEnabled: boolean;
  wakeWordEnabled: boolean;
  speechSpeed: number; // 0.75 | 1.0 | 1.25
  // Notifications
  vibrationEnabled: boolean;
  audioAlerts: boolean;
  visualAlerts: boolean;
  missedTurnReminders: boolean;
  approachingStopReminders: boolean;
}

export interface FullUserProfile {
  personal: UserProfile;
  emergencyContacts: EmergencyContact[];
  mobility: MobilityPreferences;
  interfacePrefs: InterfacePreferences;
}

export interface TemporaryJourneyOverrides {
  enabled: boolean;
  walkingDistanceLimitMeters?: 100 | 300 | 500 | 1000 | 2000;
  stairPreference?: StairSlopePreference;
  slopePreference?: StairSlopePreference;
  requiresFrequentRestBreaks?: boolean;
  preferLessWalking?: boolean;
}

export type TransportMode = 'DRIVE' | 'TRANSIT' | 'WALK' | 'MULTIMODAL';
export type RankingMode = 'FASTEST' | 'CHEAPEST' | 'BALANCED';

export type AccessibilityStatus =
  | 'ACCESSIBLE'
  | 'PARTIAL'
  | 'NOT_ACCESSIBLE'
  | 'UNKNOWN';

export type FareStatus = 'VERIFIED' | 'APPROXIMATE' | 'UNAVAILABLE';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface RouteStep {
  id: string;
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
  travelMode: 'WALK' | 'TRANSIT' | 'DRIVE';
  hasStairs?: boolean | null; // null = unknown
  hasSlope?: boolean | null;
  stopName?: string;
  latitude?: number;
  longitude?: number;
}

export interface RouteOption {
  id: string;
  summary: string;
  transportMode: TransportMode;
  durationMinutes: number;
  totalDistanceMeters: number;
  walkingDistanceMeters: number;
  departureText: string;
  arrivalText: string;
  transfers: number;
  accessibilityStatus: AccessibilityStatus;
  hasKnownStairs: boolean | null;
  hasKnownSteepSlopes: boolean | null;
  surfaceCondition: string;
  fareAmountInr?: number;
  fareCurrency?: string;
  fareStatus: FareStatus;
  weatherNote?: string;
  recommendationReason: string;
  isDevelopmentFallback: boolean;
  polylinePoints?: LatLng[];
  steps: RouteStep[];
}

export interface PlaceCandidate {
  id: string;
  label: string;
  address: string;
  latitude: number;
  longitude: number;
  category?: string;
  distanceMeters?: number;
  imageUrls?: string[];
}

export type ReportCategory =
  | 'BLOCKED_FOOTPATH'
  | 'UNAVAILABLE_RAMP'
  | 'BROKEN_LIFT'
  | 'CONSTRUCTION'
  | 'UNEVEN_SURFACE'
  | 'CROSSING_ISSUE'
  | 'OTHER';

export type ReportVerificationStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'DISPUTED'
  | 'RESOLVED'
  | 'EXPIRED';

export interface AccessibilityReportRecord {
  id: string;
  reporterId: string;
  latitude: number;
  longitude: number;
  locationLabel: string;
  issueCategory: ReportCategory;
  description: string;
  imageUri?: string;
  verificationStatus: ReportVerificationStatus;
  createdAt: string;
  expiresAt: string;
}

export interface WeatherSummary {
  temperatureC: number;
  rainProbabilityPct: number;
  visibilityMeters?: number;
  conditionLabel: string;
  advisory?: string;
  isDevelopmentFallback: boolean;
  fetchedAt: string;
}

export type MapTypeOption = 'Standard' | 'Satellite' | 'Hybrid' | 'Monochrome';
export type TransitFilterType = 'ALL' | 'BUS' | 'METRO' | 'RAIL';

export interface MapDetailsConfig {
  showAccessibilityReports: boolean;
  showSavedPlaces: boolean;
  showTransitStops: boolean;
  showFootpaths: boolean;
  enable3DPitch: boolean;
}

export interface ActiveNavigationState {
  isNavigating: boolean;
  isPaused?: boolean;
  stepIndex: number;
  totalSteps: number;
  currentInstruction?: string;
  lastSpokenInstruction?: string;
  currentGps?: LatLng;
  remainingMeters: number;
  remainingMinutes: number;
  arrivalText?: string;
}
