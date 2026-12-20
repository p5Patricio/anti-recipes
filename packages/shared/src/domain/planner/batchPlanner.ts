import type { IsoDateString } from '../nutrition/dayType';
import {
  ZERO_NUTRIENTS,
  addNutrients,
  createNutrients,
  nutrientsFromPer100g,
  scaleNutrients,
  sumNutrients,
  type Nutrients,
} from '../nutrition/nutrients';
import { targetsFor } from '../nutrition/nutritionEngine';
import type { NutritionPlan, WeekSchedule } from '../nutrition/nutritionPlan';
import { singleTargetStatus } from '../nutrition/range';
import type {
  BatchPlan,
  DayNeed,
  PlannedFresh,
  PlannedLine,
  PlannedRecipe,
} from './batchPlan';
import {
  componentForRole,
  leftoverNutrients,
  type BatchPlanInput,
  type PlanComponent,
  type PlanRole,
} from './planInputs';

/** Raw weights are rounded up to this many grams so they are easy to weigh. */
export const RAW_ROUNDING_STEP_G = 5;

/**
 * Rounds [grams] up to the next [step]; tolerant of floating-point noise so
 * 400.0000000001 stays 400.
 */
export function roundUpToStep(
  grams: number,
  step = RAW_ROUNDING_STEP_G,
): number {
  if (grams <= 0) return 0;
  return Math.ceil(grams / step - 1e-9) * step;
}

function share(need: number, perGram: number): number {
  return need > 0 && perGram > 0 ? need / perGram : 0;
}

function solveBases(
  proteinBase: Nutrients | undefined,
  carbBase: Nutrients | undefined,
  proteinNeed: number,
  carbsNeed: number,
): { protein: number; carb: number } {
  if (!proteinBase && !carbBase) return { protein: 0, carb: 0 };
  if (!carbBase) {
    return { protein: share(proteinNeed, proteinBase!.protein), carb: 0 };
  }
  if (!proteinBase) {
    return { protein: 0, carb: share(carbsNeed, carbBase.carbs) };
  }

  const det =
    proteinBase.protein * carbBase.carbs -
    carbBase.protein * proteinBase.carbs;
  if (det > 1e-12) {
    const protein =
      (proteinNeed * carbBase.carbs - carbBase.protein * carbsNeed) / det;
    const carb =
      (proteinBase.protein * carbsNeed - proteinBase.carbs * proteinNeed) / det;
    if (protein >= 0 && carb >= 0) return { protein, carb };
    // det > 0 guarantees at most one of them is negative.
    if (carb < 0) {
      return { protein: share(proteinNeed, proteinBase.protein), carb: 0 };
    }
    return { protein: 0, carb: share(carbsNeed, carbBase.carbs) };
  }

  const protein = share(proteinNeed, proteinBase.protein);
  const carbsLeft = carbsNeed - proteinBase.carbs * protein;
  return { protein, carb: share(carbsLeft, carbBase.carbs) };
}

function scaleRecipe(
  component: PlanComponent,
  cookedG: number,
  meals: number,
): PlannedRecipe {
  const recipe = component.recipe;
  const rawTotal = recipe.rawTotalG;
  const factor = rawTotal > 0 ? cookedG / recipe.yieldFactor / rawTotal : 0;

  const lines: PlannedLine[] = [];
  const lineNutrients: Nutrients[] = [];
  let rawG = 0;

  for (const l of recipe.lines) {
    const rounded = roundUpToStep(l.rawG * factor);
    if (rounded > 0) {
      lines.push({
        ingredientId: l.ingredientId,
        name: l.name,
        category: l.category,
        rawG: rounded,
        servingG: l.servingG ?? null,
      });
      rawG += rounded;
      lineNutrients.push(nutrientsFromPer100g(l.per100, rounded));
    }
  }

  const finalCookedG = rawG * recipe.yieldFactor;
  const nutrients = sumNutrients(lineNutrients);

  return {
    role: component.role,
    recipe,
    lines,
    rawG,
    cookedG: finalCookedG,
    nutrients,
    portions: meals,
    isNeeded: rawG > 0,
    gramsPerPortion: meals > 0 ? finalCookedG / meals : 0,
    perPortion: meals > 0 ? scaleNutrients(nutrients, 1 / meals) : ZERO_NUTRIENTS,
  };
}

