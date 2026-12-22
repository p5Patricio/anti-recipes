import { describe, expect, it } from 'vitest';
import {
  RECIPE_DRAFT_JSON_SCHEMA,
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
