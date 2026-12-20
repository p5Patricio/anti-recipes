import { describe, expect, it } from 'vitest';
import { kcalFromMacros } from '../../../src/domain/nutrition/nutrients';
import { targetsFor } from '../../../src/domain/nutrition/nutritionEngine';
import {
  createNutritionPlan,
  exampleNutritionPlan,
  exampleWeekSchedule,
} from '../../../src/domain/nutrition/nutritionPlan';
import { createRange, type Range } from '../../../src/domain/nutrition/range';

describe('Nutrition boundary stress tests', () => {
  const schedule = exampleWeekSchedule();
  const wednesday = '2026-10-07'; // Wednesday is rest
  const monday = '2026-10-05'; // Monday is training

  function createPlan({
    protein = 160,
    fat = 70,
    restKcal,
    restCarbs,
    trainingKcal,
    trainingCarbs,
  }: {
    protein?: number;
    fat?: number;
    restKcal?: Range;
    restCarbs?: Range;
    trainingKcal?: Range;
    trainingCarbs?: Range;
  } = {}) {
    return createNutritionPlan({
      proteinGPerDay: protein,
      fatGPerDay: fat,
      mealsPerDay: 3,
      proteinPerMeal: createRange(50, 55),
      dayTypes: {
        training: {
          kcal: trainingKcal ?? createRange(2400, 2500),
          carbs: trainingCarbs ?? createRange(270, 305),
          fiber: createRange(30, 35),
          waterMl: createRange(3500, 4250),
          fruitPortions: createRange(1, 3),
          vegPortions: createRange(2, 3),
        },
        rest: {
          kcal: restKcal ?? createRange(2230, 2320),
          carbs: restCarbs ?? createRange(245, 305),
          fiber: createRange(30, 35),
          waterMl: createRange(3000, 3500),
          fruitPortions: createRange(1, 3),
          vegPortions: createRange(2, 3),
        },
      },
    });
  }

  describe('Stress Test 1: Rest-day Midpoint (Default Targets)', () => {
    it('Default rest-day targets derive 251.25g carbs and yield 0 warnings', () => {
      const plan = exampleNutritionPlan();
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.dayType).toBe('rest');
      expect(targets.kcal).toBe(2275.0);
      expect(targets.proteinG).toBe(160.0);
      expect(targets.fatG).toBe(70.0);
      expect(targets.carbsG).toBe(251.25);
      expect(targets.ranges.carbs.min).toBe(245.0);
      expect(targets.ranges.carbs.max).toBe(305.0);
      expect(targets.warnings).toEqual([]);

      const totalKcal = kcalFromMacros(
        targets.proteinG,
        targets.fatG,
        targets.carbsG,
      );
      expect(totalKcal).toBe(2275.0);
    });
  });

  describe('Stress Test 2: Boundary Kcal Midpoints for Rest Days', () => {
    it('Lower bound kcal (2230): derived carbs = 240.0g triggers carbsOutsideConfiguredRange', () => {
      const plan = createPlan({ restKcal: createRange(2230, 2230) });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.kcal).toBe(2230.0);
      expect(targets.carbsG).toBe(240.0);
      expect(targets.warnings).toContain('carbsOutsideConfiguredRange');
    });

    it('Upper bound kcal (2320): derived carbs = 262.5g stays within [245, 305] (0 warnings)', () => {
      const plan = createPlan({ restKcal: createRange(2320, 2320) });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.kcal).toBe(2320.0);
      expect(targets.carbsG).toBe(262.5);
      expect(targets.warnings).toEqual([]);
    });

    it('Exact lower threshold kcal (2250.0): derived carbs = 245.0g is exactly at floor (0 warnings)', () => {
      const plan = createPlan({ restKcal: createRange(2250, 2250) });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.kcal).toBe(2250.0);
      expect(targets.carbsG).toBe(245.0);
      expect(targets.warnings).toEqual([]);
    });

    it('Slightly below lower threshold (2249.96 kcal): derived carbs = 244.99g triggers warning', () => {
      const plan = createPlan({ restKcal: createRange(2249.96, 2249.96) });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.carbsG).toBeCloseTo(244.99, 4);
      expect(targets.warnings).toContain('carbsOutsideConfiguredRange');
    });

    it('Exact upper threshold kcal (2490.0): derived carbs = 305.0g is exactly at ceiling (0 warnings)', () => {
      const plan = createPlan({ restKcal: createRange(2490, 2490) });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.kcal).toBe(2490.0);
      expect(targets.carbsG).toBe(305.0);
      expect(targets.warnings).toEqual([]);
    });

    it('Slightly above upper threshold (2490.04 kcal): derived carbs = 305.01g triggers warning', () => {
      const plan = createPlan({ restKcal: createRange(2490.04, 2490.04) });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.carbsG).toBeCloseTo(305.01, 4);
      expect(targets.warnings).toContain('carbsOutsideConfiguredRange');
    });
  });

  describe('Stress Test 3: User Target Mutations', () => {
    it('Higher protein (180g) lowers derived carbs to 231.25g -> triggers warning', () => {
      const plan = createPlan({ protein: 180 });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.carbsG).toBe(231.25);
      expect(targets.warnings).toContain('carbsOutsideConfiguredRange');
    });

    it('Lower protein (140g) raises derived carbs to 271.25g -> within [245, 305], 0 warnings', () => {
      const plan = createPlan({ protein: 140 });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.carbsG).toBe(271.25);
      expect(targets.warnings).toEqual([]);
    });

    it('Higher fat (85g) lowers derived carbs to 217.5g -> triggers warning', () => {
      const plan = createPlan({ fat: 85 });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.carbsG).toBe(217.5);
      expect(targets.warnings).toContain('carbsOutsideConfiguredRange');
    });

    it('Lower fat (50g) raises derived carbs to 296.25g -> within [245, 305], 0 warnings', () => {
      const plan = createPlan({ fat: 50 });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.carbsG).toBe(296.25);
      expect(targets.warnings).toEqual([]);
    });

    it('Extremely high fat (180g) leaves 3.75g carbs -> triggers warning', () => {
      const plan = createPlan({ fat: 180 });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.carbsG).toBe(3.75);
      expect(targets.warnings).toContain('carbsOutsideConfiguredRange');
    });

    it('Impossible macros exceeding kcal (protein 200g, fat 170g) yields negative carbs -> triggers warning', () => {
      const plan = createPlan({ protein: 200, fat: 170 });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.carbsG).toBe(-13.75);
      expect(targets.warnings).toContain('carbsOutsideConfiguredRange');
    });

    it('Custom carb range: floor raised to 260g -> derived 251.25g triggers warning', () => {
      const plan = createPlan({ restCarbs: createRange(260, 305) });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.carbsG).toBe(251.25);
      expect(targets.warnings).toContain('carbsOutsideConfiguredRange');
    });

    it('Custom carb range: ceiling lowered to 250g -> derived 251.25g triggers warning', () => {
      const plan = createPlan({ restCarbs: createRange(240, 250) });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.carbsG).toBe(251.25);
      expect(targets.warnings).toContain('carbsOutsideConfiguredRange');
    });

    it('Custom carb range: widened to [200, 320] -> derived 251.25g yields 0 warnings', () => {
      const plan = createPlan({ restCarbs: createRange(200, 320) });
      const targets = targetsFor(plan, schedule, wednesday);

      expect(targets.carbsG).toBe(251.25);
      expect(targets.warnings).toEqual([]);
    });
  });

  describe('Stress Test 4: Training Day Boundaries', () => {
    it('Default training day (midpoint 2450 kcal) derives 295.0g carbs within [270, 305]', () => {
      const plan = exampleNutritionPlan();
      const targets = targetsFor(plan, schedule, monday);

      expect(targets.dayType).toBe('training');
      expect(targets.kcal).toBe(2450.0);
      expect(targets.carbsG).toBe(295.0);
      expect(targets.warnings).toEqual([]);
    });

    it('Training lower bound kcal (2400): derived carbs = 282.5g stays within [270, 305] (0 warnings)', () => {
      const plan = createPlan({ trainingKcal: createRange(2400, 2400) });
      const targets = targetsFor(plan, schedule, monday);

      expect(targets.carbsG).toBe(282.5);
      expect(targets.warnings).toEqual([]);
    });

    it('Training upper bound kcal (2500): derived carbs = 307.5g exceeds 305g -> triggers warning', () => {
      const plan = createPlan({ trainingKcal: createRange(2500, 2500) });
      const targets = targetsFor(plan, schedule, monday);

      expect(targets.carbsG).toBe(307.5);
      expect(targets.warnings).toContain('carbsOutsideConfiguredRange');
    });
  });
});
