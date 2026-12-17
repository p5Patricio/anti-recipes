import { describe, expect, it } from 'vitest';
import {
  measuredYieldFactor,
  yieldDeviates,
  yieldDeviation,
} from '../../../src/domain/inventory/yieldDeviation';

describe('yieldDeviation', () => {
  describe('measuredYieldFactor', () => {
    it('is cooked over raw', () => {
      expect(measuredYieldFactor(400, 300)).toBe(0.75);
    });

    it('is null while a weight is missing or not positive', () => {
      expect(measuredYieldFactor(0, 300)).toBeNull();
      expect(measuredYieldFactor(400, 0)).toBeNull();
      expect(measuredYieldFactor(400, -5)).toBeNull();
    });
  });

  describe('yieldDeviates', () => {
    it('is false at exactly the 10% threshold', () => {
      expect(yieldDeviates(1.1, 1.0)).toBe(false);
    });

    it('is true beyond 10% in either direction', () => {
      expect(yieldDeviates(0.9, 1.0)).toBe(false);
      expect(yieldDeviates(1.2, 1.0)).toBe(true);
      expect(yieldDeviates(0.6, 0.75)).toBe(true);
    });

    it('is false for a measured value close to the expected one', () => {
      expect(yieldDeviates(0.775, 0.75)).toBe(false);
    });

    it('ignores an invalid expected yield', () => {
      expect(yieldDeviates(0.5, 0)).toBe(false);
    });
  });

  it('yieldDeviation is relative to the expected yield', () => {
    expect(yieldDeviation(0.9, 0.75)).toBeCloseTo(0.2, 12);
  });
});
