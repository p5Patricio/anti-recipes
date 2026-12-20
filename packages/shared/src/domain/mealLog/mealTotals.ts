import {
  nutrientsFromPer100g,
  sumNutrients,
  type Nutrients,
} from '../nutrition/nutrients';
import type { Range } from '../nutrition/range';

/**
 * One component of a meal being composed: a food described per 100 g and the
 * grams eaten. Batch items use their per-cooked-gram nutrients scaled to 100 g.
 */
export interface MealLineInput {
  readonly per100g: Nutrients;
  readonly grams: number;
}

export interface LoggedMealSlot {
  readonly slot: number;
  readonly nutrients: Nutrients;
}

/** Total nutrients of the meal; empty meals are [ZERO_NUTRIENTS]. */
export function mealTotals(lines: Iterable<MealLineInput>): Nutrients {
  const items: Nutrients[] = [];
  for (const line of lines) {
    items.push(nutrientsFromPer100g(line.per100g, line.grams));
  }
  return sumNutrients(items);
}

/**
 * Sum of the logged meals of a day except the one in [slot] (which is being
 * replaced by the meal under composition).
 */
export function dayTotalsExcludingSlot(
  meals: Iterable<LoggedMealSlot>,
  slot: number,
): Nutrients {
  const items: Nutrients[] = [];
  for (const meal of meals) {
    if (meal.slot !== slot) {
      items.push(meal.nutrients);
    }
  }
  return sumNutrients(items);
}

/**
 * Distance of [proteinG] from the per-meal [range]: negative when below the
 * minimum, positive when above the maximum and zero when within.
 */
export function proteinOutsideRangeG(range: Range, proteinG: number): number {
  if (proteinG < range.min) return proteinG - range.min;
  if (proteinG > range.max) return proteinG - range.max;
  return 0;
}
