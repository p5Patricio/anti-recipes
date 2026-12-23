import { describe, expect, it } from 'vitest';
import {
  INGREDIENT_MACROS_JSON_SCHEMA,
  RECIPE_DRAFT_JSON_SCHEMA,
  buildIngredientMacrosPrompt,
  buildRecipeFromIngredientsPrompt,
} from '../src/ai/prompts';

describe('recipe draft prompt contract', () => {
  it('asks Gemini for a yield factor and structured steps', () => {
    expect(RECIPE_DRAFT_JSON_SCHEMA.required).toContain('expectedYieldFactor');
    expect(RECIPE_DRAFT_JSON_SCHEMA.properties.expectedYieldFactor).toEqual({
      type: 'number',
      exclusiveMinimum: 0,
      maximum: 3,
    });
    expect(RECIPE_DRAFT_JSON_SCHEMA.properties.steps.items).toEqual({
      type: 'object',
      additionalProperties: false,
      required: ['technique', 'tempC', 'minutes'],
      properties: {
        technique: { type: 'string', minLength: 1 },
        tempC: { type: ['integer', 'null'] },
        minutes: { type: ['integer', 'null'], minimum: 0 },
      },
    });

    const prompt = buildRecipeFromIngredientsPrompt({
      locale: 'en',
      ingredients: [{ id: 'ing-1', name: 'Chicken breast' }],
    });
    expect(prompt).toContain('expectedYieldFactor');
    expect(prompt).toContain('tempC');
  });
});

describe('existing tool reuse prompt contract', () => {
  const base = {
    locale: 'en' as const,
    ingredients: [{ id: 'ing-1', name: 'Chicken breast' }],
  };

  it('lists the existing tools and asks to reuse their exact names', () => {
    const prompt = buildRecipeFromIngredientsPrompt({
      ...base,
      toolNames: ['Chef knife', 'Meal prep containers'],
    });
    expect(prompt).toContain('- "Chef knife"');
    expect(prompt).toContain('- "Meal prep containers"');
    expect(prompt).toContain('reuse its exact name verbatim');
    expect(prompt).toContain('only when nothing equivalent exists');
  });

  it('omits the tool section without existing tools', () => {
    expect(buildRecipeFromIngredientsPrompt(base)).not.toContain(
      'Existing tools',
    );
  });
});

describe('ingredient macros prompt contract', () => {
  it('requires a category from the fixed list', () => {
    const categories = [
      'protein',
      'carb',
      'vegetable',
      'fruit',
      'fat',
      'other',
    ];
    expect(INGREDIENT_MACROS_JSON_SCHEMA.required).toContain('category');
    expect(INGREDIENT_MACROS_JSON_SCHEMA.properties.category).toEqual({
      type: 'string',
      enum: categories,
    });
    const prompt = buildIngredientMacrosPrompt({
      locale: 'es',
      name: 'Lentejas',
    });
    expect(prompt).toContain('"category"');
    expect(prompt).toContain(categories.join(', '));
  });
});
