import { describe, expect, it } from 'vitest';
import {
  ingredientMacrosSchema,
  recipeDraftSchema,
} from '../../src/schema/ai';

describe('AI schemas', () => {
  it('validates a well-formed RecipeDraft and rejects invalid values', () => {
    const valid = {
      name: 'Garlic chicken',
      kind: 'proteinBase',
      servings: 4,
      ingredients: [{ ingredientId: 'ing-1', rawGrams: 500 }],
      steps: ['Roast at 200C for 30 min'],
      toolNames: ['Oven'],
    };
    expect(recipeDraftSchema.safeParse(valid).success).toBe(true);
    expect(
      recipeDraftSchema.safeParse({
        ...valid,
        ingredients: [{ ingredientId: 'ing-1', rawGrams: -10 }],
      }).success,
    ).toBe(false);
    expect(
      recipeDraftSchema.safeParse({ ...valid, kind: 'dessert' }).success,
    ).toBe(false);
    expect(
      recipeDraftSchema.safeParse({ ...valid, servings: 1 }).success,
    ).toBe(true);
    expect(
      recipeDraftSchema.safeParse({ ...valid, servings: 0 }).success,
    ).toBe(false);
    expect(
      recipeDraftSchema.safeParse({ ...valid, servings: -2 }).success,
    ).toBe(false);
    expect(
      recipeDraftSchema.safeParse({ ...valid, servings: 1.5 }).success,
    ).toBe(false);
    expect(
      recipeDraftSchema.safeParse({ ...valid, servings: 0.5 }).success,
    ).toBe(false);
  });

  it('validates IngredientMacros bounds per 100 g', () => {
    expect(
      ingredientMacrosSchema.safeParse({
        kcal: 900,
        protein: 0,
        fat: 100,
        fiber: 0,
      }).success,
    ).toBe(true);
    expect(
      ingredientMacrosSchema.safeParse({
        kcal: 901,
        protein: 0,
        fat: 100,
        fiber: 0,
      }).success,
    ).toBe(false);
    expect(
      ingredientMacrosSchema.safeParse({
        kcal: 400,
        protein: 60,
        fat: 30,
        fiber: 15,
      }).success,
    ).toBe(false);
    expect(
      ingredientMacrosSchema.safeParse({
        kcal: 480,
        protein: 120,
        fat: 0,
        fiber: 0,
      }).success,
    ).toBe(false);
  });
});
