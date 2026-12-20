/** Role of a recipe inside the modular batch-cooking system. */
export const RECIPE_KINDS = [
  'proteinBase',
  'carbBase',
  'sauce',
  'vegetable',
  'complete',
] as const;

export type RecipeKind = (typeof RECIPE_KINDS)[number];
