export interface ProteinSuggestionInput {
  readonly targetProteinG: number;
  readonly otherProteinG: number;
  readonly proteinPerGram: number;
  readonly maxGrams: number;
}

/**
 * Grams of one batch item that make the meal protein hit [targetProteinG].
 *
 * [otherProteinG] is the protein already supplied by the other components and
 * [proteinPerGram] the protein of one gram of the chosen item. The result is
 * rounded to a whole gram and clamped to `0..maxGrams`; null when the item
 * has no protein to give.
 */
export function suggestGramsForProtein(
  input: ProteinSuggestionInput,
): number | null {
  if (!(input.proteinPerGram > 0)) return null;
  const needed = Math.round(
    (input.targetProteinG - input.otherProteinG) / input.proteinPerGram,
  );
  const upper = input.maxGrams < 0 ? 0 : input.maxGrams;
  if (needed <= 0) return 0;
  return needed > upper ? upper : needed;
}
