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
- **Phase 4 (Journey Planner, Mapping & Deterministic Ranking): Complete (AWS-Native)**
  - `amplify/functions/route-planner/handler.ts`: Amazon Location Service GeoPlaces (`SearchText` / `Geocode`), GeoRoutes (`CalculateRoutes` for `Car`, `Pedestrian`, and fallback/transit-oriented modes in `ap-south-1`), and OpenStreetMap Overpass accessibility tag enrichment (`wheelchair`, `highway=steps`, `incline`).
  - `src/services/mapping/`: `MappingProvider` abstraction (`mappingProvider.ts`) and `Journey` persistence.
  - `src/components/RouteMapView.tsx` & `.web.tsx`: Cross-platform MapLibre React Native (`@maplibre/maplibre-react-native`) vector map backed by Amazon Location Maps (`ap-south-1`) with origin/destination pins, GeoJSON route polyline rendering, tap-to-pin destination selection, and a safe Expo Go fallback when native MapLibre modules are absent.
  - `src/ranking/routeRanking.test.ts`: Automated unit tests for deterministic accessibility exclusions, ranking modes, temporary overrides, and confirmed-report penalties.
- **Upcoming Phases:**
  - Phase 5: Amazon Bedrock Converse API + `expo-speech-recognition` + Picovoice Porcupine (`"Hey Margdarshan"`).
  - Phase 6: Full GPS live navigation, off-route rerouting, and transit stop reminders.
  - Phase 7: Open-Meteo weather recommendations & S3 report image uploads.

---

## Setup & Local Development

### Prerequisites
- Node.js `v20+` / `v22+` and `npm`
- **Android Studio + Android SDK (`ANDROID_HOME`, `adb`)** or **EAS Build** (Amplify native modules, `@maplibre/maplibre-react-native`, speech recognition, and Porcupine require an Expo Development Build rather than Expo Go)
- Java **JDK 17 or JDK 21** recommended for Android Gradle builds

### Install & Check
```bash
npm install
npx tsc --noEmit
```

### Environment Variables
Copy `.env.example` to `.env.local` and supply keys as phases are activated:
- `EXPO_PUBLIC_AWS_REGION`: AWS region (`ap-south-1`)
- `EXPO_PUBLIC_AWS_LOCATION_API_KEY`: Restricted Amazon Location Service API key for MapLibre tile rendering
- `EXPO_PUBLIC_PICOVOICE_ACCESS_KEY`: Picovoice Porcupine key (Phase 5)
- Server-side AWS permissions (Amazon Location GeoPlaces/GeoRoutes and Amazon Bedrock IAM roles) are managed by Amplify IAM in `ap-south-1` and **never** stored in the mobile app.

### External (Non-AWS) API Dependencies
- **OpenStreetMap Overpass API (`https://overpass-api.de/api/interpreter`):** Disabled by default (`ENABLE_OSM_ENRICHMENT='false'` in `amplify/functions/route-planner/resource.ts`), keeping route calculation 100% AWS-backed and relying on Margdarshan's DynamoDB `AccessibilityReport` community layer as the primary accessibility data source. To explicitly enable optional, failure-safe Overpass corridor tag enrichment (`3.5s` timeout, non-blocking fallback), set `ENABLE_OSM_ENRICHMENT: 'true'` in `amplify/functions/route-planner/resource.ts` or the deployed Lambda environment.
- **Upcoming / Dev-Only:** Open-Meteo weather integration is not activated yet (scheduled for Phase 7; local sample weather only); `@expo/ngrok` is used strictly for developer Metro tunneling (`npm run start`).

### Amazon Bedrock APAC Cross-Region Inference & Privacy Notice
- `bedrockAssistant` is configured with `BEDROCK_MODEL_ID='apac.amazon.nova-lite-v1:0'` in source Region `ap-south-1` (Mumbai), subject to verifying model availability in your AWS project. Because `apac.amazon.nova-lite-v1:0` is an Asia-Pacific cross-Region inference profile, Amazon Bedrock may process inference requests **outside India** across these exact 6 destination Regions: `ap-south-1` (Mumbai), `ap-northeast-1` (Tokyo), `ap-northeast-2` (Seoul), `ap-northeast-3` (Osaka), `ap-southeast-1` (Singapore), and `ap-southeast-2` (Sydney), enforced by the two-statement `bedrock:InferenceProfileArn`-conditioned IAM policy in `amplify/backend.ts`.
- **Assistant Privacy & Data Minimization:** When Phase 5 enables Bedrock invocation, `askAssistant` / `bedrockAssistant` must transmit only the minimal navigation, mobility preference, and conversational context required to answer the user's request—never emergency contact details, phone numbers, email addresses, or unnecessary personal profile information.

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
