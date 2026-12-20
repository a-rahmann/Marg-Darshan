import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';

type ExpoSpeechRecognitionModuleType =
  typeof import('expo-speech-recognition')['ExpoSpeechRecognitionModule'];

function loadSpeechModule(): ExpoSpeechRecognitionModuleType | null {
  if (Platform.OS === 'web') return null;
  try {
    // Check Expo's native module registry BEFORE requiring expo-speech-recognition,
    // because its top-level import calls requireNativeModule('ExpoSpeechRecognition')
    // which throws an uncaught RedBox error in older Development Builds.
    const expoGlobal = globalThis as {
      expo?: { modules?: Record<string, unknown> };
    };
    const hasExpoModule = Boolean(expoGlobal.expo?.modules?.ExpoSpeechRecognition);
    if (!hasExpoModule) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pkg = require('expo-speech-recognition') as typeof import('expo-speech-recognition');
    const mod = pkg?.ExpoSpeechRecognitionModule;
    if (!mod || typeof mod.start !== 'function') return null;
    return mod;
  } catch {
    return null;
  }
}

function confirmMicrophonePrompt(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'Allow Microphone Access',
      'Margdarshan uses your microphone for voice destination search and 2-way voice assistant.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Allow', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}

export interface UseVoiceRecognitionOptions {
  lang?: string;
  continuous?: boolean;
  silentIfNotGranted?: boolean;
  onPartialResult?: (transcript: string) => void;
  onFinalResult?: (transcript: string) => void;
  onError?: (message: string) => void;
}

export function useVoiceRecognition({
  lang = 'en-IN',
  continuous = false,
  silentIfNotGranted = false,
  onPartialResult,
  onFinalResult,
  onError,
}: UseVoiceRecognitionOptions) {
  const speechMod = useMemo(() => loadSpeechModule(), []);
  const [listening, setListening] = useState(false);

  const partialRef = useRef(onPartialResult);
  const finalRef = useRef(onFinalResult);
  const errorRef = useRef(onError);
  useEffect(() => {
    partialRef.current = onPartialResult;
    finalRef.current = onFinalResult;
    errorRef.current = onError;
  }, [onPartialResult, onFinalResult, onError]);

  useEffect(() => {
    if (!speechMod) return;

    const subResult = speechMod.addListener('result', (event) => {
      const transcript = event.results?.[0]?.transcript?.trim() ?? '';
      if (!transcript) return;
      if (event.isFinal) {
        setListening(false);
        finalRef.current?.(transcript);
      } else {
        partialRef.current?.(transcript);
      }
    });

    const subEnd = speechMod.addListener('end', () => {
      setListening(false);
    });

    const subError = speechMod.addListener('error', (event) => {
      setListening(false);
      errorRef.current?.(event.message || 'Voice recognition error');
    });

    return () => {
      subResult.remove();
      subEnd.remove();
      subError.remove();
    };
  }, [speechMod]);

  const startListening = useCallback(async () => {
    if (!speechMod) {
      Alert.alert(
        'Voice Input Unavailable',
        'Rebuild your Development Build (npx expo run:android or eas build) so the native microphone module is included.',
        [{ text: 'OK' }]
      );
      return false;
    }
    try {
      const current = await speechMod.getPermissionsAsync();
      if (!current.granted) {
        if (silentIfNotGranted) {
          return false;
        }
        const userAllowed = await confirmMicrophonePrompt();
        if (!userAllowed) {
          return false;
        }
        const perm = await speechMod.requestPermissionsAsync();
        if (!perm.granted) {
          errorRef.current?.('Microphone permission was denied.');
          return false;
        }
      }
      setListening(true);
      speechMod.start({
        lang,
        interimResults: true,
        continuous,
      });
      return true;
    } catch {
      setListening(false);
      Alert.alert(
        'Voice Input Unavailable',
        'Native speech recognition is not included in this build yet. Rebuild your Development Build to enable voice input.',
        [{ text: 'OK' }]
      );
      return false;
    }
  }, [continuous, lang, silentIfNotGranted, speechMod]);

  const stopListening = useCallback(() => {
    if (!speechMod) return;
    try {
      speechMod.stop();
    } catch {
      // ignore
    } finally {
      setListening(false);
    }
  }, [speechMod]);

  return {
    available: Boolean(speechMod),
    listening,
    startListening,
    stopListening,
  };
}