/**
 * Reverse batch calculator: how much of each recipe to cook so a block of
 * days reaches its protein and carb targets.
 */
export function planBatch(
  plan: NutritionPlan,
  schedule: WeekSchedule,
  input: BatchPlanInput,
): BatchPlan {
  const dayNeed = (date: IsoDateString): DayNeed => {
    const t = targetsFor(plan, schedule, date);
    return {
      date,
      dayType: t.dayType,
      kcal: t.kcal,
      proteinG: t.proteinG,
      fatG: t.fatG,
      carbsG: t.carbsG,
    };
  };

  const days = input.dates.map(dayNeed);
  const target = createNutrients({
    kcal: days.reduce((s, d) => s + d.kcal, 0),
    protein: days.reduce((s, d) => s + d.proteinG, 0),
    fat: days.reduce((s, d) => s + d.fatG, 0),
    carbs: days.reduce((s, d) => s + d.carbsG, 0),
  });
  const meals = input.mealCount;

  const fresh: PlannedFresh[] = input.fresh.map((f) => {
    const totalG = f.gramsPerMeal * meals;
    return {
      addition: f,
      totalG,
      nutrients: nutrientsFromPer100g(f.per100, totalG),
    };
  });

  const sideRoles: readonly PlanRole[] = ['vegetable', 'sauce'];
  const sides: PlannedRecipe[] = [];
  for (const role of sideRoles) {
    const comp = componentForRole(input, role);
    if (comp) {
      sides.push(scaleRecipe(comp, comp.cookedGPerMeal * meals, meals));
    }
  }

  const freshNutrientsTotal = sumNutrients(fresh.map((f) => f.nutrients));
  const leftoverNutrientsTotal = sumNutrients(
    input.leftovers.map(leftoverNutrients),
  );
  const fixed = sumNutrients([
    freshNutrientsTotal,
    leftoverNutrientsTotal,
    ...sides.map((s) => s.nutrients),
  ]);

  const proteinNeed = Math.max(0, target.protein - fixed.protein);
  const carbsNeed = Math.max(0, target.carbs - fixed.carbs);

  const proteinBase = componentForRole(input, 'proteinBase');
  const carbBase = componentForRole(input, 'carbBase');
  const cooked = solveBases(
    proteinBase?.recipe.perCookedGram,
    carbBase?.recipe.perCookedGram,
    proteinNeed,
    carbsNeed,
  );

  const bases: PlannedRecipe[] = [];
  if (proteinBase) {
    bases.push(scaleRecipe(proteinBase, cooked.protein, meals));
  }
  if (carbBase) {
    bases.push(scaleRecipe(carbBase, cooked.carb, meals));
  }

  const recipes = [...bases, ...sides];
  const covered = addNutrients(
    fixed,
    sumNutrients(bases.map((b) => b.nutrients)),
  );

  return {
    days,
    mealsPerDay: input.mealsPerDay,
    target,
    proteinToCookG: proteinNeed,
    carbsToCookG: carbsNeed,
    recipes,
    fresh,
    leftovers: input.leftovers,
    covered,
    mealCount: meals,
    proteinResidualG: covered.protein - target.protein,
    carbsResidualG: covered.carbs - target.carbs,
    proteinStatus: singleTargetStatus(covered.protein, target.protein),
    carbsStatus: singleTargetStatus(covered.carbs, target.carbs),
    perMeal: scaleNutrients(covered, 1 / meals),
    coveredPerDay: scaleNutrients(covered, 1 / days.length),
    freshNutrients: freshNutrientsTotal,
    leftoverNutrients: leftoverNutrientsTotal,
  };
}
