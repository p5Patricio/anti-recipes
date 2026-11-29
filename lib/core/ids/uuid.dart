import 'dart:math';

final _secureRandom = Random.secure();

final _uuidV4Pattern = RegExp(
  r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
);

/// Generates a lowercase RFC 4122 version 4 UUID using [Random.secure].
///
/// An optional [random] source can be supplied for deterministic tests.
String newUuid([Random? random]) {
  final rng = random ?? _secureRandom;
  final bytes = List<int>.generate(16, (_) => rng.nextInt(256));

  // RFC 4122 section 4.4: set version (4) and variant (10xx).
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  final buffer = StringBuffer();
  for (var i = 0; i < 16; i++) {
    if (i == 4 || i == 6 || i == 8 || i == 10) {
      buffer.write('-');
    }
    buffer.write(bytes[i].toRadixString(16).padLeft(2, '0'));
  }
  return buffer.toString();
}

/// Returns true if [value] is a lowercase RFC 4122 version 4 UUID string.
bool isValidUuidV4(String value) => _uuidV4Pattern.hasMatch(value);
