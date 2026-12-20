import { describe, expect, it } from 'vitest';
import {
  MEAL_SLOTS,
  summarizeDay,
  type DaySummary,
  type LoggedMealInput,
} from '../../../src/domain/mealLog/daySummary';
import {
  ZERO_NUTRIENTS,
  createNutrients,
} from '../../../src/domain/nutrition/nutrients';
import {
  exampleNutritionPlan,
  exampleWeekSchedule,
} from '../../../src/domain/nutrition/nutritionPlan';
import {
  createRange,
  singleTargetStatus,
} from '../../../src/domain/nutrition/range';

describe('daySummary', () => {
  const plan = exampleNutritionPlan();
  const schedule = exampleWeekSchedule();
  const monday = '2026-10-05';
  const wednesday = '2026-10-07';

  function summarize(
    date: string,
    {
      meals = [],
      waterMl = 0,
      fruit = 0,
      veg = 0,
    }: {
      meals?: readonly LoggedMealInput[];
      waterMl?: number;
      fruit?: number;
      veg?: number;
    } = {},
  ): DaySummary {
    return summarizeDay(plan, schedule, date, {
      meals,
      waterMl,
      fruitPortions: fruit,
      vegPortions: veg,
    });
  }

  it('an empty training day is below every target', () => {
    const s = summarize(monday);

    expect(s.dayType).toBe('training');
    expect(s.consumed).toEqual(ZERO_NUTRIENTS);
    expect(s.kcal.target).toBe(2450);
    expect(s.kcal.range).toEqual(createRange(2400, 2500));
    expect(s.kcal.status).toBe('below');
    expect(s.kcal.remaining).toBe(2450);
    expect(s.kcal.fraction).toBe(0);
    expect(s.protein.remaining).toBe(160);
    expect(s.carbs.target).toBeCloseTo(295, 9);
    expect(s.carbs.remaining).toBeCloseTo(295, 9);
    expect(s.fiber.status).toBe('below');
    expect(s.water.range).toEqual(createRange(3500, 4250));
    expect(s.water.status).toBe('below');
    expect(s.fruit.status).toBe('below');
    expect(s.veg.status).toBe('below');
    expect(s.carbsOutsideConfiguredRange).toBe(false);
    expect(s.slots.map((m) => m.slot)).toEqual([...MEAL_SLOTS]);
    expect(s.slots.every((m) => m.isEmpty)).toBe(true);
    expect(s.slots.every((m) => m.proteinStatus === null)).toBe(true);
    expect(s.proteinPerMeal).toEqual(createRange(50, 55));
  });

  it('a rest day uses the smaller water range and derived carbs fall within range', () => {
    const s = summarize(wednesday);

    expect(s.dayType).toBe('rest');
    expect(s.water.range).toEqual(createRange(3000, 3500));
    expect(s.water.target).toBe(3250);
    expect(s.kcal.target).toBe(2275);
    expect(s.carbsOutsideConfiguredRange).toBe(false);
  });

  it('sums meals, derives remaining amounts and per-slot protein status', () => {
    const s = summarize(monday, {
      meals: [
        {
          slot: 1,
          nutrients: createNutrients({
            kcal: 800,
            protein: 52,
            fat: 20,
            carbs: 90,
            fiber: 8,
          }),
        },
        {
          slot: 3,
          nutrients: createNutrients({
            kcal: 700,
            protein: 40,
            fat: 25,
            carbs: 80,
            fiber: 7,
          }),
        },
      ],
    });

    expect(s.consumed.kcal).toBe(1500);
    expect(s.kcal.remaining).toBe(950);
    expect(s.kcal.fraction).toBeCloseTo(1500 / 2450, 9);
    expect(s.protein.consumed).toBe(92);
    expect(s.protein.remaining).toBe(68);
    expect(s.fat.remaining).toBe(25);
    expect(s.carbs.remaining).toBeCloseTo(295 - 170, 9);
    expect(s.fiber.consumed).toBe(15);
    expect(s.slots[0].proteinStatus).toBe('within');
    expect(s.slots[1].isEmpty).toBe(true);
    expect(s.slots[2].proteinStatus).toBe('below');
    expect(s.slots[2].proteinG).toBe(40);
  });

  it('going over the calories reports above and a negative remainder', () => {
    const s = summarize(monday, {
      meals: [{ slot: 1, nutrients: createNutrients({ kcal: 2600 }) }],
    });

    expect(s.kcal.status).toBe('above');
    expect(s.kcal.remaining).toBe(-150);
    expect(s.kcal.fraction).toBe(1);
  });

  it('single-value targets allow a 5% band', () => {
    expect(singleTargetStatus(153, 160)).toBe('within');
    expect(singleTargetStatus(167, 160)).toBe('within');
    expect(singleTargetStatus(150, 160)).toBe('below');
    expect(singleTargetStatus(170, 160)).toBe('above');
  });

  it('hydration and servings are judged against the day-type ranges', () => {
    const s = summarize(monday, { waterMl: 3600, fruit: 4, veg: 2 });

    expect(s.water.status).toBe('within');
    expect(s.fruit.status).toBe('above');
    expect(s.veg.status).toBe('within');
    expect(s.veg.range).toEqual(createRange(2, 3));
  });
});
