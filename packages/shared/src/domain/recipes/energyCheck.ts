import { kcalFromMacros } from '../nutrition/nutrients';

/** Largest accepted relative gap between declared kcal and 4P + 9F + 4C. */
export const ENERGY_TOLERANCE = 0.15;

export interface EnergyCheckInput {
  readonly kcal: number;
  readonly protein: number;
  readonly fat: number;
  readonly carbs: number;
}

/**
 * True when [kcal] deviates from the macro-implied energy by more than
 * [ENERGY_TOLERANCE]. Fiber is ignored, as in the Atwater general factors.
 */
export function kcalDeviatesFromMacros(input: EnergyCheckInput): boolean {
  const implied = kcalFromMacros(input.protein, input.fat, input.carbs);
  if (implied === 0) return input.kcal > 0;
  return Math.abs(input.kcal - implied) / implied > ENERGY_TOLERANCE;
}
