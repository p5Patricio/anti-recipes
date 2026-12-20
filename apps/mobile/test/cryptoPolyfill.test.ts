import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { isValidUuidV7, newId } from '@anti-recipes/shared';

jest.mock('expo-crypto', () => ({
  getRandomValues: <T extends ArrayBufferView>(array: T): T => {
    const view = new Uint8Array(
      array.buffer,
      array.byteOffset,
      array.byteLength,
    );
    for (let i = 0; i < view.length; i += 1) {
      view[i] = (i * 37 + 11) & 0xff;
    }
    return array;
  },
}));

import { ensureCryptoGetRandomValues } from '../src/polyfills/crypto';

describe('Hermes crypto getRandomValues polyfill', () => {
  const originalCrypto = globalThis.crypto;

  afterEach(() => {
    Object.defineProperty(globalThis, 'crypto', {
      value: originalCrypto,
      configurable: true,
      writable: true,
    });
  });

  it('installs getRandomValues when globalThis.crypto is undefined', () => {
    Object.defineProperty(globalThis, 'crypto', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    ensureCryptoGetRandomValues();

    expect(typeof globalThis.crypto.getRandomValues).toBe('function');
    expect(isValidUuidV7(newId())).toBe(true);
  });

  it('preserves an existing getRandomValues implementation', () => {
    const custom = jest.fn(<T extends ArrayBufferView>(arr: T): T => arr);
    Object.defineProperty(globalThis, 'crypto', {
      value: { getRandomValues: custom },
      configurable: true,
      writable: true,
    });

    ensureCryptoGetRandomValues();

    expect(globalThis.crypto.getRandomValues).toBe(custom);
  });
});
