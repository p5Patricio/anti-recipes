import { and, asc, eq, isNull } from 'drizzle-orm';
import {
  newId,
  nutrientsFromPer100g,
  sumNutrients,
  type EntityRowMap,
  type Nutrients,
  type RecipeKind,
} from '@anti-recipes/shared';
import type { AppDb } from '../client';
import { softDelete, write } from '../outbox';
import {
  batchItems,
  ingredients,
  mealComponents,
  recipeIngredients,
  recipeSteps,
  recipeTools,
  recipes,
  tools,
} from '../schema';
import { ingredientPer100g } from './batchNutrition';

export type IngredientRow = EntityRowMap['ingredients'];
export type ToolRow = EntityRowMap['tools'];
export type RecipeRow = EntityRowMap['recipes'];
export type RecipeStepRow = EntityRowMap['recipeSteps'];

export interface IngredientInput {
  readonly id?: string;
  readonly name: string;
  readonly category: string;
  readonly isFruit?: boolean;
  readonly isVegetable?: boolean;
  readonly servingG?: number | null;
  readonly kcal100: number;
  readonly protein100: number;
  readonly fat100: number;
  readonly carbs100: number;
  readonly fiber100: number;
}

export interface ToolInput {
  readonly id?: string;
  readonly name: string;
  readonly imagePath?: string | null;
}

export interface RecipeIngredientDraft {
  readonly ingredientId: string;
  readonly rawG: number;
}

export interface RecipeStepDraft {
  readonly technique: string;
  readonly tempC?: number | null;
  readonly minutes?: number | null;
  readonly toolId?: string | null;
}

/** Everything needed to create (`id` omitted) or replace a recipe atomically. */
export interface RecipeSaveDraft {
  readonly id?: string;
  readonly name: string;
  readonly kind: RecipeKind;
  readonly expectedYieldFactor?: number;
  readonly notes?: string | null;
  readonly imagePath?: string | null;
  readonly ingredients?: readonly RecipeIngredientDraft[];
  readonly steps?: readonly RecipeStepDraft[];
  readonly toolIds?: readonly string[];
}

/** One raw ingredient line with its ingredient's nutrients per 100 g. */
export interface RecipeLine {
  readonly recipeId: string;
  readonly per100: Nutrients;
  readonly rawG: number;
  readonly ingredientId: string;
  readonly ingredientName: string;
  readonly category: string;
  readonly servingG: number | null;
}

export interface RecipeDetail {
  readonly recipe: RecipeRow;
  readonly ingredients: ReadonlyArray<{
    readonly ingredient: IngredientRow;
    readonly rawG: number;
  }>;
  readonly steps: readonly RecipeStepRow[];
  readonly tools: readonly ToolRow[];
}

// Ingredients

export function listIngredients(db: AppDb): IngredientRow[] {
  return db
    .select()
    .from(ingredients)
    .where(isNull(ingredients.deletedAt))
    .orderBy(asc(ingredients.name))
    .all();
}

export function saveIngredient(
  db: AppDb,
  input: IngredientInput,
  now?: number,
): string {
  const ts = now ?? Date.now();
  const id = input.id ?? newId(ts);
  write(
    db,
    'ingredients',
    {
      id,
      name: input.name,
      category: input.category,
      isFruit: input.isFruit ?? false,
      isVegetable: input.isVegetable ?? false,
      servingG: input.servingG ?? null,
      kcal100: input.kcal100,
      protein100: input.protein100,
      fat100: input.fat100,
      carbs100: input.carbs100,
      fiber100: input.fiber100,
      deletedAt: null,
    },
    { updatedAt: ts },
  );
  return id;
}

/** Whether an active recipe line or active logged meal uses the ingredient. */
export function isIngredientInUse(db: AppDb, id: string): boolean {
  const inRecipe = db
    .select({ id: recipeIngredients.id })
    .from(recipeIngredients)
    .where(
      and(
        eq(recipeIngredients.ingredientId, id),
        isNull(recipeIngredients.deletedAt),
      ),
    )
    .limit(1)
    .get();
  if (inRecipe) return true;

  const inMeal = db
    .select({ id: mealComponents.id })
    .from(mealComponents)
    .where(
      and(
        eq(mealComponents.ingredientId, id),
        isNull(mealComponents.deletedAt),
      ),
    )
    .limit(1)
    .get();
  return inMeal !== undefined;
}

/** Throws if a recipe or meal still references the ingredient; otherwise soft-deletes it. */
export function deleteIngredient(
  db: AppDb,
  id: string,
  now?: number,
): boolean {
  return db.transaction((tx) => {
    if (isIngredientInUse(tx, id)) {
      throw new Error(
        `Ingredient ${id} is referenced by an active recipe or meal`,
      );
    }
    return softDelete(tx, 'ingredients', id, { updatedAt: now ?? Date.now() });
  });
}

// Tools

export function listTools(db: AppDb): ToolRow[] {
  return db
    .select()
    .from(tools)
    .where(isNull(tools.deletedAt))
    .orderBy(asc(tools.name))
    .all();
}

