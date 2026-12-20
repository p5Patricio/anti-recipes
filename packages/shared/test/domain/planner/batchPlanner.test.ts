import { describe, expect, it } from 'vitest';
import {
  ZERO_NUTRIENTS,
  createNutrients,
} from '../../../src/domain/nutrition/nutrients';
import { recipeForRole } from '../../../src/domain/planner/batchPlan';
import {
  planBatch,
  roundUpToStep,
} from '../../../src/domain/planner/batchPlanner';
import {
  batchPlanInputFromDay,
  createFreshAddition,
  createPlanComponent,
  createPlanRecipe,
  type FreshAddition,
  type PantryLeftover,
  type PlanComponent,
} from '../../../src/domain/planner/planInputs';
import {
  bananaPer100,
  broccoliPer100,
  carb,
  chickenLine,
  chickenPer100,
  chickenRecipe,
  examplePlan,
  exampleSchedule,
  line,
  mon,
  oilLine,
  potatoPer100,
  protein,
  ricePer100,
  riceRecipe,
} from './planFixtures';

describe('BatchPlanner', () => {
  const plan = (input: ReturnType<typeof batchPlanInputFromDay>) =>
    planBatch(examplePlan, exampleSchedule, input);

  const block = ({
    days = 3,
    from = mon,
    components = [] as PlanComponent[],
    fresh = [] as FreshAddition[],
    leftovers = [] as PantryLeftover[],
  } = {}) =>
    batchPlanInputFromDay(from, days, {
      mealsPerDay: 3,
      components,
      fresh,
      leftovers,
    });

  describe('rounding', () => {
    it('rounds up to the next step and ignores float noise', () => {
      expect(roundUpToStep(0)).toBe(0);
      expect(roundUpToStep(-3)).toBe(0);
      expect(roundUpToStep(1)).toBe(5);
      expect(roundUpToStep(5)).toBe(5);
      expect(roundUpToStep(401)).toBe(405);
      expect(roundUpToStep(400.0000000001)).toBe(400);
      expect(roundUpToStep(12, 10)).toBe(20);
    });
  });

  describe('targets of a block', () => {
    it('training days weigh more than rest days (Mon-Wed)', () => {
      const result = plan(block());

      expect(result.days.map((d) => d.dayType)).toEqual([
        'training',
        'training',
        'rest',
      ]);
      expect(result.days.map((d) => d.carbsG)).toEqual([295, 295, 251.25]);
      expect(result.days.map((d) => d.kcal)).toEqual([2450, 2450, 2275]);
      expect(result.target.protein).toBe(480);
      expect(result.target.carbs).toBe(841.25);
      expect(result.target.kcal).toBe(7175);
      expect(result.target.fat).toBe(210);
      expect(result.mealCount).toBe(9);
      expect(result.recipes).toEqual([]);
      expect(result.proteinToCookG).toBe(480);
    });

    it('a rest-only block needs fewer carbs than a training one', () => {
      const training = plan(block({ days: 1, components: [carb(riceRecipe())] }));
      const rest = plan(
        block({
          days: 1,
          from: '2026-10-07',
          components: [carb(riceRecipe())],
        }),
      );

      expect(training.days).toHaveLength(1);
      expect(training.days[0].dayType).toBe('training');
      expect(rest.days).toHaveLength(1);
      expect(rest.days[0].dayType).toBe('rest');
      expect(recipeForRole(training, 'carbBase')!.rawG).toBeGreaterThan(
        recipeForRole(rest, 'carbBase')!.rawG,
      );
      // 295 g / 0.8 g carbs per raw gram = 368.75 g, rounded up.
      expect(recipeForRole(training, 'carbBase')!.rawG).toBe(370);
      // 251.25 g / 0.8 = 314.06 g.
      expect(recipeForRole(rest, 'carbBase')!.rawG).toBe(315);
    });
  });

  describe('single protein base', () => {
    const result = plan(block({ components: [protein(chickenRecipe())] }));
    const chicken = recipeForRole(result, 'proteinBase')!;

    it('sizes the base for the block protein, rounded up to 5 g', () => {
      // 480 g protein / 0.225 g per raw gram = 2133.3 g raw.
      expect(chicken.rawG).toBe(2135);
      expect(chicken.lines).toHaveLength(1);
      expect(chicken.lines[0].rawG).toBe(2135);
      expect(chicken.cookedG).toBeCloseTo(1601.25, 9);
      expect(chicken.nutrients.protein).toBeCloseTo(480.375, 9);
      expect(chicken.isNeeded).toBe(true);
    });

    it('splits the batch into one portion per meal', () => {
      expect(chicken.portions).toBe(9);
      expect(chicken.gramsPerPortion).toBeCloseTo(1601.25 / 9, 9);
      expect(chicken.perPortion.protein).toBeCloseTo(480.375 / 9, 9);
    });

    it('reports the residual against the targets', () => {
      expect(result.proteinResidualG).toBeCloseTo(0.375, 9);
      expect(result.proteinStatus).toBe('within');
      // Chicken has no carbs, so the carb target is missed entirely.
      expect(result.carbsResidualG).toBeCloseTo(-841.25, 9);
      expect(result.carbsStatus).toBe('below');
      expect(result.perMeal.protein).toBeCloseTo(480.375 / 9, 9);
      expect(result.coveredPerDay.protein).toBeCloseTo(480.375 / 3, 9);
    });
  });

  describe('yield factor', () => {
    it('changes the cooked weight but not the raw need of a base', () => {
      const firm = plan(
        block({ components: [protein(chickenRecipe({ yieldFactor: 0.75 }))] }),
      );
      const dry = plan(
        block({ components: [protein(chickenRecipe({ yieldFactor: 0.5 }))] }),
      );
      const a = recipeForRole(firm, 'proteinBase')!;
      const b = recipeForRole(dry, 'proteinBase')!;

      expect(a.rawG).toBe(b.rawG);
      expect(b.cookedG).toBeCloseTo((a.cookedG * 0.5) / 0.75, 9);
      expect(b.gramsPerPortion).toBeLessThan(a.gramsPerPortion);
    });

    it('changes the raw weight of a side sized in cooked grams', () => {
      const broccoli = (yieldFactor: number) =>
        createPlanRecipe({
          id: '5',
          name: 'Roasted broccoli',
          yieldFactor,
          lines: [line('5', 'Broccoli', 'vegetable', broccoliPer100, 200)],
        });
      const side = (yieldFactor: number) =>
        createPlanComponent({
          role: 'vegetable',
          recipe: broccoli(yieldFactor),
          cookedGPerMeal: 150,
        });

      const high = plan(block({ components: [side(0.8)] }));
      const low = plan(block({ components: [side(0.5)] }));

      // 150 g * 9 meals = 1350 g cooked.
      expect(recipeForRole(high, 'vegetable')!.rawG).toBe(1690);
      expect(recipeForRole(low, 'vegetable')!.rawG).toBe(2700);
      expect(recipeForRole(high, 'vegetable')!.gramsPerPortion).toBeCloseTo(
        (1690 * 0.8) / 9,
        9,
      );
    });
  });

  describe('protein and carb bases', () => {
    // Protein base that also carries carbs: 0.23 g protein and 0.04375 g
    // carbs per cooked gram.
    const chickenAndPotato = createPlanRecipe({
      id: '1',
      name: 'Chicken and potato',
      yieldFactor: 0.8,
      lines: [chickenLine(), line('4', 'Potato', 'carb', potatoPer100, 100)],
    });

    it('accounts for what each base contributes to the other need', () => {
      const result = plan(
        block({ components: [protein(chickenAndPotato), carb(riceRecipe())] }),
      );
      const p = recipeForRole(result, 'proteinBase')!;
      const c = recipeForRole(result, 'carbBase')!;

      // Both targets are met together, within the 5 g rounding steps.
      expect(Math.abs(result.covered.protein - 480)).toBeLessThanOrEqual(10);
      expect(Math.abs(result.covered.carbs - 841.25)).toBeLessThanOrEqual(15);
      expect(result.proteinStatus).toBe('within');
      expect(result.carbsStatus).toBe('within');

      // Solving each nutrient alone would over-cook both bases.
      expect(p.cookedG).toBeLessThan(480 / 0.23);
      expect(c.cookedG).toBeLessThan(841.25 / 0.32);
      expect(Math.abs(p.cookedG - 1792.6)).toBeLessThanOrEqual(15);
      expect(Math.abs(c.cookedG - 2383.9)).toBeLessThanOrEqual(20);
    });

    it('leftover rice shrinks both bases', () => {
      const base = plan(
        block({ components: [protein(chickenAndPotato), carb(riceRecipe())] }),
      );
      const reduced = plan(
        block({
          components: [protein(chickenAndPotato), carb(riceRecipe())],
          leftovers: [
            {
              batchItemId: '1',
              name: 'Cooked rice',
              remainingG: 500,
              perCookedGram: createNutrients({ protein: 0.0284, carbs: 0.32 }),
            },
          ],
        }),
      );

      expect(recipeForRole(reduced, 'carbBase')!.cookedG).toBeLessThan(
        recipeForRole(base, 'carbBase')!.cookedG,
      );
      expect(Math.abs(reduced.covered.carbs - 841.25)).toBeLessThanOrEqual(15);
    });

    it('drops a carb base the protein base already over-supplies', () => {
      // 0.148 g protein and 0.4 g carbs per cooked gram: sizing it for
      // protein alone already exceeds the carb target.
      const rich = createPlanRecipe({
        id: '1',
        name: 'Rice and chicken',
        yieldFactor: 1,
        lines: [
          line('1', 'Chicken breast', 'protein', chickenPer100, 100),
          line('2', 'White rice', 'carb', ricePer100, 100),
        ],
      });
      const result = plan(
        block({ components: [protein(rich), carb(riceRecipe())] }),
      );

      expect(recipeForRole(result, 'carbBase')!.isNeeded).toBe(false);
      expect(
        Math.abs(recipeForRole(result, 'proteinBase')!.nutrients.protein - 480),
      ).toBeLessThanOrEqual(6);
      expect(result.carbsResidualG).toBeGreaterThan(0);
      expect(result.carbsStatus).toBe('above');
    });

    it('drops a protein base when the carb base over-supplies protein', () => {
      // Lentil-like carb base: 0.625 g protein per gram of carbs, above the
      // block's 0.57 protein-to-carb ratio.
      const lentils = createPlanRecipe({
        id: '2',
        name: 'Lentils',
        yieldFactor: 1,
        lines: [
          line(
            '6',
            'Lentils',
            'carb',
            createNutrients({ kcal: 350, protein: 25, carbs: 40 }),
            1000,
          ),
        ],
      });
      const result = plan(
        block({ components: [protein(chickenRecipe()), carb(lentils)] }),
      );

      expect(recipeForRole(result, 'proteinBase')!.isNeeded).toBe(false);
      expect(
        Math.abs(recipeForRole(result, 'carbBase')!.nutrients.carbs - 841.25),
      ).toBeLessThanOrEqual(3);
      expect(result.proteinStatus).toBe('above');
    });

    it('a base without the nutrient is not scaled up', () => {
      const result = plan(
        block({
          components: [
            createPlanComponent({
              role: 'proteinBase',
              recipe: createPlanRecipe({
                id: '7',
                name: 'Plain oil',
                yieldFactor: 1,
                lines: [oilLine(100)],
              }),
            }),
          ],
        }),
      );

      expect(recipeForRole(result, 'proteinBase')!.isNeeded).toBe(false);
      expect(result.covered).toEqual(ZERO_NUTRIENTS);
    });
  });

  describe('deductions', () => {
    it('pantry leftovers are deducted from the protein need', () => {
      const result = plan(
        block({
          components: [protein(chickenRecipe())],
          leftovers: [
            {
              batchItemId: '9',
              name: 'Grilled chicken',
              remainingG: 300,
              perCookedGram: createNutrients({ protein: 0.3 }),
            },
          ],
        }),
      );

      expect(result.proteinToCookG).toBeCloseTo(390, 9);
      // 390 / 0.225 = 1733.3 g raw.
      expect(recipeForRole(result, 'proteinBase')!.rawG).toBe(1735);
      expect(result.leftoverNutrients.protein).toBeCloseTo(90, 9);
      expect(result.covered.protein).toBeCloseTo(480.375, 9);
    });

    it('leftovers that cover everything leave nothing to cook', () => {
      const result = plan(
        block({
          components: [protein(chickenRecipe())],
          leftovers: [
            {
              batchItemId: '9',
              name: 'Grilled chicken',
              remainingG: 2000,
              perCookedGram: createNutrients({ protein: 0.3 }),
            },
          ],
        }),
      );

      expect(result.proteinToCookG).toBe(0);
      expect(recipeForRole(result, 'proteinBase')!.isNeeded).toBe(false);
      expect(result.proteinStatus).toBe('above');
    });

    it('fresh additions are deducted and totalled over the block', () => {
      const result = plan(
        block({
          components: [protein(chickenRecipe())],
          fresh: [
            createFreshAddition({
              ingredientId: '8',
              name: 'Banana',
              category: 'fruit',
              per100: bananaPer100,
              gramsPerMeal: 100,
              servingG: 118,
            }),
          ],
        }),
      );

      expect(result.fresh).toHaveLength(1);
      const banana = result.fresh[0];
      expect(banana.totalG).toBe(900);
      expect(banana.nutrients.carbs).toBeCloseTo(205.2, 9);
      expect(result.freshNutrients.protein).toBeCloseTo(9.9, 9);
      expect(result.proteinToCookG).toBeCloseTo(470.1, 9);
      expect(result.carbsToCookG).toBeCloseTo(841.25 - 205.2, 9);
      // 470.1 / 0.225 = 2089.3 g raw.
      expect(recipeForRole(result, 'proteinBase')!.rawG).toBe(2090);
      expect(result.covered.carbs).toBeCloseTo(205.2, 9);
    });

    it('fixed sides are deducted and sized per meal', () => {
      const result = plan(
        block({
          components: [
            protein(chickenRecipe()),
            createPlanComponent({
              role: 'sauce',
              recipe: createPlanRecipe({
                id: '5',
                name: 'Tomato sauce',
                yieldFactor: 1,
                lines: [
                  line(
                    '5',
                    'Tomato',
                    'vegetable',
                    createNutrients({ kcal: 20, protein: 1, carbs: 4 }),
                    100,
                  ),
                ],
              }),
              cookedGPerMeal: 40,
            }),
          ],
        }),
      );

      const sauce = recipeForRole(result, 'sauce')!;
      // 40 g * 9 meals.
      expect(sauce.rawG).toBe(360);
      expect(sauce.portions).toBe(9);
      expect(sauce.gramsPerPortion).toBe(40);
      expect(result.proteinToCookG).toBeCloseTo(480 - 3.6, 9);
      expect(result.recipes.map((r) => r.role)).toEqual([
        'proteinBase',
        'sauce',
      ]);
    });
  });

  describe('rounding of scaled lines', () => {
    it('every scaled line is a multiple of 5 g', () => {
      const result = plan(
        block({
          days: 5,
          components: [
            protein(
              createPlanRecipe({
                id: '1',
                name: 'Chicken with oil',
                yieldFactor: 0.7,
                lines: [chickenLine(333), oilLine(11)],
              }),
            ),
          ],
        }),
      );

      const lines = result.recipes[0].lines;
      expect(lines).toHaveLength(2);
      for (const l of lines) {
        expect(l.rawG % 5).toBe(0);
      }
      expect(result.recipes[0].rawG).toBe(
        lines.reduce((s, l) => s + l.rawG, 0),
      );
    });
  });

  describe('validation', () => {
    it('covers between 1 and 7 days', () => {
      expect(() => block({ days: 0 })).toThrow();
      expect(() => block({ days: 8 })).toThrow();
      const week = block({ days: 7 });
      expect(week.dates[week.dates.length - 1]).toBe('2026-10-11');
    });

    it('rejects two recipes for one role and an empty yield', () => {
      expect(() =>
        block({
          components: [
            protein(chickenRecipe()),
            protein(chickenRecipe({ id: '3' })),
          ],
        }),
      ).toThrow();
      expect(() => chickenRecipe({ yieldFactor: 0 })).toThrow();
      expect(() =>
        batchPlanInputFromDay(mon, 1, { mealsPerDay: 0 }),
      ).toThrow();
    });
  });
});
