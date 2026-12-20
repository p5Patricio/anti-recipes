import {
  createNutrients,
  type Nutrients,
} from '../../../src/domain/nutrition/nutrients';
import {
  exampleNutritionPlan,
  exampleWeekSchedule,
} from '../../../src/domain/nutrition/nutritionPlan';
import {
  createPlanComponent,
  createPlanRecipe,
  type PlanComponent,
  type PlanIngredientLine,
  type PlanRecipe,
} from '../../../src/domain/planner/planInputs';

export const examplePlan = exampleNutritionPlan();
export const exampleSchedule = exampleWeekSchedule();

export const chickenPer100 = createNutrients({
  kcal: 120,
  protein: 22.5,
  fat: 2.6,
});
export const ricePer100 = createNutrients({
  kcal: 365,
  protein: 7.1,
  fat: 0.7,
  carbs: 80,
  fiber: 1.3,
});
export const potatoPer100 = createNutrients({
  kcal: 77,
  protein: 2,
  fat: 0.1,
  carbs: 17.5,
  fiber: 2.2,
});
export const oilPer100 = createNutrients({ kcal: 884, fat: 100 });
export const bananaPer100 = createNutrients({
  kcal: 89,
  protein: 1.1,
  fat: 0.3,
  carbs: 22.8,
  fiber: 2.6,
});
export const broccoliPer100 = createNutrients({
  kcal: 34,
  protein: 2.8,
  fat: 0.4,
  carbs: 6.6,
  fiber: 2.6,
});

export function line(
  ingredientId: string,
  name: string,
  category: string,
  per100: Nutrients,
  rawG: number,
  servingG?: number | null,
): PlanIngredientLine {
  return {
    ingredientId,
    name,
    category,
    per100,
    rawG,
    servingG: servingG ?? null,
  };
}

export function chickenLine(rawG = 400): PlanIngredientLine {
  return line('1', 'Chicken breast', 'protein', chickenPer100, rawG);
}

export function riceLine(rawG = 200): PlanIngredientLine {
  return line('2', 'White rice', 'carb', ricePer100, rawG);
}

export function oilLine(rawG: number): PlanIngredientLine {
  return line('3', 'Olive oil', 'fat', oilPer100, rawG);
}

/** 400 g raw chicken -> 300 g cooked: 0.3 g protein per cooked gram. */
export function chickenRecipe({
  yieldFactor = 0.75,
  id = '1',
}: { yieldFactor?: number; id?: string } = {}): PlanRecipe {
  return createPlanRecipe({
    id,
    name: 'Grilled chicken',
    yieldFactor,
    lines: [chickenLine()],
  });
}

/** 200 g raw rice -> 500 g cooked: 0.32 g carbs and 0.0284 g protein per gram. */
export function riceRecipe({
  yieldFactor = 2.5,
  id = '2',
}: { yieldFactor?: number; id?: string } = {}): PlanRecipe {
  return createPlanRecipe({
    id,
    name: 'Rice',
    yieldFactor,
    lines: [riceLine()],
  });
}

export function protein(recipe: PlanRecipe): PlanComponent {
  return createPlanComponent({ role: 'proteinBase', recipe });
}

export function carb(recipe: PlanRecipe): PlanComponent {
  return createPlanComponent({ role: 'carbBase', recipe });
}

/** Monday 2026-10-05, the first day of the fixed test block. */
export const mon = '2026-10-05';
