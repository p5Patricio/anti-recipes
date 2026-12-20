import {
  nutrientsFromPer100g,
  scaleNutrients,
  sumNutrients,
  type Nutrients,
} from '../nutrition/nutrients';

/** A raw ingredient line: nutrients per 100 g raw and the raw weight used. */
export interface RawIngredient {
  readonly per100: Nutrients;
  readonly rawGrams: number;
}

/** Cooked-yield math for a batch: raw inputs, measured cooked total weight. */
export interface YieldCalculation {
  readonly ingredients: readonly RawIngredient[];
  readonly cookedTotalG: number;
  readonly rawTotalG: number;
  /** Nutrients of the whole batch (cooking does not change totals). */
  readonly totalNutrients: Nutrients;
  /** cooked / raw total weight (e.g. 0.75 when meat loses 25% water). */
  readonly yieldFactor: number;
  readonly nutrientsPerCookedGram: Nutrients;
}

export function calculateYield(
  ingredients: readonly RawIngredient[],
  cookedTotalG: number,
): YieldCalculation {
  if (ingredients.length === 0) {
    throw new RangeError('At least one ingredient is required');
  }
  for (const item of ingredients) {
    if (!(item.rawGrams > 0)) {
      throw new RangeError(`rawGrams must be > 0, got ${item.rawGrams}`);
    }
  }
  if (!(cookedTotalG > 0)) {
    throw new RangeError(`cookedTotalG must be > 0, got ${cookedTotalG}`);
  }

  let rawTotalG = 0;
  for (const item of ingredients) {
    rawTotalG += item.rawGrams;
  }
  const totalNutrients = sumNutrients(
    ingredients.map((item) => nutrientsFromPer100g(item.per100, item.rawGrams)),
  );
  const yieldFactor = cookedTotalG / rawTotalG;
  const nutrientsPerCookedGram = scaleNutrients(
    totalNutrients,
    1 / cookedTotalG,
  );

  return {
    ingredients: [...ingredients],
    cookedTotalG,
    rawTotalG,
    totalNutrients,
    yieldFactor,
    nutrientsPerCookedGram,
  };
}

export function nutrientsForCookedPortion(
  calc: YieldCalculation,
  grams: number,
): Nutrients {
  if (!(grams > 0)) {
    throw new RangeError(`grams must be > 0, got ${grams}`);
  }
  return scaleNutrients(calc.nutrientsPerCookedGram, grams);
}
