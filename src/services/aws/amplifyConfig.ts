import * as Crypto from 'expo-crypto';
import { Amplify, type ResourcesConfig } from 'aws-amplify';
import rawOutputs from '../../../amplify_outputs.json';

type OutputsRecord = Record<string, unknown>;

let configured = false;

/**
 * Ensures crypto.getRandomValues is available in Expo Go without requiring
 * non-Expo-Go native turbo modules at boot time.
 */
function ensureCryptoRandomValues(): void {
  const g = globalThis as unknown as {
    crypto?: { getRandomValues?: <T extends ArrayBufferView>(array: T) => T };
  };
  if (!g.crypto) {
    g.crypto = {};
  }
  if (typeof g.crypto.getRandomValues !== 'function') {
    g.crypto.getRandomValues = <T extends ArrayBufferView>(array: T): T => {
      const bytes = Crypto.getRandomBytes(array.byteLength);
      const target = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
      target.set(bytes);
      return array;
    };
  }
}

export function hasLiveAmplifyOutputs(): boolean {
  const outputs = rawOutputs as OutputsRecord;
  return Boolean(outputs && typeof outputs === 'object' && outputs.auth && outputs.data);
}

// Ensure Web Crypto getRandomValues is always present in Expo Go and React Native.
ensureCryptoRandomValues();

export function configureAmplifyIfReady(): boolean {
  if (configured) return true;
  if (!hasLiveAmplifyOutputs()) {
    return false;
  }

  try {
    // Load React Native Amplify adapters only when live outputs exist,
    // avoiding crashes in Expo Go when optional native modules are absent.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@aws-amplify/react-native');
  } catch {
    // Fallback cleanly when running inside Expo Go without custom native modules.
  }

  Amplify.configure(rawOutputs as ResourcesConfig);
  configured = true;
  return true;
}

export function isAmplifyReady(): boolean {
  return configured || hasLiveAmplifyOutputs();
}
