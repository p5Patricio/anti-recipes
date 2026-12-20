import { describe, expect, it } from 'vitest';
import {
  ZERO_NUTRIENTS,
  createNutrients,
} from '../../../src/domain/nutrition/nutrients';
import { kcalDeviatesFromMacros } from '../../../src/domain/recipes/energyCheck';
import { recipeNutrition } from '../../../src/domain/recipes/recipeNutrition';

describe('RecipeNutrition', () => {
  const chicken = createNutrients({ kcal: 120, protein: 22.5, fat: 2.6 });
  const rice = createNutrients({ kcal: 365, protein: 7, fat: 1, carbs: 80 });

  it('weights and totals', () => {
    const n = recipeNutrition(
      [
        { per100: chicken, rawGrams: 400 },
        { per100: rice, rawGrams: 100 },
      ],
      0.8,
    );
    expect(n.rawTotalG).toBe(500);
    expect(n.cookedTotalG).toBeCloseTo(400, 9);
    expect(n.total.kcal).toBeCloseTo(480 + 365, 9);
    expect(n.total.carbs).toBeCloseTo(80, 9);
  });

  it('per 100 g cooked divides by cooked weight', () => {
    const n = recipeNutrition([{ per100: chicken, rawGrams: 1000 }], 0.75);
    // 1200 kcal over 750 g cooked.
    expect(n.per100Cooked.kcal).toBeCloseTo(160, 9);
    expect(n.per100Cooked.protein).toBeCloseTo(30, 9);
  });

  it('yield factor 1 keeps raw density', () => {
    const n = recipeNutrition([{ per100: chicken, rawGrams: 250 }], 1);
    expect(n.per100Cooked.kcal).toBeCloseTo(120, 9);
  });

  it('empty recipe is zero without dividing by zero', () => {
    const n = recipeNutrition([], 0.75);
    expect(n.rawTotalG).toBe(0);
    expect(n.total).toEqual(ZERO_NUTRIENTS);
    expect(n.per100Cooked).toEqual(ZERO_NUTRIENTS);
  });
});

describe('kcalDeviatesFromMacros', () => {
  it('consistent values pass', () => {
    expect(
      kcalDeviatesFromMacros({ kcal: 120, protein: 22.5, fat: 2.6, carbs: 0 }),
    ).toBe(false);
  });

  it('more than 15% off is flagged', () => {
    expect(
      kcalDeviatesFromMacros({ kcal: 300, protein: 10, fat: 5, carbs: 20 }),
    ).toBe(true);
  });

  it('exactly at the tolerance edge is accepted', () => {
    // Implied 100 kcal, declared 115.
    expect(
      kcalDeviatesFromMacros({ kcal: 115, protein: 25, fat: 0, carbs: 0 }),
    ).toBe(false);
  });

  it('kcal with no macros is flagged, all zero is not', () => {
    expect(
      kcalDeviatesFromMacros({ kcal: 50, protein: 0, fat: 0, carbs: 0 }),
    ).toBe(true);
    expect(
      kcalDeviatesFromMacros({ kcal: 0, protein: 0, fat: 0, carbs: 0 }),
    ).toBe(false);
  });
});
