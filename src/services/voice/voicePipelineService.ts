import * as Speech from 'expo-speech';
import { GenderOption, LanguageCode } from '../../types/domain';
import { getSpeechLocale } from '../../i18n';

export const WAKE_PHRASE = 'Hey Aira';

export function getWakeHonorific(gender?: GenderOption): string {
  return gender === 'FEMALE' ? "ma'am" : 'sir';
}

export function buildWakeAcknowledgement(
  gender?: GenderOption,
  language: LanguageCode = 'EN'
): string {
  const honorific = getWakeHonorific(gender);
  if (language === 'HI') {
    return gender === 'FEMALE' ? 'जी मैडम।' : 'जी सर।';
  }
  if (language === 'TE') {
    return gender === 'FEMALE' ? 'అవును మేడమ్.' : 'అవును సార్.';
  }
  return `Yes, ${honorific}.`;
}

export function isWakeWordOnly(transcript: string): boolean {
  const clean = transcript
    .trim()
    .toLowerCase()
    .replace(/[.,!?।]+$/g, '')
    .trim();
  return (
    /(?:^|\s)(?:hey|hi|ok|okay|hello)?\s*(?:aira|ayra|eyra|ira|aera|era|ara|haira|heera|hira|ayira|aayra|margdarshan)$/i.test(
      clean
    ) ||
    /^(?:हे\s*)?(?:आइरा|आयरा|मार्गदर्शन)$/u.test(clean) ||
    /^(?:హే\s*)?(?:ఐరా|మార్గదర్శన్)$/u.test(clean)
  );
}

export function stripWakeWordPrefix(transcript: string): string {
  const m = transcript.match(
    /(?:hey|hi|ok|okay|hello)?\s*(?:aira|ayra|eyra|ira|aera|era|ara|haira|heera|hira|ayira|aayra|margdarshan)[\s,.:!?-]*(.+)$/i
  );
  if (m?.[1]) {
    return m[1].trim();
  }
  return transcript
    .replace(
      /^(?:hey|hi|ok|okay|hello)?\s*(?:aira|ayra|eyra|ira|aera|era|ara|haira|heera|hira|ayira|aayra|margdarshan|हे\s*आइरा|आइरा|मार्गदर्शन|హే\s*ఐరా|ఐరా|మార్గదర్శన్)[\s,.:!?।-]*/iu,
      ''
    )
    .trim();
}

export type SpeechInputEngine = 'TRANSCRIBE_STREAMING' | 'DEVICE_NATIVE';
export type SpeechOutputEngine = 'AMAZON_POLLY' | 'DEVICE_NATIVE_TTS';

/**
 * Future real-time bidirectional speech-to-speech evaluation interface
 * (Amazon Nova 2.5 Sonic). Not active in this phase.
 */
export interface NovaSonicEvaluationAdapter {
  readonly modelId: 'amazon.nova-2-sonic-v1:0';
  readonly supported: false;
  readonly reason: 'Uses bidirectional streaming API with separate regional & language constraints';
}

export interface WakeWordStatus {
  engine: 'PICOVOICE_PORCUPINE' | 'MANUAL_FALLBACK';
  wakePhrase: string;
  active: boolean;
  foregroundOnly: true;
  note: string;
}

/**
 * Checks whether Picovoice Porcupine native module & access key are configured.
 * Operates strictly in foreground / active foreground-service mode on Android.
 */
export function getWakeWordStatus(): WakeWordStatus {
  const accessKey = (process.env.EXPO_PUBLIC_PICOVOICE_ACCESS_KEY || '').trim();
  const expoGlobal = globalThis as {
    expo?: { modules?: Record<string, unknown> };
  };
  const hasPorcupineNative = Boolean(
    expoGlobal.expo?.modules?.PvPorcupine ||
      expoGlobal.expo?.modules?.PorcupineManager
  );

  if (accessKey && hasPorcupineNative) {
    return {
      engine: 'PICOVOICE_PORCUPINE',
      wakePhrase: WAKE_PHRASE,
      active: true,
      foregroundOnly: true,
      note: `Wake word "${WAKE_PHRASE}" active while app/foreground service is running.`,
    };
  }

  return {
    engine: 'MANUAL_FALLBACK',
    wakePhrase: WAKE_PHRASE,
    active: false,
    foregroundOnly: true,
    note: 'Manual microphone activation active (Porcupine AccessKey & native module required for hands-free wake word).',
  };
}

/**
 * Amazon Polly supports Indian English (en-IN, e.g. Kajal) and Hindi (hi-IN, e.g. Kajal/Aditi),
 * but does NOT support Telugu (te-IN). Telugu automatically routes to native Android/iOS TTS.
 */
export function selectTtsEngineForLanguage(
  lang: LanguageCode,
  pollyEndpointConfigured: boolean
): { engine: SpeechOutputEngine; voiceId?: string; locale: string } {
  const locale = getSpeechLocale(lang);
  if (lang === 'TE') {
    return { engine: 'DEVICE_NATIVE_TTS', locale };
  }
  if (pollyEndpointConfigured) {
    return {
      engine: 'AMAZON_POLLY',
      voiceId: 'Kajal',
      locale,
    };
  }
  return { engine: 'DEVICE_NATIVE_TTS', locale };
}

export function stopAllVoiceOutput(): void {
  try {
    Speech.stop();
  } catch {
    // ignore
  }
}

export function speakAssistantResponse(params: {
  text: string;
  language: LanguageCode;
  speechSpeed: number;
  onStart?: () => void;
  onDone?: () => void;
  onStopped?: () => void;
}): SpeechOutputEngine {
  const pollyUrl = (process.env.EXPO_PUBLIC_POLLY_ENDPOINT || '').trim();
  const selection = selectTtsEngineForLanguage(params.language, Boolean(pollyUrl));

  Speech.stop();
  params.onStart?.();
  Speech.speak(params.text, {
    language: selection.locale,
    rate: params.speechSpeed,
    onDone: params.onDone,
    onStopped: params.onStopped,
    onError: params.onDone,
  });

  return selection.engine;
}
