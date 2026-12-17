import {
  ZERO_NUTRIENTS,
  nutrientsFromPer100g,
  scaleNutrients,
  sumNutrients,
  type Nutrients,
} from '../nutrition/nutrients';
import type { RawIngredient } from './yieldCalculator';

/**
 * Nutrition of a recipe as written: raw ingredient lines plus the expected
 * cooked/raw weight ratio ([yieldFactor], e.g. 0.75 when meat loses water).
 */
export interface RecipeNutritionResult {
  readonly lines: readonly RawIngredient[];
  readonly yieldFactor: number;
  readonly rawTotalG: number;
  /** Expected weight after cooking. */
  readonly cookedTotalG: number;
  /** Whole-recipe nutrients (cooking does not change totals). */
  readonly total: Nutrients;
  /** Nutrients per 100 g of cooked food; zero while the recipe is empty. */
  readonly per100Cooked: Nutrients;
}

export function recipeNutrition(
  lines: readonly RawIngredient[],
  yieldFactor: number,
): RecipeNutritionResult {
  let rawTotalG = 0;
  for (const line of lines) {
    rawTotalG += line.rawGrams;
  }
  const cookedTotalG = rawTotalG * yieldFactor;
  const total = sumNutrients(
    lines.map((line) => nutrientsFromPer100g(line.per100, line.rawGrams)),
  );
  const per100Cooked =
    cookedTotalG > 0
      ? scaleNutrients(total, 100 / cookedTotalG)
      : ZERO_NUTRIENTS;

  return {
    lines: [...lines],
    yieldFactor,
    rawTotalG,
    cookedTotalG,
    total,
    per100Cooked,
  };
}
