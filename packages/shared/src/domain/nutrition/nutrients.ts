/** Kilocalories per gram of each macronutrient (Atwater factors). */
export const KCAL_PER_GRAM_PROTEIN = 4;
export const KCAL_PER_GRAM_FAT = 9;
export const KCAL_PER_GRAM_CARBS = 4;

/** Immutable nutrient amounts. Units: kcal and grams. */
export interface Nutrients {
  readonly kcal: number;
  readonly protein: number;
  readonly fat: number;
  readonly carbs: number;
  readonly fiber: number;
}

export const ZERO_NUTRIENTS: Nutrients = Object.freeze({
  kcal: 0,
  protein: 0,
  fat: 0,
  carbs: 0,
  fiber: 0,
});

export function createNutrients(partial: Partial<Nutrients> = {}): Nutrients {
  return {
    kcal: partial.kcal ?? 0,
    protein: partial.protein ?? 0,
    fat: partial.fat ?? 0,
    carbs: partial.carbs ?? 0,
    fiber: partial.fiber ?? 0,
  };
}

/** Energy implied by the given macros (4/9/4). */
export function kcalFromMacros(
  protein: number,
  fat: number,
  carbs: number,
): number {
  return (
    protein * KCAL_PER_GRAM_PROTEIN +
    fat * KCAL_PER_GRAM_FAT +
    carbs * KCAL_PER_GRAM_CARBS
  );
}

/** Carbs (g) derived from the calorie residual after protein and fat. */
export function deriveCarbs(
  kcal: number,
  protein: number,
  fat: number,
): number {
  return (
    (kcal - protein * KCAL_PER_GRAM_PROTEIN - fat * KCAL_PER_GRAM_FAT) /
    KCAL_PER_GRAM_CARBS
  );
}

export function addNutrients(a: Nutrients, b: Nutrients): Nutrients {
  return {
    kcal: a.kcal + b.kcal,
    protein: a.protein + b.protein,
    fat: a.fat + b.fat,
    carbs: a.carbs + b.carbs,
    fiber: a.fiber + b.fiber,
  };
}

export function scaleNutrients(n: Nutrients, factor: number): Nutrients {
  return {
    kcal: n.kcal * factor,
    protein: n.protein * factor,
    fat: n.fat * factor,
    carbs: n.carbs * factor,
    fiber: n.fiber * factor,
  };
}

/** Sums every element; an empty iterable yields [ZERO_NUTRIENTS]. */
export function sumNutrients(items: Iterable<Nutrients>): Nutrients {
  let acc = ZERO_NUTRIENTS;
  for (const item of items) {
    acc = addNutrients(acc, item);
  }
  return acc;
}

/** Nutrients for [grams] of a food described per 100 g. */
export function nutrientsFromPer100g(
  per100: Nutrients,
  grams: number,
): Nutrients {
  return scaleNutrients(per100, grams / 100);
}
