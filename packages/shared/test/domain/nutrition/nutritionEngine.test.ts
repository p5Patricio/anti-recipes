import { describe, expect, it } from 'vitest';
import type { DayType } from '../../../src/domain/nutrition/dayType';
import {
  ZERO_NUTRIENTS,
  createNutrients,
  kcalFromMacros,
} from '../../../src/domain/nutrition/nutrients';
import {
  checkMeal,
  progress,
  targetsFor,
  weeklyAverageKcal,
} from '../../../src/domain/nutrition/nutritionEngine';
import {
  createNutritionPlan,
  createWeekSchedule,
  dayTypeFor,
  exampleNutritionPlan,
  exampleWeekSchedule,
  type DayTypeTargets,
} from '../../../src/domain/nutrition/nutritionPlan';
import { createRange } from '../../../src/domain/nutrition/range';

describe('NutritionEngine', () => {
  const plan = exampleNutritionPlan();
  const schedule = exampleWeekSchedule();
  // 2026-10-05 is a Monday (training); 2026-10-07 is a Wednesday (rest).
  const monday = '2026-10-05';
  const wednesday = '2026-10-07';

  describe('schedule', () => {
    it('default weekday mapping', () => {
      const s = exampleWeekSchedule();
      expect(dayTypeFor(s, monday)).toBe('training');
      expect(dayTypeFor(s, '2026-10-08')).toBe('training'); // Thu
      expect(dayTypeFor(s, wednesday)).toBe('rest');
      expect(dayTypeFor(s, '2026-10-11')).toBe('rest'); // Sun
    });
  });

  describe('validation', () => {
    const base = exampleNutritionPlan();
    const build = ({
      protein = 160,
      fat = 70,
      meals = 3,
      types,
    }: {
      protein?: number;
      fat?: number;
      meals?: number;
      types?: Partial<Record<DayType, DayTypeTargets>>;
    } = {}) =>
      createNutritionPlan({
        proteinGPerDay: protein,
        fatGPerDay: fat,
        mealsPerDay: meals,
        proteinPerMeal: createRange(50, 55),
        dayTypes: types ?? base.dayTypes,
      });

    it('plan rejects invalid meals, protein, fat and missing day types', () => {
      expect(() => build({ meals: 0 })).toThrow();
      expect(() => build({ protein: 0 })).toThrow();
      expect(() => build({ fat: -1 })).toThrow();
      expect(() =>
        build({ types: { rest: base.dayTypes.rest } }),
      ).toThrow();
      expect(() => build()).not.toThrow();
    });

    it('schedule requires all weekdays 1..7', () => {
      expect(() =>
        createWeekSchedule({ 1: 'rest', 2: 'rest' }),
      ).toThrow();
      expect(() =>
        createWeekSchedule({
          1: 'rest',
          2: 'rest',
          3: 'rest',
          4: 'rest',
          5: 'rest',
          6: 'rest',
          8: 'rest',
        }),
      ).toThrow();
    });

    it('dayTypeFor uses the local calendar weekday for Date inputs', () => {
      const s = exampleWeekSchedule();
      const utcMonday = new Date(Date.UTC(2026, 9, 5, 12));
      const localDow = utcMonday.getDay();
      const isoWeekday = (localDow === 0 ? 7 : localDow) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
      expect(dayTypeFor(s, utcMonday)).toBe(s[isoWeekday]);
    });
  });

  describe('targetsFor', () => {
    it('training day derives 295 g carbs at 2450 kcal, no warnings', () => {
      const t = targetsFor(plan, schedule, monday);
      expect(t.dayType).toBe('training');
      expect(t.kcal).toBe(2450);
      expect(t.proteinG).toBe(160);
      expect(t.fatG).toBe(70);
      expect(t.carbsG).toBeCloseTo(295, 9);
      expect(t.warnings).toEqual([]);
    });

    it('rest day derives ~251 g carbs, within configured range (no warnings)', () => {
      const t = targetsFor(plan, schedule, wednesday);
      expect(t.dayType).toBe('rest');
      expect(t.kcal).toBe(2275);
      expect(t.carbsG).toBeCloseTo(251.25, 9);
      expect(t.warnings).toEqual([]);
    });

    it('carbs outside configured range generates warning', () => {
      const customPlan = createNutritionPlan({
        proteinGPerDay: 160,
        fatGPerDay: 70,
        mealsPerDay: 3,
        proteinPerMeal: createRange(50, 55),
        dayTypes: {
          training: {
            kcal: createRange(2400, 2500),
            carbs: createRange(270, 305),
            fiber: createRange(30, 35),
            waterMl: createRange(3500, 4250),
            fruitPortions: createRange(1, 3),
            vegPortions: createRange(2, 3),
          },
          rest: {
            kcal: createRange(2230, 2320),
            carbs: createRange(260, 305), // floor above 251.25
            fiber: createRange(30, 35),
            waterMl: createRange(3000, 3500),
            fruitPortions: createRange(1, 3),
            vegPortions: createRange(2, 3),
          },
        },
      });
      const t = targetsFor(customPlan, exampleWeekSchedule(), wednesday);
      expect(t.warnings).toContain('carbsOutsideConfiguredRange');
    });

    it('protein per meal target is protein / meals', () => {
      expect(targetsFor(plan, schedule, monday).proteinPerMealG).toBeCloseTo(
        53.33,
        2,
      );
    });

    it('derived carbs reconcile with kcal', () => {
      const t = targetsFor(plan, schedule, wednesday);
      expect(kcalFromMacros(t.proteinG, t.fatG, t.carbsG)).toBeCloseTo(
        t.kcal,
        9,
      );
    });
  });

  it('weeklyAverageKcal follows the schedule', () => {
    expect(weeklyAverageKcal(plan, schedule)).toBeCloseTo(
      (4 * 2450 + 3 * 2275) / 7,
      9,
    );
  });

  describe('checkMeal', () => {
    it('below / within / above', () => {
      const meal = (p: number) => createNutrients({ protein: p });
      expect(checkMeal(plan, meal(45)).protein).toBe('below');
      expect(checkMeal(plan, meal(53)).protein).toBe('within');
      expect(checkMeal(plan, meal(60)).protein).toBe('above');
    });
  });

  describe('progress', () => {
    it('training day remaining values and statuses', () => {
      const p = progress(plan, schedule, monday, {
        consumed: createNutrients({
          kcal: 1500,
          protein: 100,
          fat: 40,
          carbs: 200,
          fiber: 20,
        }),
        waterMl: 3600,
        fruitPortions: 0,
        vegPortions: 2,
      });
      expect(p.remainingKcal).toBe(950);
      expect(p.remainingProteinG).toBe(60);
      expect(p.remainingFatG).toBe(30);
      expect(p.remainingCarbsG).toBeCloseTo(95, 9);
      expect(p.kcal).toBe('below');
      expect(p.fiber).toBe('below');
      expect(p.water).toBe('within'); // 3600 within 3500-4250
      expect(p.fruit).toBe('below');
      expect(p.veg).toBe('within');
    });

    it('water 3400 ml is below on training day but within on rest day', () => {
      const train = progress(plan, schedule, monday, {
        consumed: ZERO_NUTRIENTS,
        waterMl: 3400,
        fruitPortions: 1,
        vegPortions: 2,
      });
      const rest = progress(plan, schedule, wednesday, {
        consumed: ZERO_NUTRIENTS,
        waterMl: 3400,
        fruitPortions: 1,
        vegPortions: 2,
      });
      expect(train.water).toBe('below');
      expect(rest.water).toBe('within');
    });

    it('exceeding targets gives negative remaining and above status', () => {
      const p = progress(plan, schedule, monday, {
        consumed: createNutrients({ kcal: 2600, protein: 170, fiber: 40 }),
        waterMl: 5000,
        fruitPortions: 4,
        vegPortions: 4,
      });
      expect(p.remainingKcal).toBe(-150);
      expect(p.remainingProteinG).toBe(-10);
      expect(p.kcal).toBe('above');
      expect(p.fiber).toBe('above');
      expect(p.water).toBe('above');
      expect(p.fruit).toBe('above');
      expect(p.veg).toBe('above');
    });
  });
});
