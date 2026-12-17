import { describe, expect, it } from 'vitest';
import { createNutrients } from '../../../src/domain/nutrition/nutrients';
import {
  calculateYield,
  nutrientsForCookedPortion,
} from '../../../src/domain/recipes/yieldCalculator';

describe('YieldCalculator', () => {
  const chicken = createNutrients({
    kcal: 120,
    protein: 23,
    fat: 2,
    carbs: 0,
  });

  const build = ({ rawG = 1000, cookedG = 750 } = {}) =>
    calculateYield([{ per100: chicken, rawGrams: rawG }], cookedG);

  it('totals and yield factor', () => {
    const y = build();
    expect(y.totalNutrients.kcal).toBeCloseTo(1200, 9);
    expect(y.totalNutrients.protein).toBeCloseTo(230, 9);
    expect(y.yieldFactor).toBe(0.75);
  });

  it('nutrients per cooked gram and portion', () => {
    const y = build();
    expect(y.nutrientsPerCookedGram.protein).toBeCloseTo(0.3067, 4);
    expect(nutrientsForCookedPortion(y, 150).protein).toBeCloseTo(46, 9);
    expect(nutrientsForCookedPortion(y, 150).kcal).toBeCloseTo(240, 9);
  });

  it('multiple ingredients are summed', () => {
    const rice = createNutrients({ kcal: 360, protein: 7, carbs: 78 });
    const y = calculateYield(
      [
        { per100: chicken, rawGrams: 500 },
        { per100: rice, rawGrams: 200 },
      ],
      1100,
    );
    expect(y.rawTotalG).toBe(700);
    expect(y.totalNutrients.kcal).toBeCloseTo(600 + 720, 9);
    expect(y.yieldFactor).toBeCloseTo(1100 / 700, 9);
  });

  describe('argument errors', () => {
    it('empty ingredients', () => {
      expect(() => calculateYield([], 100)).toThrow();
    });

    it('zero or negative raw weight', () => {
      expect(() => build({ rawG: 0 })).toThrow();
      expect(() => build({ rawG: -5 })).toThrow();
    });

    it('zero or negative cooked weight', () => {
      expect(() => build({ cookedG: 0 })).toThrow();
      expect(() => build({ cookedG: -1 })).toThrow();
    });

    it('zero or negative portion', () => {
      expect(() => nutrientsForCookedPortion(build(), 0)).toThrow();
      expect(() => nutrientsForCookedPortion(build(), -10)).toThrow();
    });
  });
});
