import { describe, expect, it } from 'vitest';
import {
  INGREDIENT_CATEGORIES,
  ingredientMacrosSchema,
  recipeDraftSchema,
  recipeFromIngredientsRequestSchema,
} from '../../src/schema/ai';

describe('AI schemas', () => {
  it('validates a well-formed RecipeDraft and rejects invalid values', () => {
    const valid = {
      name: 'Garlic chicken',
      kind: 'proteinBase',
      servings: 4,
      ingredients: [{ ingredientId: 'ing-1', rawGrams: 500 }],
      expectedYieldFactor: 0.75,
      steps: [
        { technique: 'Roast the chicken', tempC: 200, minutes: 30 },
        { technique: 'Rest before slicing', tempC: null, minutes: null },
      ],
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

  it('requires a yield factor within the editor range and structured steps', () => {
    const valid = {
      name: 'Garlic chicken',
      kind: 'proteinBase',
      servings: 4,
      ingredients: [{ ingredientId: 'ing-1', rawGrams: 500 }],
      expectedYieldFactor: 0.75,
      steps: [{ technique: 'Roast', tempC: 200, minutes: 30 }],
      toolNames: ['Oven'],
    };
    const { expectedYieldFactor: _omit, ...withoutYield } = valid;
    expect(recipeDraftSchema.safeParse(withoutYield).success).toBe(false);
    expect(
      recipeDraftSchema.safeParse({ ...valid, expectedYieldFactor: 0 }).success,
    ).toBe(false);
    expect(
      recipeDraftSchema.safeParse({ ...valid, expectedYieldFactor: 3 }).success,
    ).toBe(true);
    expect(
      recipeDraftSchema.safeParse({ ...valid, expectedYieldFactor: 3.1 })
        .success,
    ).toBe(false);
    expect(
      recipeDraftSchema.safeParse({ ...valid, steps: ['Roast'] }).success,
    ).toBe(false);
    expect(
      recipeDraftSchema.safeParse({
        ...valid,
        steps: [{ technique: 'Roast', tempC: 200, minutes: -5 }],
      }).success,
    ).toBe(false);
    expect(
      recipeDraftSchema.safeParse({
        ...valid,
        steps: [{ technique: 'Roast', tempC: 180.5, minutes: 30 }],
      }).success,
    ).toBe(false);
    expect(
      recipeDraftSchema.safeParse({
        ...valid,
        steps: [{ technique: ' ', tempC: null, minutes: null }],
      }).success,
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

  it('accepts optional existing tool names in the recipe request', () => {
    const base = {
      locale: 'en',
      ingredients: [{ id: 'ing-1', name: 'Chicken breast' }],
    };
    const parse = (extra: object) =>
      recipeFromIngredientsRequestSchema.safeParse({ ...base, ...extra });

    expect(parse({}).success).toBe(true);
    expect(parse({ toolNames: [] }).success).toBe(true);
    expect(parse({ toolNames: [' Chef knife '] }).data?.toolNames).toEqual([
      'Chef knife',
    ]);
    expect(parse({ toolNames: [' '] }).success).toBe(false);
    expect(parse({ toolNames: Array(200).fill('Pot') }).success).toBe(true);
    expect(parse({ toolNames: Array(201).fill('Pot') }).success).toBe(false);
  });

  it('accepts an optional known category with the macros', () => {
    const macros = { kcal: 120, protein: 22, fat: 2, fiber: 0 };
    expect(ingredientMacrosSchema.safeParse(macros).success).toBe(true);
    for (const category of INGREDIENT_CATEGORIES) {
      expect(
        ingredientMacrosSchema.safeParse({ ...macros, category }).data
          ?.category,
      ).toBe(category);
    }
    expect(
      ingredientMacrosSchema.safeParse({ ...macros, category: 'dairy' }).success,
    ).toBe(false);
  });
});
