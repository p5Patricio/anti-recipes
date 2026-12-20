import { describe, expect, it } from 'vitest';
import { suggestGramsForProtein } from '../../../src/domain/mealLog/proteinSuggestion';

describe('suggestGramsForProtein', () => {
  it('fills the protein gap left by the other components', () => {
    // 0.3 g protein per cooked gram, 12 g already in the meal, target 52.5 g.
    const grams = suggestGramsForProtein({
      targetProteinG: 52.5,
      otherProteinG: 12,
      proteinPerGram: 0.3,
      maxGrams: 300,
    });
    expect(grams).toBe(135);
    expect(Math.abs(12 + grams! * 0.3 - 52.5)).toBeLessThanOrEqual(0.2);
  });

  it('rounds to a whole gram', () => {
    const grams = suggestGramsForProtein({
      targetProteinG: 52.5,
      otherProteinG: 0,
      proteinPerGram: 0.29,
      maxGrams: 500,
    });
    expect(grams).toBe(181);
  });

  it('is clamped to what is left in the pantry', () => {
    const grams = suggestGramsForProtein({
      targetProteinG: 52.5,
      otherProteinG: 0,
      proteinPerGram: 0.3,
      maxGrams: 120.4,
    });
    expect(grams).toBe(120.4);
  });

  it('is zero when the other components already reach the target', () => {
    expect(
      suggestGramsForProtein({
        targetProteinG: 52.5,
        otherProteinG: 60,
        proteinPerGram: 0.3,
        maxGrams: 300,
      }),
    ).toBe(0);
  });

  it('is zero when nothing is left', () => {
    expect(
      suggestGramsForProtein({
        targetProteinG: 52.5,
        otherProteinG: 0,
        proteinPerGram: 0.3,
        maxGrams: 0,
      }),
    ).toBe(0);
  });

  it('is null for an item without protein', () => {
    expect(
      suggestGramsForProtein({
        targetProteinG: 52.5,
        otherProteinG: 0,
        proteinPerGram: 0,
        maxGrams: 300,
      }),
    ).toBeNull();
  });
});
