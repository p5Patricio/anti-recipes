import 'dart:math';

final _secureRandom = Random.secure();

int _systemNowMs() => DateTime.now().millisecondsSinceEpoch;

final _uuidV7Pattern = RegExp(
  r'^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
);

/// Monotonic RFC 9562 version 7 UUID generator.
///
/// Layout (128 bits, big-endian):
/// - bits 0..47:   48-bit Unix timestamp in milliseconds
/// - bits 48..51:  version `0111` (7)
/// - bits 52..63:  12-bit `rand_a` (random on a fresh millisecond, incremented
///                 monotonically when the clock does not advance or moves
///                 backwards, carrying into the timestamp on overflow)
/// - bits 64..65:  RFC 9562 variant `10`
/// - bits 66..127: 62 random bits from [Random.secure]
///
/// Supplying [random] and/or [nowMs] isolates deterministic tests from the
/// process-wide generator.
class UuidV7Generator {
  UuidV7Generator({Random? random, int Function()? nowMs})
    : _random = random ?? _secureRandom,
      _nowMs = nowMs ?? _systemNowMs;

  final Random _random;
  final int Function() _nowMs;

  int _lastTimestampMs = -1;
  int _lastRandA = 0;

  /// Generates the next lowercase UUIDv7 string, strictly greater lexically
  /// than every previous value returned by this generator.
  String next() {
    final rawNow = _nowMs();
    final now = rawNow < 0 ? 0 : rawNow;

    int ts;
    int randA;
    if (now > _lastTimestampMs) {
      ts = now;
      randA = ((_random.nextInt(256) & 0x0f) << 8) | _random.nextInt(256);
    } else {
      ts = _lastTimestampMs;
      randA = _lastRandA + 1;
      if (randA > 0xfff) {
        randA = 0;
        ts += 1;
      }
    }

    _lastTimestampMs = ts;
    _lastRandA = randA;

    final bytes = List<int>.filled(16, 0);
    // 48-bit big-endian Unix millisecond timestamp.
    bytes[0] = (ts >> 40) & 0xff;
    bytes[1] = (ts >> 32) & 0xff;
    bytes[2] = (ts >> 24) & 0xff;
    bytes[3] = (ts >> 16) & 0xff;
    bytes[4] = (ts >> 8) & 0xff;
    bytes[5] = ts & 0xff;

    // Version 7 (0111) + 12-bit monotonic rand_a.
    bytes[6] = 0x70 | ((randA >> 8) & 0x0f);
    bytes[7] = randA & 0xff;

    // Variant 10xx + 62 random bits (rand_b).
    bytes[8] = (_random.nextInt(256) & 0x3f) | 0x80;
    for (var i = 9; i < 16; i++) {
      bytes[i] = _random.nextInt(256);
    }

    final buffer = StringBuffer();
    for (var i = 0; i < 16; i++) {
      if (i == 4 || i == 6 || i == 8 || i == 10) {
        buffer.write('-');
      }
      buffer.write(bytes[i].toRadixString(16).padLeft(2, '0'));
    }
    return buffer.toString();
  }
}

final _defaultGenerator = UuidV7Generator();

/// Generates a lowercase, time-ordered RFC 9562 version 7 UUID using
/// [Random.secure] and a process-local monotonic counter.
String newId() => _defaultGenerator.next();

/// Returns true if [value] is a lowercase RFC 9562 version 7 UUID string.
bool isValidUuidV7(String value) => _uuidV7Pattern.hasMatch(value);
