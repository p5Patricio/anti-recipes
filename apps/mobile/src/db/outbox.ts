import { and, asc, eq, inArray, lte } from 'drizzle-orm';
import {
  ENTITY_NAMES,
  type EntityName,
  type EntityRow,
  type EntityRowMap,
} from '@anti-recipes/shared';
import type { AppDb } from './client';
import { ENTITY_TABLES, outbox } from './schema';

export type WriteInput<E extends EntityName> = Omit<
  EntityRowMap[E],
  'updatedAt' | 'deletedAt'
> & {
  updatedAt?: number;
  deletedAt?: number | null;
};

export interface WriteOptions {
  /** Override timestamp (used by tests and backup restore); defaults to Date.now(). */
  readonly updatedAt?: number;
}

export interface OutboxBatch<E extends EntityName = EntityName> {
  readonly entity: E;
  readonly rows: EntityRow<E>[];
}

export interface OutboxClearEntry {
  readonly entity: EntityName;
  readonly id: string;
  readonly updatedAt?: number;
}

/**
 * Single write path for every entity table.
 *
 * Sets `updatedAt` (defaulting to `Date.now()`), upserts the row into its
 * table and upserts the corresponding `(entity, id, updated_at)` entry in
 * `outbox` inside the same transaction.
 */
export function write<E extends EntityName>(
  tx: AppDb,
  entity: E,
  row: WriteInput<E>,
  options?: WriteOptions,
): EntityRowMap[E] {
  const updatedAt = options?.updatedAt ?? Date.now();
  const record = {
    ...row,
    updatedAt,
    deletedAt: row.deletedAt ?? null,
  } as EntityRowMap[E];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle's generic SQLiteTable union requires erasing the per-table column map here while the public signature stays strictly typed by E.
  const table = ENTITY_TABLES[entity] as any;

  tx.transaction((inner) => {
    inner
      .insert(table)
      .values(record)
      .onConflictDoUpdate({
        target: table.id,
        set: record,
      })
      .run();

    inner
      .insert(outbox)
      .values({
        entity,
        id: record.id,
        updatedAt,
      })
      .onConflictDoUpdate({
        target: [outbox.entity, outbox.id],
        set: { updatedAt },
      })
      .run();
  });

  return record;
}

/**
 * Marks an existing row as soft-deleted by setting `deletedAt` and routing the
 * update through [write], keeping the outbox synchronized.
 *
 * Returns `false` if no row with [id] exists (or if it is already deleted).
 */
export function softDelete<E extends EntityName>(
  tx: AppDb,
  entity: E,
  id: string,
  options?: WriteOptions,
): boolean {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Per-table union lookup.
  const table = ENTITY_TABLES[entity] as any;
  const existing = tx
    .select()
    .from(table)
    .where(eq(table.id, id))
    .get() as EntityRowMap[E] | undefined;

  if (!existing || existing.deletedAt !== null) {
    return false;
  }

  const ts = options?.updatedAt ?? Date.now();
  write(
    tx,
    entity,
    {
      ...existing,
      deletedAt: ts,
    } as WriteInput<E>,
    { updatedAt: ts },
  );
  return true;
}

/**
 * Returns up to [limit] pending outbox rows grouped by entity in `ENTITY_NAMES`
 * (foreign-key) order, including tombstones so deletions sync to the backend.
 */
export function pendingOutbox(db: AppDb, limit: number): OutboxBatch[] {
  if (limit <= 0) return [];
  const batches: OutboxBatch[] = [];
  let remaining = limit;

  for (const entity of ENTITY_NAMES) {
    if (remaining <= 0) break;
    const entries = db
      .select()
      .from(outbox)
      .where(eq(outbox.entity, entity))
      .orderBy(asc(outbox.updatedAt), asc(outbox.id))
      .limit(remaining)
      .all();

    if (entries.length === 0) continue;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Per-table union lookup.
    const table = ENTITY_TABLES[entity] as any;
    const ids = entries.map((e) => e.id);
    const fetched = db
      .select()
      .from(table)
      .where(inArray(table.id, ids))
      .all() as EntityRow[];

    const byId = new Map(fetched.map((r) => [r.id, r]));
    const rows: EntityRow[] = [];
    for (const id of ids) {
      const row = byId.get(id);
      if (row) rows.push(row);
    }

    if (rows.length > 0) {
      batches.push({ entity, rows });
      remaining -= rows.length;
    }
  }

  return batches;
}

/**
 * Removes delivered entries from the outbox. When `updatedAt` is provided on an
 * entry, rows modified locally after that timestamp are preserved in the outbox.
 */
export function clearOutbox(
  db: AppDb,
  entries: readonly OutboxClearEntry[],
): void {
  if (entries.length === 0) return;
  db.transaction((tx) => {
    for (const entry of entries) {
      const condition =
        entry.updatedAt !== undefined
          ? and(
              eq(outbox.entity, entry.entity),
              eq(outbox.id, entry.id),
              lte(outbox.updatedAt, entry.updatedAt),
            )
          : and(eq(outbox.entity, entry.entity), eq(outbox.id, entry.id));

      tx.delete(outbox).where(condition).run();
    }
  });
}
