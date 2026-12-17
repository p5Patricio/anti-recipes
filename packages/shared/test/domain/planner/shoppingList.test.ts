import { describe, expect, it } from 'vitest';
import {
  recipeForRole,
  type BatchPlan,
  type PlannedRecipe,
} from '../../../src/domain/planner/batchPlan';
import { planBatch } from '../../../src/domain/planner/batchPlanner';
import {
  batchPlanInputFromDay,
  createFreshAddition,
  createPlanRecipe,
  type FreshAddition,
  type PlanComponent,
  type PlanRecipe,
} from '../../../src/domain/planner/planInputs';
import { buildShoppingList } from '../../../src/domain/planner/shoppingList';
import {
  bananaPer100,
  carb,
  chickenLine,
  chickenRecipe,
  examplePlan,
  exampleSchedule,
  line,
  mon,
  oilLine,
  protein,
  riceRecipe,
} from './planFixtures';

describe('ShoppingList', () => {
  const banana = (gramsPerMeal: number): FreshAddition =>
    createFreshAddition({
      ingredientId: '8',
      name: 'Banana',
      category: 'fruit',
      per100: bananaPer100,
      gramsPerMeal,
      servingG: 118,
    });

  const plan = ({
    components = [] as PlanComponent[],
    fresh = [] as FreshAddition[],
  } = {}): BatchPlan =>
    planBatch(
      examplePlan,
      exampleSchedule,
      batchPlanInputFromDay(mon, 3, {
        mealsPerDay: 3,
        components,
        fresh,
      }),
    );

  const withOil = (base: PlanRecipe, oilG: number): PlanRecipe =>
    createPlanRecipe({
      id: base.id,
      name: base.name,
      yieldFactor: base.yieldFactor,
      lines: [...base.lines, oilLine(oilG)],
    });

  const lineG = (r: PlannedRecipe, ingredientId: string): number =>
    r.lines
      .filter((l) => l.ingredientId === ingredientId)
      .reduce((s, l) => s + l.rawG, 0);

  describe('aggregation', () => {
    const p = plan({
      components: [
        protein(withOil(chickenRecipe(), 10)),
        carb(withOil(riceRecipe(), 5)),
      ],
    });
    const list = buildShoppingList(p);

    it('sums an ingredient shared by two recipes into one item', () => {
      const oilMatches = list.items.filter((i) => i.ingredientId === '3');
      expect(oilMatches).toHaveLength(1);
      const oil = oilMatches[0];
      const expected =
        lineG(recipeForRole(p, 'proteinBase')!, '3') +
        lineG(recipeForRole(p, 'carbBase')!, '3');

      expect(expected).toBeGreaterThan(0);
      expect(oil.totalG).toBe(expected);
      expect(list.items).toHaveLength(3);
    });

    it('totals the scaled raw weights of every recipe line', () => {
      const chicken = list.items.find((i) => i.ingredientId === '1')!;
      const rice = list.items.find((i) => i.ingredientId === '2')!;

      expect(chicken.totalG).toBe(lineG(recipeForRole(p, 'proteinBase')!, '1'));
      expect(rice.totalG).toBe(lineG(recipeForRole(p, 'carbBase')!, '2'));
      expect(chicken.totalG % 5).toBe(0);
    });

    it('sorts by category and then by name', () => {
      expect(list.items.map((i) => i.name)).toEqual([
        'White rice',
        'Olive oil',
        'Chicken breast',
      ]);
      expect(Object.keys(list.byCategory)).toEqual([
        'carb',
        'fat',
        'protein',
      ]);
    });

    it('sorts names inside a category regardless of case', () => {
      const mixed = buildShoppingList(
        plan({
          fresh: [
            banana(50),
            createFreshAddition({
              ingredientId: '9',
              name: 'apple',
              category: 'fruit',
              per100: bananaPer100,
              gramsPerMeal: 50,
            }),
          ],
        }),
      );

      expect(mixed.items.map((i) => i.name)).toEqual(['apple', 'Banana']);
    });
  });

  describe('fresh additions and servings', () => {
    it('fresh grams are added over every meal of the block', () => {
      const list = buildShoppingList(plan({ fresh: [banana(100)] }));

      expect(list.items).toHaveLength(1);
      expect(list.items[0].totalG).toBe(900);
      expect(list.items[0].servingCount).toBe(8);
    });

    it('a fresh ingredient also used in a recipe is summed', () => {
      const recipe = createPlanRecipe({
        id: '1',
        name: 'Chicken and banana',
        yieldFactor: 0.75,
        lines: [chickenLine(), line('8', 'Banana', 'fruit', bananaPer100, 100)],
      });
      const p = plan({ components: [protein(recipe)], fresh: [banana(100)] });
      const item = buildShoppingList(p).items.find(
        (i) => i.ingredientId === '8',
      )!;

      expect(item.totalG).toBe(lineG(p.recipes[0], '8') + 900);
    });

    it('no serving count without a known serving size', () => {
      const list = buildShoppingList(
        plan({ components: [protein(chickenRecipe())] }),
      );

      expect(list.items).toHaveLength(1);
      expect(list.items[0].servingCount).toBeNull();
    });

    it('recipes that need nothing contribute no items', () => {
      const empty = buildShoppingList(plan());

      expect(empty.isEmpty).toBe(true);
    });
  });
});
