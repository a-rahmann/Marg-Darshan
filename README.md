<div align="center">
  <h1>Margdarshan</h1>
  <p><b>Inclusive Navigation &amp; Intelligent Travel Companion</b></p>
  <p><i>Your world. Your way. Your journey.</i></p>
</div>

<p align="center">
  <a href="https://youtu.be/2pqd2fAYxt8"><img src="https://img.shields.io/badge/Watch_Demo_Video-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Watch Demo Video"></a>
  <a href="https://expo.dev/artifacts/eas/QuMs2og4fZv9L5OGmUsa6LWCwec4lNGkU_aX40KaCDw.apk"><img src="https://img.shields.io/badge/Download_for_Android-3DDC84?style=for-the-badge&logo=android&logoColor=black" alt="Download for Android APK"></a>
</p>

<p align="center">
  <a href="https://github.com/a-rahmann/Marg-Darshan/actions/workflows/ci.yml"><img src="https://github.com/a-rahmann/Marg-Darshan/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI/CD"></a>
  <img src="https://img.shields.io/badge/Expo_SDK-58-000020?logo=expo&logoColor=white" alt="Expo SDK 58">
  <img src="https://img.shields.io/badge/React_Native-0.88-20232A?logo=react&logoColor=61DAFB" alt="React Native">
  <img src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/AWS-Amplify_Gen_2-FF9900?logo=amazonaws&logoColor=white" alt="AWS Amplify Gen 2">
  <img src="https://img.shields.io/badge/Bedrock-Nova_Lite-232F3E" alt="Amazon Bedrock Nova Lite">
</p>

**Margdarshan is an accessibility-first navigation and AI travel companion built for commuters with diverse mobility, visual, hearing, and communication needs.** It combines deterministic, barrier-aware route ranking with live transit overlays, a conversational voice assistant powered by Amazon Bedrock, community barrier reporting, and a one-hold Emergency SOS alert system.

**Contents**

