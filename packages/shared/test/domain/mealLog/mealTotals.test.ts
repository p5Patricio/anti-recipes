import { describe, expect, it } from 'vitest';
import {
  ZERO_NUTRIENTS,
  createNutrients,
} from '../../../src/domain/nutrition/nutrients';
import { createRange } from '../../../src/domain/nutrition/range';
import {
  dayTotalsExcludingSlot,
  mealTotals,
  proteinOutsideRangeG,
} from '../../../src/domain/mealLog/mealTotals';

describe('mealTotals', () => {
  const chicken = createNutrients({ kcal: 120, protein: 22.5, fat: 2.6 });
  const rice = createNutrients({
    kcal: 365,
    protein: 7.1,
    carbs: 80,
    fiber: 1.3,
  });

  it('sums the nutrients of every line by grams', () => {
    const total = mealTotals([
      { per100g: chicken, grams: 200 },
      { per100g: rice, grams: 50 },
    ]);
    expect(total.kcal).toBeCloseTo(240 + 182.5, 9);
    expect(total.protein).toBeCloseTo(45 + 3.55, 9);
    expect(total.carbs).toBeCloseTo(40, 9);
    expect(total.fiber).toBeCloseTo(0.65, 9);
  });

  it('an empty meal is zero', () => {
    expect(mealTotals([])).toEqual(ZERO_NUTRIENTS);
  });

  it('a zero-gram line contributes nothing', () => {
    expect(mealTotals([{ per100g: chicken, grams: 0 }])).toEqual(
      ZERO_NUTRIENTS,
    );
  });
});

describe('dayTotalsExcludingSlot', () => {
  const lunch = createNutrients({ kcal: 700, protein: 50 });
  const dinner = createNutrients({ kcal: 600, protein: 40 });

  it('skips the slot being replaced', () => {
    const total = dayTotalsExcludingSlot(
      [
        { slot: 1, nutrients: lunch },
        { slot: 2, nutrients: dinner },
      ],
      1,
    );
    expect(total).toEqual(dinner);
  });

  it('keeps every meal when the slot is empty', () => {
    const total = dayTotalsExcludingSlot(
      [
        { slot: 1, nutrients: lunch },
        { slot: 2, nutrients: dinner },
      ],
      3,
    );
    expect(total.kcal).toBe(1300);
  });
});

describe('proteinOutsideRangeG', () => {
  const range = createRange(50, 55);

  it('is negative below the minimum', () => {
    expect(proteinOutsideRangeG(range, 42)).toBe(-8);
  });

  it('is positive above the maximum', () => {
    expect(proteinOutsideRangeG(range, 61)).toBe(6);
  });

  it('is zero within the range, bounds included', () => {
    expect(proteinOutsideRangeG(range, 50)).toBe(0);
    expect(proteinOutsideRangeG(range, 52.5)).toBe(0);
    expect(proteinOutsideRangeG(range, 55)).toBe(0);
  });
});
