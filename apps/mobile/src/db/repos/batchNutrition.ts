import { and, eq, inArray, isNull } from 'drizzle-orm';
import {
  ZERO_NUTRIENTS,
  calculateYield,
  createNutrients,
  type EntityRowMap,
  type Nutrients,
  type RawIngredient,
} from '@anti-recipes/shared';
import type { AppDb } from '../client';
import { ingredients, recipeIngredients } from '../schema';

export function ingredientPer100g(
  row: Pick<
    EntityRowMap['ingredients'],
    'kcal100' | 'protein100' | 'fat100' | 'carbs100' | 'fiber100'
  >,
): Nutrients {
  return createNutrients({
    kcal: row.kcal100,
    protein: row.protein100,
    fat: row.fat100,
    carbs: row.carbs100,
    fiber: row.fiber100,
  });
}

/**
 * Computes nutrients per cooked gram for each batch item via `calculateYield`.
 *
 * The recipe's raw ingredient lines are scaled to the batch item's `rawTotalG`,
 * then spread over the measured `cookedTotalG`. Items whose recipe has no
 * active ingredients map to `ZERO_NUTRIENTS`.
 */
export function nutrientsPerCookedGramByBatchItem(
  db: AppDb,
  items: readonly EntityRowMap['batchItems'][],
): Map<string, Nutrients> {
  const result = new Map<string, Nutrients>();
  if (items.length === 0) return result;

  const recipeIds = Array.from(new Set(items.map((i) => i.recipeId)));
  const rows = db
    .select({
      recipeId: recipeIngredients.recipeId,
      rawG: recipeIngredients.rawG,
      kcal100: ingredients.kcal100,
      protein100: ingredients.protein100,
      fat100: ingredients.fat100,
      carbs100: ingredients.carbs100,
      fiber100: ingredients.fiber100,
    })
    .from(recipeIngredients)
    .innerJoin(
      ingredients,
      and(
        eq(ingredients.id, recipeIngredients.ingredientId),
        isNull(ingredients.deletedAt),
      ),
    )
    .where(
      and(
        inArray(recipeIngredients.recipeId, recipeIds),
        isNull(recipeIngredients.deletedAt),
      ),
    )
    .all();

  const byRecipe = new Map<
    string,
    Array<{ per100: Nutrients; rawG: number }>
  >();
  for (const r of rows) {
    const list = byRecipe.get(r.recipeId) ?? [];
    list.push({ per100: ingredientPer100g(r), rawG: r.rawG });
    byRecipe.set(r.recipeId, list);
  }

  for (const item of items) {
    const lines = byRecipe.get(item.recipeId) ?? [];
    const recipeRawG = lines.reduce((sum, l) => sum + l.rawG, 0);
    if (
      lines.length === 0 ||
      !(recipeRawG > 0) ||
      !(item.rawTotalG > 0) ||
      !(item.cookedTotalG > 0)
    ) {
      result.set(item.id, ZERO_NUTRIENTS);
      continue;
    }
    const scale = item.rawTotalG / recipeRawG;
    const rawInputs: RawIngredient[] = lines.map((l) => ({
      per100: l.per100,
      rawGrams: l.rawG * scale,
    }));
    result.set(
      item.id,
      calculateYield(rawInputs, item.cookedTotalG).nutrientsPerCookedGram,
    );
  }

  return result;
}
