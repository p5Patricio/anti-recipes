import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import {
  ZERO_NUTRIENTS,
  newId,
  nutrientsFromPer100g,
  scaleNutrients,
  sumNutrients,
  type DayType,
  type IsoDateString,
  type Nutrients,
} from '@anti-recipes/shared';
import type { AppDb } from '../client';
import { softDelete, write } from '../outbox';
import {
  batchItems,
  dayLogs,
  hydrationLogs,
  ingredients,
  mealComponents,
  mealLogs,
  recipes,
} from '../schema';
import {
  ingredientPer100g,
  nutrientsPerCookedGramByBatchItem,
} from './batchNutrition';

/** Exactly one of `batchItemId` / `ingredientId` must be set. */
export interface MealComponentDraft {
  readonly batchItemId?: string | null;
  readonly ingredientId?: string | null;
  readonly grams: number;
}

export interface UpsertMealInput {
  readonly date: IsoDateString;
  readonly slot: number;
  readonly dayType: DayType;
  readonly components: readonly MealComponentDraft[];
}

export interface MealComponentView {
  readonly id: string;
  readonly batchItemId: string | null;
  readonly ingredientId: string | null;
  readonly label: string;
  readonly grams: number;
  readonly nutrients: Nutrients;
}

export interface MealView {
  readonly id: string;
  readonly date: IsoDateString;
  readonly slot: number;
  readonly dayType: DayType;
  readonly components: readonly MealComponentView[];
  readonly nutrients: Nutrients;
}

export interface DayServings {
  readonly fruit: number;
  readonly veg: number;
}

/** Creates the meal for `(date, slot)` or replaces its components atomically. */
export function upsertMeal(
  db: AppDb,
  input: UpsertMealInput,
  now?: number,
): string {
  const ts = now ?? Date.now();
  return db.transaction((tx) => {
    const existing = tx
      .select()
      .from(mealLogs)
      .where(
        and(
          eq(mealLogs.date, input.date),
          eq(mealLogs.slot, input.slot),
          isNull(mealLogs.deletedAt),
        ),
      )
      .get();

    const mealId = existing?.id ?? newId(ts);

    write(
      tx,
      'mealLogs',
      {
        id: mealId,
        date: input.date,
        slot: input.slot,
        dayType: input.dayType,
        deletedAt: null,
      },
      { updatedAt: ts },
    );

    if (existing) {
      const oldComponents = tx
        .select()
        .from(mealComponents)
        .where(
          and(
            eq(mealComponents.mealLogId, mealId),
            isNull(mealComponents.deletedAt),
          ),
        )
        .all();
      for (const comp of oldComponents) {
        softDelete(tx, 'mealComponents', comp.id, { updatedAt: ts });
      }
    }

    for (const c of input.components) {
      write(
        tx,
        'mealComponents',
        {
          id: newId(ts),
          mealLogId: mealId,
          batchItemId: c.batchItemId ?? null,
          ingredientId: c.ingredientId ?? null,
          grams: c.grams,
          deletedAt: null,
        },
        { updatedAt: ts },
      );
    }

    return mealId;
  });
}

/** Soft-deletes the meal for `(date, slot)` and its components. */
export function deleteMeal(
  db: AppDb,
  date: IsoDateString,
  slot: number,
  now?: number,
): boolean {
  const ts = now ?? Date.now();
  return db.transaction((tx) => {
    const existing = tx
      .select()
      .from(mealLogs)
      .where(
        and(
          eq(mealLogs.date, date),
          eq(mealLogs.slot, slot),
          isNull(mealLogs.deletedAt),
        ),
      )
      .get();
    if (!existing) return false;

    const components = tx
      .select()
      .from(mealComponents)
      .where(
        and(
          eq(mealComponents.mealLogId, existing.id),
          isNull(mealComponents.deletedAt),
        ),
      )
      .all();
    for (const comp of components) {
      softDelete(tx, 'mealComponents', comp.id, { updatedAt: ts });
    }

    return softDelete(tx, 'mealLogs', existing.id, { updatedAt: ts });
  });
}

