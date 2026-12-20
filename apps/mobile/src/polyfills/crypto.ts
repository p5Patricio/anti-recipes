import { getRandomValues } from 'expo-crypto';

/**
 * Installs `globalThis.crypto.getRandomValues` backed by `expo-crypto` when
 * the JS runtime (e.g. Hermes on Android) does not provide Web Crypto.
 */
export function ensureCryptoGetRandomValues(): void {
  const g = globalThis as {
    crypto?: {
      getRandomValues?: typeof getRandomValues;
    };
  };

  if (!g.crypto) {
    g.crypto = { getRandomValues };
  } else if (typeof g.crypto.getRandomValues !== 'function') {
    g.crypto.getRandomValues = getRandomValues;
  }
}

ensureCryptoGetRandomValues();
