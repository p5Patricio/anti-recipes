import { rangeMidpoint, type Range } from '@anti-recipes/shared';

const FALLBACK_PROTEIN_PER_MEAL_G = 52.5;
const FALLBACK_MEALS_PER_DAY = 3;

export interface PortionInput {
  /** Protein of the whole recipe batch, computed from its raw lines. */
  readonly recipeProteinG: number;
  readonly proteinPerMeal?: Range;
  readonly mealsPerDay?: number;
}

/**
 * Fraction of a recipe batch that makes one meal: scaled to the protein-per-meal
 * target and never above the full batch. A recipe without protein cannot be
 * sized that way, so it is split across the meals of one day.
 */
export function mealPortionFactor({
  recipeProteinG,
  proteinPerMeal,
  mealsPerDay = FALLBACK_MEALS_PER_DAY,
}: PortionInput): number {
  if (recipeProteinG <= 0) return 1 / mealsPerDay;
  const targetG = proteinPerMeal
    ? rangeMidpoint(proteinPerMeal)
    : FALLBACK_PROTEIN_PER_MEAL_G;
  return Math.min(1, targetG / recipeProteinG);
}

/** Whole grams of a raw line, keeping small lines such as oil above zero. */
export function portionGrams(rawG: number, factor: number): number {
  return rawG > 0 ? Math.max(1, Math.round(rawG * factor)) : 0;
}
