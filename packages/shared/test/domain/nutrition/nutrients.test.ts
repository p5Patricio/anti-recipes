import { describe, expect, it } from 'vitest';
import {
  ZERO_NUTRIENTS,
  addNutrients,
  createNutrients,
  deriveCarbs,
  kcalFromMacros,
  nutrientsFromPer100g,
  scaleNutrients,
  sumNutrients,
} from '../../../src/domain/nutrition/nutrients';
import {
  createRange,
  rangeClamp,
  rangeContains,
  rangeMidpoint,
  rangeStatus,
  singleTargetStatus,
} from '../../../src/domain/nutrition/range';

describe('Nutrients', () => {
  const a = createNutrients({
    kcal: 100,
    protein: 10,
    fat: 5,
    carbs: 20,
    fiber: 2,
  });
  const b = createNutrients({
    kcal: 50,
    protein: 5,
    fat: 1,
    carbs: 4,
    fiber: 1,
  });

  it('addition and scale', () => {
    expect(addNutrients(a, b)).toEqual({
      kcal: 150,
      protein: 15,
      fat: 6,
      carbs: 24,
      fiber: 3,
    });
    expect(scaleNutrients(a, 2).kcal).toBe(200);
    expect(addNutrients(a, ZERO_NUTRIENTS)).toEqual(a);
  });

  it('fromPer100g scales by grams / 100', () => {
    const n = nutrientsFromPer100g(a, 250);
    expect(n.kcal).toBe(250);
    expect(n.protein).toBe(25);
    expect(n.fiber).toBe(5);
  });

  it('sum of empty is zero, of many adds up', () => {
    expect(sumNutrients([])).toEqual(ZERO_NUTRIENTS);
    expect(sumNutrients([a, b, b]).protein).toBe(20);
  });

  it('structural equality', () => {
    expect(a).toEqual(
      createNutrients({
        kcal: 100,
        protein: 10,
        fat: 5,
        carbs: 20,
        fiber: 2,
      }),
    );
    expect(scaleNutrients(a, 1)).toEqual(a);
    expect(a).not.toEqual(b);
  });

  it('kcalFromMacros uses 4/9/4', () => {
    expect(kcalFromMacros(160, 70, 295)).toBe(2450);
  });

  it('deriveCarbs on rest-day defaults equals 251.25', () => {
    expect(deriveCarbs(2275, 160, 70)).toBe(251.25);
    expect(deriveCarbs(2450, 160, 70)).toBe(295);
  });
});

describe('Range', () => {
  const r = createRange(50, 55);

  it('rejects min > max and NaN at runtime', () => {
    expect(() => createRange(2, 1)).toThrow();
    expect(() => createRange(Number.NaN, 1)).toThrow();
    expect(() => createRange(1, Number.NaN)).toThrow();
    expect(rangeMidpoint(createRange(1, 1))).toBe(1);
  });

  it('contains, midpoint, clamp', () => {
    expect(rangeContains(r, 50)).toBe(true);
    expect(rangeContains(r, 55)).toBe(true);
    expect(rangeContains(r, 55.1)).toBe(false);
    expect(rangeMidpoint(r)).toBe(52.5);
    expect(rangeClamp(r, 40)).toBe(50);
    expect(rangeClamp(r, 60)).toBe(55);
    expect(rangeClamp(r, 52)).toBe(52);
  });

  it('status', () => {
    expect(rangeStatus(r, 49.9)).toBe('below');
    expect(rangeStatus(r, 50)).toBe('within');
    expect(rangeStatus(r, 55)).toBe('within');
    expect(rangeStatus(r, 55.1)).toBe('above');
  });

  it('rest-day carb range {min: 245, max: 305} considers 251.25 within', () => {
    const restCarbs = createRange(245, 305);
    expect(rangeStatus(restCarbs, 251.25)).toBe('within');
  });

  it('single-value target uses +/-5% tolerance', () => {
    expect(singleTargetStatus(94.9, 100)).toBe('below');
    expect(singleTargetStatus(95, 100)).toBe('within');
    expect(singleTargetStatus(105, 100)).toBe('within');
    expect(singleTargetStatus(105.1, 100)).toBe('above');
  });
});
