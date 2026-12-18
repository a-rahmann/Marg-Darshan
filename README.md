# Margdarshan — Inclusive Navigation & Intelligent Travel Companion

> **Tagline:** Your world. Your way. Your journey.

Margdarshan is an AI-powered, accessibility-first navigation and travel companion built with **React Native (Expo SDK 58 Development Build + TypeScript)** and **AWS Amplify Gen 2**.

---

## Project Status

- **Phase 1 (Project Foundation): Complete**
  - Expo SDK 58 TypeScript project configured with **Expo Router** (`src/app/`).
  - Accessible, high-contrast & dynamic-typography design system (`src/theme/`).
  - Typed domain models (`src/types/domain.ts`) and i18n-ready language layer (`src/i18n/`).
  - Deterministic, explainable `RouteRankingEngine` (`src/ranking/routeRanking.ts`) with strict accessibility exclusions and verified-report filtering.
  - Complete guided flow skeletons: Auth, 6-step Onboarding, Home Dashboard, Smart Journey Planner (with temporary trip overrides), Route Comparison, Live Navigation with configurable haptics (`expo-haptics`), Arrival Confirmation, Assistant, Profile, and Community Reports.
- **Phase 2 (AWS Foundation): Complete (Backend Definitions + Client Integration)**
  - `amplify/auth/resource.ts`: Amazon Cognito email/password authentication.
  - `amplify/data/resource.ts`: AppSync + DynamoDB schema (`UserProfile`, `EmergencyContact`, `MobilityPreferences`, `InterfacePreferences`, `Journey`, `AccessibilityReport` with `listReportsByStatusAndCell` secondary index, plus custom queries `planRoutes` and `askAssistant`).
  - `amplify/storage/resource.ts`: S3 bucket `margdarshanReportMedia` (`reports/{entity_id}/*`) for community report photos.
  - `amplify/functions/`: `routePlanner` and `bedrockAssistant` Lambdas with least-privilege Bedrock IAM permissions in `amplify/backend.ts`.
  - `src/services/aws/`: `amplifyConfig.ts` and `awsConnectivity.ts` with safe local placeholder fallback until `npx ampx sandbox` generates live `amplify_outputs.json`.
- **Phase 3 (Profile Onboarding, Cognito Auth & DynamoDB Sync): Complete**
  - `src/services/aws/authService.ts`: Amazon Cognito sign-in, sign-up, email verification code confirmation, password reset, session restoration, and sign-out (with automatic local dev fallback before `npx ampx sandbox`).
  - `src/services/aws/profileSync.ts`: Bidirectional AppSync/DynamoDB sync for `UserProfile` (including `HomeAddress`), `EmergencyContact`, `MobilityPreferences`, and `InterfacePreferences` alongside `AsyncStorage` offline caching.
  - Post-profile **Home Address** step (`src/app/(onboarding)/home-address.tsx`) integrated with Home Dashboard, Journey Planner, and Profile.
- **Phase 4 (Journey Planner, Mapping & Deterministic Ranking): Complete**
  - `amplify/functions/route-planner/handler.ts`: Google Places API (New) text search, Google Routes API v2 (`DRIVE`, `WALK`, `TRANSIT`, `MULTIMODAL`), and OpenStreetMap Overpass accessibility tag enrichment (`wheelchair`, `highway=steps`, `incline`).
  - `src/services/mapping/`: `MappingProvider` abstraction (`mappingProvider.ts`), encoded polyline decoder (`polyline.ts`), and `Journey` persistence.
  - `src/components/RouteMapView.tsx` & `.web.tsx`: Cross-platform interactive map with origin/destination pins, route polyline rendering, and tap-to-pin destination selection.
  - `src/ranking/routeRanking.test.ts`: Automated unit tests for deterministic accessibility exclusions, ranking modes, temporary overrides, and confirmed-report penalties.
- **Upcoming Phases:**
  - Phase 5: Amazon Bedrock Converse API + `expo-speech-recognition` + Picovoice Porcupine.
  - Phase 4: Google Routes API v2 + Places API + OSM accessibility metadata.
  - Phase 5: Amazon Bedrock Converse API + `expo-speech-recognition` + Picovoice Porcupine (`"Hey Margdarshan"`).
  - Phase 6: Full GPS live navigation, off-route rerouting, and transit stop reminders.
  - Phase 7: Open-Meteo weather recommendations & S3 report image uploads.

---

## Setup & Local Development

### Prerequisites
- Node.js `v20+` / `v22+` and `npm`
- **Android Studio + Android SDK (`ANDROID_HOME`, `adb`)** or **EAS Build** (Amplify native modules, `react-native-maps`, speech recognition, and Porcupine require an Expo Development Build rather than Expo Go)
- Java **JDK 17 or JDK 21** recommended for Android Gradle builds

### Install & Check
```bash
npm install
npx tsc --noEmit
```

### Environment Variables
Copy `.env.example` to `.env.local` and supply keys as phases are activated:
- `EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY`: Restricted Google Maps Android SDK key
- `EXPO_PUBLIC_PICOVOICE_ACCESS_KEY`: Picovoice Porcupine key (Phase 5)
- Server-side secrets (`GOOGLE_MAPS_SERVER_API_KEY`, Bedrock IAM permissions) are managed in AWS Amplify Secrets / IAM and **never** stored in the mobile app.

### AWS Amplify Gen 2 Deployment (Phase 2+)
1. Install AWS CLI v2 and configure credentials:
   ```bash
   aws configure
   ```
2. Deploy the personal cloud sandbox (generates `amplify_outputs.json` automatically):
   ```bash
   npx ampx sandbox
   ```
3. In the app, open **My Profile -> Test AWS Amplify Connectivity** to verify Cognito, AppSync, and Lambda connectivity.

### Running on Android
```bash
npx expo prebuild
npx expo run:android
```
Or start Metro for an existing development build:
```bash
npx expo start --dev-client
```
