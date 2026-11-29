import 'dart:math';

import 'package:anti_recipes/core/ids/uuid.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('newId / UuidV7Generator', () {
    test(
      'produces lowercase RFC 9562 v7 format with version and variant bits',
      () {
        for (var i = 0; i < 200; i++) {
          final id = newId();
          expect(id.length, 36);
          expect(id, equals(id.toLowerCase()));
          expect(isValidUuidV7(id), isTrue, reason: 'Invalid UUID v7: $id');

          // Hyphen positions: 8-4-4-4-12
          expect(id[8], '-');
          expect(id[13], '-');
          expect(id[18], '-');
          expect(id[23], '-');

          // Version nibble (position 14) must be '7'
          expect(id[14], '7');

          // Variant nibble (position 19) must be 8, 9, a, or b (10xx binary)
          expect(const {'8', '9', 'a', 'b'}, contains(id[19]));
        }
      },
    );

    test('encodes 48-bit timestamp, version 7, and variant 10 bits regardless of random bytes', () {
      // RFC 9562 Appendix A.6 timestamp: 0x017f22e279b0 (1645557742000 ms).
      const sampleTs = 0x017f22e279b0;

      final zeroGen = UuidV7Generator(
        random: _ConstantRandom(0x00),
        nowMs: () => sampleTs,
      );
      final zeroId = zeroGen.next();
      expect(zeroId, '017f22e2-79b0-7000-8000-000000000000');
      expect(isValidUuidV7(zeroId), isTrue);

      final onesGen = UuidV7Generator(
        random: _ConstantRandom(0xff),
        nowMs: () => sampleTs,
      );
      final onesId = onesGen.next();
      expect(onesId, '017f22e2-79b0-7fff-bfff-ffffffffffff');
      expect(isValidUuidV7(onesId), isTrue);
    });

    test('carries rand_a overflow into the 48-bit timestamp', () {
      const ts = 1000; // 0x0000000003e8
      final gen = UuidV7Generator(
        random: _ConstantRandom(0xff),
        nowMs: () => ts,
      );

      final first = gen.next();
      final second = gen.next();
      final third = gen.next();

      expect(first, '00000000-03e8-7fff-bfff-ffffffffffff');
      expect(second, '00000000-03e9-7000-bfff-ffffffffffff');
      expect(third, '00000000-03e9-7001-bfff-ffffffffffff');
      expect(first.compareTo(second), lessThan(0));
      expect(second.compareTo(third), lessThan(0));
    });

    test('is strictly lexically monotonic and unique over 10,000 calls in a tight loop', () {
      const count = 10000;
      final ids = <String>[for (var i = 0; i < count; i++) newId()];

      expect(ids.toSet(), hasLength(count));
      for (var i = 0; i < ids.length; i++) {
        expect(isValidUuidV7(ids[i]), isTrue, reason: 'Invalid at $i');
        if (i > 0) {
          expect(
            ids[i].compareTo(ids[i - 1]),
            greaterThan(0),
            reason: 'Not strictly increasing at $i: ${ids[i - 1]} -> ${ids[i]}',
          );
        }
      }
    });

    test('is strictly monotonic and unique with a frozen clock across multiple rand_a overflows', () {
      const count = 10000;
      final gen = UuidV7Generator(nowMs: () => 1700000000000);
      final ids = <String>[for (var i = 0; i < count; i++) gen.next()];

      expect(ids.toSet(), hasLength(count));
      for (var i = 1; i < ids.length; i++) {
        expect(isValidUuidV7(ids[i]), isTrue);
        expect(
          ids[i].compareTo(ids[i - 1]),
          greaterThan(0),
          reason: 'Frozen clock broke monotonicity at $i',
        );
      }
    });

    test('stays strictly monotonic when the clock goes backwards', () {
      final times = [2000, 1999, 1500, 1000, 2000, 1998, 2001, 2000, 2005];
      var idx = 0;
      final gen = UuidV7Generator(
        random: _ConstantRandom(0x42),
        nowMs: () => times[idx++],
      );

      final ids = <String>[for (var i = 0; i < times.length; i++) gen.next()];

      expect(ids.toSet(), hasLength(times.length));
      for (var i = 0; i < ids.length; i++) {
        expect(isValidUuidV7(ids[i]), isTrue);
        if (i > 0) {
          expect(
            ids[i].compareTo(ids[i - 1]),
            greaterThan(0),
            reason:
                'Backward clock broke monotonicity at $i: ${ids[i - 1]} -> ${ids[i]}',
          );
        }
      }
      // Once the clock advances to 2005 (0x7d5), the timestamp prefix reflects it.
      expect(ids.last.startsWith('00000000-07d5-7'), isTrue);
    });
  });

  group('isValidUuidV7', () {
    test(
      'rejects invalid formats, uppercase, wrong version, and wrong variant',
      () {
        expect(isValidUuidV7(''), isFalse);
        expect(isValidUuidV7('not-a-uuid'), isFalse);
        // Uppercase
        expect(isValidUuidV7('017F22E2-79B0-7CC3-98C4-DC0C0C07398F'), isFalse);
        // Wrong version (v4 instead of v7)
        expect(isValidUuidV7('550e8400-e29b-41d4-a716-446655440000'), isFalse);
        // Wrong version (v1 instead of v7)
        expect(isValidUuidV7('550e8400-e29b-11d4-a716-446655440000'), isFalse);
        // Wrong variant ('c' instead of 8/9/a/b)
        expect(isValidUuidV7('017f22e2-79b0-7cc3-c8c4-dc0c0c07398f'), isFalse);
        // Valid v7
        expect(isValidUuidV7('017f22e2-79b0-7cc3-98c4-dc0c0c07398f'), isTrue);
      },
    );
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
