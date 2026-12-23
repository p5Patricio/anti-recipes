import { z } from 'zod';
import { recipeKindSchema } from './entities';

export const aiLocaleSchema = z.enum(['en', 'es']);
export type AiLocale = z.infer<typeof aiLocaleSchema>;

export const INGREDIENT_CATEGORIES = [
  'protein',
  'carb',
  'vegetable',
  'fruit',
  'fat',
  'other',
] as const;

/** Most existing tool names a recipe request may carry. */
export const MAX_REQUEST_TOOL_NAMES = 200;

export const recipeDraftIngredientSchema = z
  .object({
    ingredientId: z.string().min(1),
    rawGrams: z.number().finite().positive(),
  })
  .strict();

export type RecipeDraftIngredient = z.infer<typeof recipeDraftIngredientSchema>;

/** Largest cooked/raw yield factor the recipe editor accepts. */
export const MAX_RECIPE_YIELD_FACTOR = 3;

export const recipeDraftStepSchema = z
  .object({
    technique: z.string().trim().min(1),
    tempC: z.number().int().nullable(),
    minutes: z.number().int().nonnegative().nullable(),
  })
  .strict();

export type RecipeDraftStep = z.infer<typeof recipeDraftStepSchema>;

export const recipeDraftSchema = z
  .object({
    name: z.string().trim().min(1),
    kind: recipeKindSchema,
    servings: z.number().int().min(1),
    ingredients: z.array(recipeDraftIngredientSchema).min(1),
    expectedYieldFactor: z
      .number()
      .finite()
      .positive()
      .max(MAX_RECIPE_YIELD_FACTOR),
    steps: z.array(recipeDraftStepSchema).min(1),
    toolNames: z.array(z.string().trim().min(1)),
  })
  .strict();

export type RecipeDraft = z.infer<typeof recipeDraftSchema>;

export const ingredientMacrosSchema = z
  .object({
    kcal: z.number().finite().min(0).max(900),
    protein: z.number().finite().min(0).max(100),
    fat: z.number().finite().min(0).max(100),
    fiber: z.number().finite().min(0).max(100),
    /** Optional so answers from an older server still validate. */
    category: z.enum(INGREDIENT_CATEGORIES).optional(),
  })
  .strict()
  .superRefine((macros, ctx) => {
    if (macros.protein + macros.fat + macros.fiber > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'protein + fat + fiber must not exceed 100 g per 100 g',
      });
    }
  });

export type IngredientMacros = z.infer<typeof ingredientMacrosSchema>;

export const recipeFromIngredientsRequestSchema = z
  .object({
    locale: aiLocaleSchema,
    ingredients: z
      .array(
        z
          .object({
            id: z.string().min(1),
            name: z.string().trim().min(1),
          })
          .strict(),
      )
      .min(1),
    toolNames: z
      .array(z.string().trim().min(1))
      .max(MAX_REQUEST_TOOL_NAMES)
      .optional(),
  })
  .strict();

export type RecipeFromIngredientsRequest = z.infer<
  typeof recipeFromIngredientsRequestSchema
>;

export const ingredientMacrosRequestSchema = z
  .object({
    locale: aiLocaleSchema,
    name: z.string().trim().min(1),
  })
  .strict();

export type IngredientMacrosRequest = z.infer<
  typeof ingredientMacrosRequestSchema
>;
