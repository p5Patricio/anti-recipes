import {
  INGREDIENT_CATEGORIES,
  MAX_RECIPE_YIELD_FACTOR,
  RECIPE_KINDS,
  type IngredientMacrosRequest,
  type RecipeFromIngredientsRequest,
} from '@anti-recipes/shared';

export const RECIPE_DRAFT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'name',
    'kind',
    'servings',
    'ingredients',
    'expectedYieldFactor',
    'steps',
    'toolNames',
  ],
  properties: {
    name: { type: 'string', minLength: 1 },
    kind: { type: 'string', enum: [...RECIPE_KINDS] },
    servings: { type: 'integer', minimum: 1 },
    ingredients: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['ingredientId', 'rawGrams'],
        properties: {
          ingredientId: { type: 'string', minLength: 1 },
          rawGrams: { type: 'number', exclusiveMinimum: 0 },
        },
      },
    },
    expectedYieldFactor: {
      type: 'number',
      exclusiveMinimum: 0,
      maximum: MAX_RECIPE_YIELD_FACTOR,
    },
    steps: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['technique', 'tempC', 'minutes'],
        properties: {
          technique: { type: 'string', minLength: 1 },
          tempC: { type: ['integer', 'null'] },
          minutes: { type: ['integer', 'null'], minimum: 0 },
        },
      },
    },
    toolNames: {
      type: 'array',
      items: { type: 'string', minLength: 1 },
    },
  },
} as const;

export const INGREDIENT_MACROS_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['kcal', 'protein', 'fat', 'fiber', 'category'],
  properties: {
    kcal: { type: 'number', minimum: 0, maximum: 900 },
    protein: { type: 'number', minimum: 0, maximum: 100 },
    fat: { type: 'number', minimum: 0, maximum: 100 },
    fiber: { type: 'number', minimum: 0, maximum: 100 },
    category: { type: 'string', enum: [...INGREDIENT_CATEGORIES] },
  },
} as const;

function languageInstruction(locale: 'en' | 'es'): string {
  return locale === 'es'
    ? 'Respond in neutral Latin American Spanish.'
    : 'Respond in clear English.';
}

function existingToolLines(toolNames: readonly string[]): string[] {
  if (toolNames.length === 0) return [];
  return [
    'For "toolNames": when an existing tool below is equivalent to a tool you need, reuse its exact name verbatim (do not translate or rephrase it). Add a new name only when nothing equivalent exists.',
    'Existing tools:',
    ...toolNames.map((name) => `- "${name}"`),
  ];
}

export function buildRecipeFromIngredientsPrompt(
  input: RecipeFromIngredientsRequest,
): string {
  const ingredientLines = input.ingredients
    .map((item) => `- id: "${item.id}", name: "${item.name}"`)
    .join('\n');

  return [
    'Create one practical batch-cooking recipe draft using ONLY ingredients from the list below.',
    languageInstruction(input.locale),
    `Choose "kind" from: ${RECIPE_KINDS.join(', ')}.`,
    'Every item in "ingredients" MUST use an exact "id" from the list as "ingredientId" and a positive raw weight in grams ("rawGrams").',
    'Never invent ingredient ids that are not listed below.',
    `Set "expectedYieldFactor" to the expected cooked weight divided by the total raw weight (meat shrinks to about 0.75, rice and pasta absorb water to about 2.5), between 0 and ${MAX_RECIPE_YIELD_FACTOR}.`,
    'For each step, put the instruction in "technique", the cooking temperature in whole degrees Celsius in "tempC", and the duration in whole minutes in "minutes"; use null when a step has no temperature or no duration.',
    'Available ingredients:',
    ingredientLines,
    ...existingToolLines(input.toolNames ?? []),
  ].join('\n');
}

export function buildIngredientMacrosPrompt(
  input: IngredientMacrosRequest,
): string {
  return [
    'Estimate standard raw nutrition values per 100 grams for the following food ingredient.',
    languageInstruction(input.locale),
    'Return kcal, protein (g), fat (g), and fiber (g) per 100 g.',
    `Set "category" to the best match from: ${INGREDIENT_CATEGORIES.join(', ')}.`,
    'All values must be >= 0, kcal <= 900, and protein + fat + fiber <= 100.',
    `Ingredient: "${input.name}"`,
  ].join('\n');
}