export function loadDay(db: AppDb, date: IsoDateString): MealView[] {
  const meals = db
    .select()
    .from(mealLogs)
    .where(and(eq(mealLogs.date, date), isNull(mealLogs.deletedAt)))
    .orderBy(asc(mealLogs.slot))
    .all();

  if (meals.length === 0) return [];

  const mealIds = meals.map((m) => m.id);
  const components = db
    .select()
    .from(mealComponents)
    .where(
      and(
        inArray(mealComponents.mealLogId, mealIds),
        isNull(mealComponents.deletedAt),
      ),
    )
    .orderBy(asc(mealComponents.id))
    .all();

  const batchIds = Array.from(
    new Set(
      components
        .map((c) => c.batchItemId)
        .filter((id): id is string => id !== null),
    ),
  );
  const items =
    batchIds.length === 0
      ? []
      : db
          .select()
          .from(batchItems)
          .where(inArray(batchItems.id, batchIds))
          .all();

  const perGram = nutrientsPerCookedGramByBatchItem(db, items);
  const recipeIds = Array.from(new Set(items.map((i) => i.recipeId)));
  const recipeNameById = new Map<string, string>();
  if (recipeIds.length > 0) {
    for (const r of db
      .select({ id: recipes.id, name: recipes.name })
      .from(recipes)
      .where(inArray(recipes.id, recipeIds))
      .all()) {
      recipeNameById.set(r.id, r.name);
    }
  }
  const itemRecipeId = new Map(items.map((i) => [i.id, i.recipeId]));

  const ingredientIds = Array.from(
    new Set(
      components
        .map((c) => c.ingredientId)
        .filter((id): id is string => id !== null),
    ),
  );
  const foodById = new Map(
    ingredientIds.length === 0
      ? []
      : db
          .select()
          .from(ingredients)
          .where(inArray(ingredients.id, ingredientIds))
          .all()
          .map((i) => [i.id, i] as const),
  );

  const toView = (
    c: (typeof components)[number],
  ): MealComponentView => {
    if (c.batchItemId !== null) {
      const rId = itemRecipeId.get(c.batchItemId);
      const label = rId ? (recipeNameById.get(rId) ?? '') : '';
      const nutrients = scaleNutrients(
        perGram.get(c.batchItemId) ?? ZERO_NUTRIENTS,
        c.grams,
      );
      return {
        id: c.id,
        batchItemId: c.batchItemId,
        ingredientId: null,
        label,
        grams: c.grams,
        nutrients,
      };
    }

    const food = c.ingredientId ? foodById.get(c.ingredientId) : undefined;
    return {
      id: c.id,
      batchItemId: null,
      ingredientId: c.ingredientId,
      label: food?.name ?? '',
      grams: c.grams,
      nutrients: food
        ? nutrientsFromPer100g(ingredientPer100g(food), c.grams)
        : ZERO_NUTRIENTS,
    };
  };

  return meals.map((m) => {
    const compViews = components
      .filter((c) => c.mealLogId === m.id)
      .map(toView);
    return {
      id: m.id,
      date: m.date,
      slot: m.slot,
      dayType: m.dayType,
      components: compViews,
      nutrients: sumNutrients(compViews.map((c) => c.nutrients)),
    };
  });
}

export function addHydration(
  db: AppDb,
  date: IsoDateString,
  ml: number,
  loggedAt?: string,
  now?: number,
): string {
  const ts = now ?? Date.now();
  const id = newId(ts);
  write(
    db,
    'hydrationLogs',
    {
      id,
      date,
      ml,
      loggedAt: loggedAt ?? new Date(ts).toISOString(),
      deletedAt: null,
    },
    { updatedAt: ts },
  );
  return id;
}

export function loadHydrationMl(db: AppDb, date: IsoDateString): number {
  const row = db
    .select({
      total: sql<number>`coalesce(sum(${hydrationLogs.ml}), 0)`,
    })
    .from(hydrationLogs)
    .where(and(eq(hydrationLogs.date, date), isNull(hydrationLogs.deletedAt)))
    .get();
  return Number(row?.total) || 0;
}

/** Soft-deletes the most recent hydration entry of [date]; returns its ml or null. */
export function undoLastHydration(
  db: AppDb,
  date: IsoDateString,
  now?: number,
): number | null {
  const ts = now ?? Date.now();
  return db.transaction((tx) => {
    const last = tx
      .select()
      .from(hydrationLogs)
      .where(and(eq(hydrationLogs.date, date), isNull(hydrationLogs.deletedAt)))
      .orderBy(desc(hydrationLogs.id))
      .limit(1)
      .get();
    if (!last) return null;
    softDelete(tx, 'hydrationLogs', last.id, { updatedAt: ts });
    return last.ml;
  });
}

export function loadServings(db: AppDb, date: IsoDateString): DayServings {
  const row = db
    .select()
    .from(dayLogs)
    .where(and(eq(dayLogs.date, date), isNull(dayLogs.deletedAt)))
    .get();
  if (!row) return { fruit: 0, veg: 0 };
  return { fruit: row.fruitPortions, veg: row.vegPortions };
}

/**
 * Adds deltas to the day's fruit/veg portions, clamped to [0, 999], creating
 * the `dayLogs` row on first use.
 */
export function adjustServings(
  db: AppDb,
  date: IsoDateString,
  delta: { fruitDelta?: number; vegDelta?: number },
  now?: number,
): DayServings {
  const ts = now ?? Date.now();
  return db.transaction((tx) => {
    const existing = tx
      .select()
      .from(dayLogs)
      .where(and(eq(dayLogs.date, date), isNull(dayLogs.deletedAt)))
      .get();

    const clamp = (n: number) => Math.min(999, Math.max(0, n));
    const fruit = clamp((existing?.fruitPortions ?? 0) + (delta.fruitDelta ?? 0));
    const veg = clamp((existing?.vegPortions ?? 0) + (delta.vegDelta ?? 0));

    write(
      tx,
      'dayLogs',
      {
        id: existing?.id ?? newId(ts),
        date,
        fruitPortions: fruit,
        vegPortions: veg,
        deletedAt: null,
      },
      { updatedAt: ts },
    );

    return { fruit, veg };
  });
}
