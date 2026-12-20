const MAX_48_BIT = 0xffffffffffff;
const MAX_12_BIT = 0xfff;
const UUID_V7_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const HEX_TABLE: readonly string[] = Array.from({ length: 256 }, (_, i) =>
  i.toString(16).padStart(2, '0'),
);

let lastMs = -1;
let counter = 0;

/**
 * Generates an RFC 9562 UUIDv7 string that is monotonic within this process.
 *
 * Uses a 12-bit counter in `rand_a` with carry into the timestamp when
 * multiple ids are generated within the same millisecond.
 */
export function newId(now?: number): string {
  const inputMs = now === undefined ? Date.now() : Math.floor(now);
  if (!Number.isFinite(inputMs) || inputMs < 0 || inputMs > MAX_48_BIT) {
    throw new RangeError(
      `UUIDv7 timestamp must be a finite 48-bit non-negative integer, got ${String(now)}`,
    );
  }

  if (inputMs > lastMs) {
    lastMs = inputMs;
    counter = 0;
  } else {
    counter += 1;
    if (counter > MAX_12_BIT) {
      counter = 0;
      lastMs += 1;
      if (lastMs > MAX_48_BIT) {
        throw new RangeError('UUIDv7 48-bit timestamp overflow');
      }
    }
  }

  const bytes = new Uint8Array(16);
  // 48-bit big-endian Unix timestamp in milliseconds
  bytes[0] = Math.floor(lastMs / 0x10000000000) & 0xff;
  bytes[1] = Math.floor(lastMs / 0x100000000) & 0xff;
  bytes[2] = (lastMs >>> 24) & 0xff;
  bytes[3] = (lastMs >>> 16) & 0xff;
  bytes[4] = (lastMs >>> 8) & 0xff;
  bytes[5] = lastMs & 0xff;

  // Version 7 (0111) + 12-bit monotonic counter in rand_a
  bytes[6] = 0x70 | ((counter >> 8) & 0x0f);
  bytes[7] = counter & 0xff;

  // 62 bits of randomness in rand_b + variant 10
  const randB = bytes.subarray(8, 16);
  globalThis.crypto.getRandomValues(randB);
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  return (
    HEX_TABLE[bytes[0]] +
    HEX_TABLE[bytes[1]] +
    HEX_TABLE[bytes[2]] +
    HEX_TABLE[bytes[3]] +
    '-' +
    HEX_TABLE[bytes[4]] +
    HEX_TABLE[bytes[5]] +
    '-' +
    HEX_TABLE[bytes[6]] +
    HEX_TABLE[bytes[7]] +
    '-' +
    HEX_TABLE[bytes[8]] +
    HEX_TABLE[bytes[9]] +
    '-' +
    HEX_TABLE[bytes[10]] +
    HEX_TABLE[bytes[11]] +
    HEX_TABLE[bytes[12]] +
    HEX_TABLE[bytes[13]] +
    HEX_TABLE[bytes[14]] +
    HEX_TABLE[bytes[15]]
  );
}

/** Returns true if [value] is a syntactically valid RFC 9562 UUIDv7 string. */
export function isValidUuidV7(value: string): boolean {
  return UUID_V7_REGEX.test(value);
}