export function addTool(
  db: AppDb,
  name: string,
  imagePath: string | null = null,
  now?: number,
): string {
  return saveTool(db, { name, imagePath }, now);
}

export function saveTool(db: AppDb, input: ToolInput, now?: number): string {
  const ts = now ?? Date.now();
  const id = input.id ?? newId(ts);
  write(
    db,
    'tools',
    {
      id,
      name: input.name,
      imagePath: input.imagePath ?? null,
      deletedAt: null,
    },
    { updatedAt: ts },
  );
  return id;
}

/**
 * Soft-deletes a tool, soft-deletes its `recipeTools` links and clears `toolId`
 * on active `recipeSteps` that referenced it (matching Flutter FK semantics).
 */
export function deleteTool(db: AppDb, id: string, now?: number): boolean {
  const ts = now ?? Date.now();
  return db.transaction((tx) => {
    const links = tx
      .select()
      .from(recipeTools)
      .where(and(eq(recipeTools.toolId, id), isNull(recipeTools.deletedAt)))
      .all();
    for (const link of links) {
      softDelete(tx, 'recipeTools', link.id, { updatedAt: ts });
    }

    const steps = tx
      .select()
      .from(recipeSteps)
      .where(and(eq(recipeSteps.toolId, id), isNull(recipeSteps.deletedAt)))
      .all();
    for (const step of steps) {
      write(tx, 'recipeSteps', { ...step, toolId: null }, { updatedAt: ts });
    }

    return softDelete(tx, 'tools', id, { updatedAt: ts });
  });
}

// Recipes

export function listRecipes(db: AppDb): RecipeRow[] {
  return db
    .select()
    .from(recipes)
    .where(isNull(recipes.deletedAt))
    .orderBy(asc(recipes.name))
    .all();
}

/** Inserts or replaces a recipe and all of its children atomically. */
export function saveRecipe(
  db: AppDb,
  draft: RecipeSaveDraft,
  now?: number,
): string {
  const ts = now ?? Date.now();
  return db.transaction((tx) => {
    let id: string;
    let createdAt: string;

    if (!draft.id) {
      id = newId(ts);
      createdAt = new Date(ts).toISOString();
    } else {
      id = draft.id;
      const existing = tx
        .select()
        .from(recipes)
        .where(eq(recipes.id, id))
        .get();
      createdAt = existing?.createdAt ?? new Date(ts).toISOString();

      const oldIngredients = tx
        .select()
        .from(recipeIngredients)
        .where(
          and(
            eq(recipeIngredients.recipeId, id),
            isNull(recipeIngredients.deletedAt),
          ),
        )
        .all();
      for (const row of oldIngredients) {
        softDelete(tx, 'recipeIngredients', row.id, { updatedAt: ts });
      }

      const oldSteps = tx
        .select()
        .from(recipeSteps)
        .where(
          and(eq(recipeSteps.recipeId, id), isNull(recipeSteps.deletedAt)),
        )
        .all();
      for (const row of oldSteps) {
        softDelete(tx, 'recipeSteps', row.id, { updatedAt: ts });
      }

      const oldTools = tx
        .select()
        .from(recipeTools)
        .where(
          and(eq(recipeTools.recipeId, id), isNull(recipeTools.deletedAt)),
        )
        .all();
      for (const row of oldTools) {
        softDelete(tx, 'recipeTools', row.id, { updatedAt: ts });
      }
    }

    write(
      tx,
      'recipes',
      {
        id,
        name: draft.name,
        kind: draft.kind,
        expectedYieldFactor: draft.expectedYieldFactor ?? 1.0,
        notes: draft.notes ?? null,
        imagePath: draft.imagePath ?? null,
        createdAt,
        deletedAt: null,
      },
      { updatedAt: ts },
    );

    for (const line of draft.ingredients ?? []) {
      write(
        tx,
        'recipeIngredients',
        {
          id: newId(ts),
          recipeId: id,
          ingredientId: line.ingredientId,
          rawG: line.rawG,
          deletedAt: null,
        },
        { updatedAt: ts },
      );
    }

    const stepsList = draft.steps ?? [];
    for (let idx = 0; idx < stepsList.length; idx += 1) {
      const s = stepsList[idx];
      write(
        tx,
        'recipeSteps',
        {
          id: newId(ts),
          recipeId: id,
          position: idx + 1,
          technique: s.technique,
          tempC: s.tempC ?? null,
          minutes: s.minutes ?? null,
          toolId: s.toolId ?? null,
          deletedAt: null,
        },
        { updatedAt: ts },
      );
    }

    for (const toolId of new Set(draft.toolIds ?? [])) {
      write(
        tx,
        'recipeTools',
        {
          id: newId(ts),
          recipeId: id,
          toolId,
          deletedAt: null,
        },
        { updatedAt: ts },
      );
    }

    return id;
  });
}