- [Demo & Download](#demo--download) · [Why It Exists](#why-it-exists) · [Features](#features)
- [How It Works](#how-it-works) · [Architecture & Tech Stack](#architecture--tech-stack) · [Project Structure](#project-structure)
- [Run Locally](#run-locally) · [Testing](#testing) · [Deploy to AWS](#deploy-to-aws) · [Android App](#android-app)

---

## Demo & Download

| Resource | Link |
|---|---|
| **YouTube App Walkthrough** | [Watch on YouTube](https://youtu.be/2pqd2fAYxt8) |
| **Android APK (Standalone)** | [Download `.apk`](https://expo.dev/artifacts/eas/QuMs2og4fZv9L5OGmUsa6LWCwec4lNGkU_aX40KaCDw.apk) |
| **EAS Build Page** | [View Build & QR Code](https://expo.dev/accounts/jaspreet99s-team/projects/margdarshan/builds/2d014ad5-2ce2-442b-adb5-028d0198b1dc) |

<p align="center">
  <a href="https://youtu.be/2pqd2fAYxt8">
    <img src="https://img.youtube.com/vi/2pqd2fAYxt8/hqdefault.jpg" alt="Margdarshan App Demo Video" width="520">
  </a>
</p>

---

## Why It Exists

Standard map apps optimize almost exclusively for speed or driving distance. For wheelchair users, elderly travellers, people recovering from injuries, or commuters with visual or hearing impairments, a "5-minute walk" can hide steep slopes, broken lifts, missing curb ramps, or blocked footpaths.

Margdarshan addresses this in three ways:

- **Accessibility-first ranking.** Every route is scored and filtered by the user's actual walking limit, stair/slope tolerance, and mobility aid — never assuming unknown accessibility is safe.
- **Community-verified barriers.** Commuters report blocked footpaths, broken lifts, or missing ramps; confirmed reports automatically penalize affected route segments.
- **Hands-free control & safety.** A voice-enabled AI companion can search places, compare routes, add stops, and start navigation, while Emergency SOS lets the user alert a trusted contact with their live coordinates.

---

## Features

### Smart Accessibility Routing
- **6-step onboarding profile:** Captures language (`English`, `हिन्दी`, `తెలుగు`), accessibility needs, emergency contacts, mobility limits (walking distance, stairs, slopes, walking aids), and interface/communication preferences.
- **Deterministic `RouteRankingEngine`:** Ranks routes by `BALANCED`, `FASTEST`, or `CHEAPEST`, strictly excluding stair routes when required and applying cautious penalties for unverified segments.
- **Temporary trip overrides:** Override walking distance or stair preferences for a single journey without mutating your saved profile.

### Live Map, Transit & Place Discovery
- **Amazon Location Service + MapLibre:** Vector maps (`Standard`, `Monochrome`, `Satellite`, `Hybrid`) with tap-to-select pins, north-reset compass, GPS recentering, and quick-category chips (`Home`, `Bus Stops`, `Metro`, `Railway`, `Hospitals`, `Cafes`, `Parks`).
- **Transit & footpath overlays:** Displays Hyderabad Metro lines (with zoom-adaptive station markers), nearby bus/rail stops, and walking footpaths.
- **Rich place details & weather:** Shows place category, address, accessibility hints, and live weather for any selected destination.

### Voice AI Companion & Turn-by-Turn Navigation
- **Bedrock Converse tool-calling:** Powered by `apac.amazon.nova-lite-v1:0` in `ap-south-1` with a centralized `AppActionRegistry` to search destinations, plan routes, add waypoints, switch screens, and read live navigation status.
- **Home quick-command bar & dedicated Assistant:** Type or speak commands in English, Hindi, or Telugu with synchronized voice output and interruption controls.
- **Live navigation:** Turn-by-turn guidance with a 3D guide character, compass heading, rerouting, step list, and configurable haptic alerts (`expo-haptics`).

### Emergency SOS & Community Reports
- **Emergency SOS tab:** Hold-for-5-seconds circular arming button followed by a confirmation tap to send an emergency SMS with live GPS coordinates via **AWS AppSync + Lambda + Amazon SNS**.
- **Community Barrier Reports:** Accessible from the side drawer; submit barrier reports with category, location, description, and optional photo upload to **Amazon S3**.

---

## How It Works

```mermaid
sequenceDiagram
    actor U as Traveller
    participant App as Margdarshan (Expo RN)
    participant AppSync as AWS AppSync + Cognito
    participant Loc as Amazon Location (GeoPlaces / GeoRoutes)
    participant AI as Amazon Bedrock (Nova Lite)
    participant SNS as Amazon SNS

    U->>App: Ask "Find an accessible route to Charminar"
    App->>AppSync: askAssistant (minimal journey context)
    AppSync->>AI: Bedrock Converse + AppActionRegistry tools
    AI-->>App: Tool call: search & calculate routes
    App->>AppSync: planRoutes
    AppSync->>Loc: SearchText + CalculateRoutes (ap-south-1)
    Loc-->>App: Route geometry & steps
    App-->>U: Ranked accessible routes + voice summary
    U->>App: Hold SOS 5s & confirm
    App->>AppSync: sendSosAlert
    AppSync->>SNS: Publish transactional SMS with GPS link
```

---

## Architecture & Tech Stack

| Layer | Technology |
|---|---|
| **Mobile & Web App** | Expo SDK 58, React Native `0.88`, React `19`, TypeScript `6`, Expo Router |
| **Maps & Spatial** | `@maplibre/maplibre-react-native`, Amazon Location Service v2 (`GeoMaps`, `GeoPlaces`, `GeoRoutes`) |
| **Backend & Auth** | AWS Amplify Gen 2, Amazon Cognito, AWS AppSync (GraphQL), Amazon DynamoDB, Amazon S3 |
| **AI & Messaging** | Amazon Bedrock (`apac.amazon.nova-lite-v1:0` in `ap-south-1`), Amazon SNS (`sos-notifier` Lambda) |
| **Voice & Sensors** | `expo-speech-recognition`, `expo-speech`, `expo-location`, `expo-haptics`, `expo-image-picker` |
| **CI/CD & Builds** | GitHub Actions (`Test, Typecheck, Lint & Bundle`), EAS Build (`development`, `preview`, `production`) |

---

## Project Structure

```text
Margdarshan/
├── amplify/
│   ├── auth/resource.ts                  # Amazon Cognito email auth
│   ├── data/resource.ts                  # AppSync + DynamoDB models & custom queries/mutations
│   ├── storage/resource.ts               # S3 bucket for community report photos
│   ├── backend.ts                        # Least-privilege IAM policies (Location, Bedrock, SNS)
│   └── functions/
│       ├── route-planner/                # GeoPlaces + GeoRoutes Lambda
│       ├── bedrock-assistant/            # Bedrock Converse tool-calling Lambda + unit tests
│       └── sos-notifier/                 # Amazon SNS Emergency SOS SMS Lambda + unit tests
├── src/
│   ├── app/                              # Expo Router screens
│   │   ├── (auth)/                       # Sign In, Sign Up, Forgot Password
│   │   ├── (onboarding)/                 # 6-step profile, accessibility, SOS contact, mobility, UI prefs
│   │   ├── (tabs)/                       # Home map, Assistant, Emergency SOS, Profile, Reports
│   │   ├── journey/                      # Planner, Route Comparison, Live Navigation, Arrived
│   │   ├── profile/                      # Edit Profile & Avatar picker
│   │   └── reports/                      # Submit Accessibility Barrier Report
│   ├── components/                       # FloatingNavBar, ProfileSidebar, RouteMapView, HomeAssistantBar, etc.
│   ├── context/AppContext.tsx            # Global state, profile sync, journey & navigation state
│   ├── i18n/                             # English (en), Hindi (hi), Telugu (te) translations
│   ├── ranking/                          # Deterministic RouteRankingEngine + tests
│   └── services/                         # AWS clients, mapping provider, voice pipeline, weather, haptics
├── eas.json                              # EAS Build profiles (development, preview APK, production)
└── package.json
```

---

## Run Locally

### Prerequisites
- Node.js `v20+` and `npm`
- Expo Go (UI/web preview) or an Android device/emulator with EAS development/preview build for native MapLibre & speech modules

### Install & Start
```bash
git clone https://github.com/a-rahmann/Marg-Darshan.git
cd Marg-Darshan
npm install
cp .env.example .env.local
```

Add your client environment variables in `.env.local`:
- `EXPO_PUBLIC_AWS_REGION=ap-south-1`
- `EXPO_PUBLIC_AWS_LOCATION_API_KEY=<your-amazon-location-api-key>` (for MapLibre map tiles and direct GeoPlaces/GeoRoutes)

Start the Expo dev server:
```bash
npx expo start
```

---

## Testing

Run the full local verification suite (TypeScript checks, ESLint, and Node unit tests for route ranking, assistant logic, Amazon Location parsing, Bedrock core, and SOS SNS formatting):

```bash
npx tsc --noEmit
npx tsc --noEmit -p amplify/tsconfig.json
npx eslint src
npm test
```

---

## Deploy to AWS

1. Authenticate with the AWS CLI (v2.32.0+) in `ap-south-1`:
   ```bash
   aws login
   ```
2. Deploy the Amplify Gen 2 sandbox (generates `amplify_outputs.json` automatically):
   ```bash
   npx ampx sandbox
   ```

> **Privacy & Regional Notes:**
> - `bedrockAssistant` uses the `apac.amazon.nova-lite-v1:0` inference profile from `ap-south-1` and strips emergency contacts, phone numbers, email addresses, and personal PII before sending journey context to the model.
> - New AWS accounts start in the **Amazon SNS SMS Sandbox** — verify test recipient numbers in SNS or request production SMS access before sending live Emergency SOS texts.

---

## Android App

**[Download the standalone Android APK](https://expo.dev/artifacts/eas/QuMs2og4fZv9L5OGmUsa6LWCwec4lNGkU_aX40KaCDw.apk)** (or open the [EAS Build page](https://expo.dev/accounts/jaspreet99s-team/projects/margdarshan/builds/2d014ad5-2ce2-442b-adb5-028d0198b1dc) to scan the QR code on Android).

To build a fresh standalone APK yourself with EAS:
```bash
npx eas-cli@latest build --platform android --profile preview
```
