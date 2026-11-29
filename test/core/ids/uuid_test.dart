import 'dart:math';

import 'package:anti_recipes/core/ids/uuid.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('newUuid', () {
    test('produces lowercase RFC 4122 v4 format', () {
      for (var i = 0; i < 200; i++) {
        final id = newUuid();
        expect(id.length, 36);
        expect(id, equals(id.toLowerCase()));
        expect(isValidUuidV4(id), isTrue, reason: 'Invalid UUID v4: $id');

        // Hyphen positions: 8-4-4-4-12
        expect(id[8], '-');
        expect(id[13], '-');
        expect(id[18], '-');
        expect(id[23], '-');

        // Version nibble (position 14) must be '4'
        expect(id[14], '4');

        // Variant nibble (position 19) must be 8, 9, a, or b (10xx binary)
        expect(const {'8', '9', 'a', 'b'}, contains(id[19]));
      }
    });

    test('sets version and variant bits regardless of raw random bytes', () {
      // All-zero random bytes -> version nibble 4, variant nibble 8.
      final zeroId = newUuid(_ConstantRandom(0x00));
      expect(zeroId, '00000000-0000-4000-8000-000000000000');
      expect(isValidUuidV4(zeroId), isTrue);

      // All-0xff random bytes -> version nibble 4, variant nibble b.
      final onesId = newUuid(_ConstantRandom(0xff));
      expect(onesId, 'ffffffff-ffff-4fff-bfff-ffffffffffff');
      expect(isValidUuidV4(onesId), isTrue);
    });

    test('produces unique values over 10,000 calls', () {
      const count = 10000;
      final generated = <String>{for (var i = 0; i < count; i++) newUuid()};
      expect(generated, hasLength(count));
    });
  });

  group('isValidUuidV4', () {
    test('rejects invalid formats, uppercase, and wrong version/variant', () {
      expect(isValidUuidV4(''), isFalse);
      expect(isValidUuidV4('not-a-uuid'), isFalse);
      // Uppercase
      expect(isValidUuidV4('550E8400-E29B-41D4-A716-446655440000'), isFalse);
      // Wrong version (v1 instead of v4)
      expect(isValidUuidV4('550e8400-e29b-11d4-a716-446655440000'), isFalse);
      // Wrong variant ('c' instead of 8/9/a/b)
      expect(isValidUuidV4('550e8400-e29b-41d4-c716-446655440000'), isFalse);
      // Valid v4
      expect(isValidUuidV4('550e8400-e29b-41d4-a716-446655440000'), isTrue);
    });
  });
}

class _ConstantRandom implements Random {
  _ConstantRandom(this._value);
  final int _value;

  @override
  int nextInt(int max) => _value % max;

  @override
  bool nextBool() => _value != 0;

  @override
  double nextDouble() => 0;
}
