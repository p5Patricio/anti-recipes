import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import {
  ZERO_NUTRIENTS,
  newId,
  type IsoDateString,
  type Nutrients,
  type RecipeKind,
} from '@anti-recipes/shared';
import type { AppDb } from '../client';
import { softDelete, write } from '../outbox';
import {
  batchItems,
  batchSessions,
  mealComponents,
  mealLogs,
  recipes,
} from '../schema';
import { nutrientsPerCookedGramByBatchItem } from './batchNutrition';

export const LOW_STOCK_FRACTION = 0.15;

export interface BatchItemDraft {
  readonly recipeId: string;
  readonly rawTotalG: number;
  readonly cookedTotalG: number;
}

export interface CreateBatchInput {
  readonly cookedOn: IsoDateString;
  readonly coversFrom: IsoDateString;
  readonly coversTo: IsoDateString;
  readonly items: readonly BatchItemDraft[];
}

export interface StockItem {
  readonly batchItemId: string;
  readonly batchSessionId: string;
  readonly cookedOn: IsoDateString;
  readonly recipeId: string;
  readonly recipeName: string;
  readonly recipeKind: RecipeKind;
  readonly cookedTotalG: number;
  readonly consumedG: number;
  readonly remainingG: number;
  readonly remainingFraction: number;
  readonly isEmpty: boolean;
  readonly isLow: boolean;
  readonly nutrientsPerCookedGram: Nutrients;
}

export interface ConsumptionEntry {
  readonly mealLogId: string;
  readonly date: IsoDateString;
  readonly slot: number;
  readonly grams: number;
}

export function createBatch(
  db: AppDb,
  input: CreateBatchInput,
  now?: number,
): string {
  const ts = now ?? Date.now();
  return db.transaction((tx) => {
    const sessionId = newId(ts);
    write(
      tx,
      'batchSessions',
      {
        id: sessionId,
        cookedOn: input.cookedOn,
        coversFrom: input.coversFrom,
        coversTo: input.coversTo,
        deletedAt: null,
      },
      { updatedAt: ts },
    );

    for (const item of input.items) {
      write(
        tx,
        'batchItems',
        {
          id: newId(ts),
          batchSessionId: sessionId,
          recipeId: item.recipeId,
          rawTotalG: item.rawTotalG,
          cookedTotalG: item.cookedTotalG,
          deletedAt: null,
        },
        { updatedAt: ts },
      );
    }

    return sessionId;
  });
}

/**
 * Derives live stock per active batch item, newest batch first.
 * `consumedG` and `remainingG` are always computed from active meal components.
 */
export function loadStock(db: AppDb): StockItem[] {
  const rows = db
    .select({
      item: batchItems,
      session: batchSessions,
      recipe: recipes,
    })
    .from(batchItems)
    .innerJoin(
      batchSessions,
      and(
        eq(batchSessions.id, batchItems.batchSessionId),
        isNull(batchSessions.deletedAt),
      ),
    )
    .innerJoin(
      recipes,
      and(eq(recipes.id, batchItems.recipeId), isNull(recipes.deletedAt)),
    )
    .where(isNull(batchItems.deletedAt))
    .orderBy(desc(batchSessions.cookedOn), desc(batchItems.id))
    .all();

  const consumedRows = db
    .select({
      batchItemId: mealComponents.batchItemId,
      total: sql<number>`coalesce(sum(${mealComponents.grams}), 0)`,
    })
    .from(mealComponents)
    .innerJoin(
      mealLogs,
      and(
        eq(mealLogs.id, mealComponents.mealLogId),
        isNull(mealLogs.deletedAt),
      ),
    )
    .where(
      and(
        isNotNull(mealComponents.batchItemId),
        isNull(mealComponents.deletedAt),
      ),
    )
    .groupBy(mealComponents.batchItemId)
    .all();

  const consumedByItem = new Map<string, number>();
  for (const r of consumedRows) {
    if (r.batchItemId) {
      consumedByItem.set(r.batchItemId, Number(r.total) || 0);
    }
  }

  const perGram = nutrientsPerCookedGramByBatchItem(
    db,
    rows.map((r) => r.item),
  );

  return rows.map(({ item, session, recipe }) => {
    const consumedG = consumedByItem.get(item.id) ?? 0;
    const remainingG = item.cookedTotalG - consumedG;
    const rawFraction =
      item.cookedTotalG > 0 ? remainingG / item.cookedTotalG : 0;
    const remainingFraction = Math.min(1, Math.max(0, rawFraction));
    const isEmpty = remainingG <= 0;
    const isLow = !isEmpty && remainingFraction < LOW_STOCK_FRACTION;

    return {
      batchItemId: item.id,
      batchSessionId: session.id,
      cookedOn: session.cookedOn,
      recipeId: recipe.id,
      recipeName: recipe.name,
      recipeKind: recipe.kind,
      cookedTotalG: item.cookedTotalG,
      consumedG,
      remainingG,
      remainingFraction,
      isEmpty,
      isLow,
      nutrientsPerCookedGram: perGram.get(item.id) ?? ZERO_NUTRIENTS,
    };
  });
}

/** Active meals that consumed part of the batch item, newest first. */
export function loadConsumption(
  db: AppDb,
  batchItemId: string,
): ConsumptionEntry[] {
  const rows = db
    .select({
      mealLogId: mealLogs.id,
      date: mealLogs.date,
      slot: mealLogs.slot,
      grams: mealComponents.grams,
    })
    .from(mealComponents)
    .innerJoin(
      mealLogs,
      and(
        eq(mealLogs.id, mealComponents.mealLogId),
        isNull(mealLogs.deletedAt),
      ),
    )
    .where(
      and(
        eq(mealComponents.batchItemId, batchItemId),
        isNull(mealComponents.deletedAt),
      ),
    )
    .orderBy(desc(mealLogs.date), desc(mealLogs.slot))
    .all();

  return rows;
}

export function isBatchItemConsumed(db: AppDb, batchItemId: string): boolean {
  const row = db
    .select({ id: mealComponents.id })
    .from(mealComponents)
    .innerJoin(
      mealLogs,
      and(
        eq(mealLogs.id, mealComponents.mealLogId),
        isNull(mealLogs.deletedAt),
      ),
    )
    .where(
      and(
        eq(mealComponents.batchItemId, batchItemId),
        isNull(mealComponents.deletedAt),
      ),
    )
    .limit(1)
    .get();
  return row !== undefined;
}

/**
 * Soft-deletes a batch item that was never consumed; returns false (and changes
 * nothing) otherwise. A session left without active items is soft-deleted too.
 */
export function deleteBatchItemIfUnused(
  db: AppDb,
  batchItemId: string,
  now?: number,
): boolean {
  const ts = now ?? Date.now();
  return db.transaction((tx) => {
    if (isBatchItemConsumed(tx, batchItemId)) return false;

    const item = tx
      .select()
      .from(batchItems)
      .where(and(eq(batchItems.id, batchItemId), isNull(batchItems.deletedAt)))
      .get();
    if (!item) return false;

    softDelete(tx, 'batchItems', batchItemId, { updatedAt: ts });

    const remainingSibling = tx
      .select({ id: batchItems.id })
      .from(batchItems)
      .where(
        and(
          eq(batchItems.batchSessionId, item.batchSessionId),
          isNull(batchItems.deletedAt),
        ),
      )
      .limit(1)
      .get();

    if (!remainingSibling) {
      softDelete(tx, 'batchSessions', item.batchSessionId, { updatedAt: ts });
    }

    return true;
  });
}
