import {
  recipeNutrition,
  type Nutrients,
  type RawIngredient,
  type RecipeKind,
  type RecipeNutritionResult,
} from '@anti-recipes/shared';
import type { TFunction } from 'i18next';
import type { RecipeLine, RecipeRow } from '../../db';

export const INGREDIENT_CATEGORIES = [
  'protein',
  'carb',
  'vegetable',
  'fruit',
  'fat',
  'other',
] as const;

export function recipeKindLabel(t: TFunction, kind: RecipeKind): string {
  switch (kind) {
    case 'proteinBase':
      return t('recipesKindProteinBase');
    case 'carbBase':
      return t('recipesKindCarbBase');
    case 'sauce':
      return t('recipesKindSauce');
    case 'vegetable':
      return t('recipesKindVegetable');
    case 'complete':
      return t('recipesKindComplete');
  }
}

export function ingredientCategoryLabel(t: TFunction, category: string): string {
  switch (category.toLowerCase()) {
    case 'protein':
      return t('recipesCategoryProtein');
    case 'carb':
      return t('recipesCategoryCarb');
    case 'vegetable':
      return t('recipesCategoryVegetable');
    case 'fruit':
      return t('recipesCategoryFruit');
    case 'fat':
      return t('recipesCategoryFat');
    case 'other':
      return t('recipesCategoryOther');
    default:
      return category;
  }
}

export function capitalize(s: string): string {
  return s.length === 0 ? s : s[0].toUpperCase() + s.slice(1);
}

export function macroLineText(t: TFunction, n: Nutrients): string {
  return t('recipesMacroLine', {
    kcal: Math.round(n.kcal),
    protein: Math.round(n.protein),
    fat: Math.round(n.fat),
    carbs: Math.round(n.carbs),
    fiber: Math.round(n.fiber),
  });
}

export interface RecipeSummaryItem {
  readonly recipe: RecipeRow;
  readonly nutrition: RecipeNutritionResult;
}

export function buildRecipeSummaries(
  allRecipes: readonly RecipeRow[],
  allLines: readonly RecipeLine[],
): RecipeSummaryItem[] {
  const byRecipe = new Map<string, RawIngredient[]>();
  for (const line of allLines) {
    const list = byRecipe.get(line.recipeId) ?? [];
    list.push({ per100: line.per100, rawGrams: line.rawG });
    byRecipe.set(line.recipeId, list);
  }
  return allRecipes.map((recipe) => ({
    recipe,
    nutrition: recipeNutrition(
      byRecipe.get(recipe.id) ?? [],
      recipe.expectedYieldFactor,
    ),
  }));
}