/** Updates only the expected cooked/raw ratio (e.g. after measuring a batch). */
export function updateExpectedYield(
  db: AppDb,
  recipeId: string,
  factor: number,
  now?: number,
): boolean {
  const ts = now ?? Date.now();
  return db.transaction((tx) => {
    const existing = tx
      .select()
      .from(recipes)
      .where(and(eq(recipes.id, recipeId), isNull(recipes.deletedAt)))
      .get();
    if (!existing) return false;
    write(
      tx,
      'recipes',
      { ...existing, expectedYieldFactor: factor },
      { updatedAt: ts },
    );
    return true;
  });
}

/** Whether an active batch item references the recipe. */
export function isRecipeInUse(db: AppDb, id: string): boolean {
  const row = db
    .select({ id: batchItems.id })
    .from(batchItems)
    .where(and(eq(batchItems.recipeId, id), isNull(batchItems.deletedAt)))
    .limit(1)
    .get();
  return row !== undefined;
}

/** Throws if a cooked batch still references the recipe; otherwise soft-deletes it and its children. */
export function deleteRecipe(db: AppDb, id: string, now?: number): boolean {
  const ts = now ?? Date.now();
  return db.transaction((tx) => {
    if (isRecipeInUse(tx, id)) {
      throw new Error(`Recipe ${id} is referenced by an active batch item`);
    }

    for (const row of tx
      .select()
      .from(recipeIngredients)
      .where(
        and(
          eq(recipeIngredients.recipeId, id),
          isNull(recipeIngredients.deletedAt),
        ),
      )
      .all()) {
      softDelete(tx, 'recipeIngredients', row.id, { updatedAt: ts });
    }
    for (const row of tx
      .select()
      .from(recipeSteps)
      .where(and(eq(recipeSteps.recipeId, id), isNull(recipeSteps.deletedAt)))
      .all()) {
      softDelete(tx, 'recipeSteps', row.id, { updatedAt: ts });
    }
    for (const row of tx
      .select()
      .from(recipeTools)
      .where(and(eq(recipeTools.recipeId, id), isNull(recipeTools.deletedAt)))
      .all()) {
      softDelete(tx, 'recipeTools', row.id, { updatedAt: ts });
    }

    return softDelete(tx, 'recipes', id, { updatedAt: ts });
  });
}

/** Every active ingredient line of every active recipe, for list-level macro summaries. */
export function listRecipeLines(db: AppDb): RecipeLine[] {
  const rows = db
    .select({
      recipeId: recipeIngredients.recipeId,
      rawG: recipeIngredients.rawG,
      ingredient: ingredients,
    })
    .from(recipeIngredients)
    .innerJoin(
      recipes,
      and(eq(recipes.id, recipeIngredients.recipeId), isNull(recipes.deletedAt)),
    )
    .innerJoin(
      ingredients,
      and(
        eq(ingredients.id, recipeIngredients.ingredientId),
        isNull(ingredients.deletedAt),
      ),
    )
    .where(isNull(recipeIngredients.deletedAt))
    .all();

  return rows.map((r) => ({
    recipeId: r.recipeId,
    per100: ingredientPer100g(r.ingredient),
    rawG: r.rawG,
    ingredientId: r.ingredient.id,
    ingredientName: r.ingredient.name,
    category: r.ingredient.category,
    servingG: r.ingredient.servingG,
  }));
}

export function getRecipeDetail(db: AppDb, id: string): RecipeDetail | null {
  const recipe = db
    .select()
    .from(recipes)
    .where(and(eq(recipes.id, id), isNull(recipes.deletedAt)))
    .get();
  if (!recipe) return null;

  const lineRows = db
    .select({
      ingredient: ingredients,
      rawG: recipeIngredients.rawG,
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
        eq(recipeIngredients.recipeId, id),
        isNull(recipeIngredients.deletedAt),
      ),
    )
    .all();

  const steps = db
    .select()
    .from(recipeSteps)
    .where(and(eq(recipeSteps.recipeId, id), isNull(recipeSteps.deletedAt)))
    .orderBy(asc(recipeSteps.position))
    .all();

  const toolRows = db
    .select({ tool: tools })
    .from(tools)
    .innerJoin(
      recipeTools,
      and(
        eq(recipeTools.toolId, tools.id),
        eq(recipeTools.recipeId, id),
        isNull(recipeTools.deletedAt),
      ),
    )
    .where(isNull(tools.deletedAt))
    .orderBy(asc(tools.name))
    .all();

  return {
    recipe,
    ingredients: lineRows,
    steps,
    tools: toolRows.map((r) => r.tool),
  };
}

/** Total nutrients of the recipe as written (raw weights). */
export function recipeNutrients(db: AppDb, recipeId: string): Nutrients {
  const lineRows = db
    .select({
      ingredient: ingredients,
      rawG: recipeIngredients.rawG,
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
        eq(recipeIngredients.recipeId, recipeId),
        isNull(recipeIngredients.deletedAt),
      ),
    )
    .all();

  return sumNutrients(
    lineRows.map((l) =>
      nutrientsFromPer100g(ingredientPer100g(l.ingredient), l.rawG),
    ),
  );
}
