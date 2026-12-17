import { describe, expect, it } from 'vitest';
import { isValidUuidV7, newId } from '../../src/ids/uuid';

describe('UUIDv7', () => {
  it('generates 10,000 strictly increasing valid UUIDv7 ids with a frozen timestamp', () => {
    const frozenNow = 1_760_000_000_000;
    const ids: string[] = [];

    for (let i = 0; i < 10_000; i += 1) {
      ids.push(newId(frozenNow));
    }

    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      expect(isValidUuidV7(id)).toBe(true);
      if (i > 0) {
        expect(id > ids[i - 1]).toBe(true);
      }
    }
  });

  it('sets version nibble to 7 and variant bits to 10', () => {
    const id = newId(1_760_000_001_000);
    const parts = id.split('-');
    expect(parts).toHaveLength(5);
    expect(parts[2][0]).toBe('7');

    const variantNibble = parseInt(parts[3][0], 16);
    expect(variantNibble & 0b1100).toBe(0b1000);
  });

  it('rejects invalid UUIDv7 strings', () => {
    expect(isValidUuidV7('not-a-uuid')).toBe(false);
    expect(isValidUuidV7('')).toBe(false);
    // Version 4 UUID (version nibble is 4, not 7)
    expect(isValidUuidV7('550e8400-e29b-41d4-a716-446655440000')).toBe(false);
    // Wrong variant nibble (0 instead of 8/9/a/b)
    expect(isValidUuidV7('0192b5e0-1234-7000-0000-000000000000')).toBe(false);
    // Wrong variant nibble (c instead of 8/9/a/b)
    expect(isValidUuidV7('0192b5e0-1234-7000-c000-000000000000')).toBe(false);
    // Extra characters
    expect(isValidUuidV7('0192b5e0-1234-7000-8000-0000000000000')).toBe(false);
  });

  it('generates valid monotonic ids when using default clock', () => {
    const a = newId();
    const b = newId();
    expect(isValidUuidV7(a)).toBe(true);
    expect(isValidUuidV7(b)).toBe(true);
    expect(b > a).toBe(true);
  });
});
