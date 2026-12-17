import type { EntityName } from '@anti-recipes/shared';
import {
  clearOutbox,
  pendingOutbox,
  type AppDb,
  type OutboxClearEntry,
} from '../db';
import type { CloudApi, CloudConnectionError } from './api';

export const SYNC_BATCH_SIZE = 200;

export interface SyncProgress {
  readonly entity: EntityName;
  readonly batchIndex: number;
  readonly pushedSoFar: number;
}

export type SyncResult =
  | { readonly pushed: number }
  | { readonly error: CloudConnectionError };

/**
 * Pushes every pending local outbox entry to the backend in batches of
 * [batchSize] rows per entity in `ENTITY_NAMES` (foreign-key) order.
 *
 * Clears each batch from the outbox only after a 2xx response and stops at the
 * first failure so undelivered batches remain intact for a safe retry.
 */
export async function syncNow(
  db: AppDb,
  api: CloudApi,
  onProgress?: (progress: SyncProgress) => void,
  batchSize: number = SYNC_BATCH_SIZE,
): Promise<SyncResult> {
  const initialBatches = pendingOutbox(db, batchSize);
  if (initialBatches.length === 0) {
    const conn = await api.checkConnection();
    if (!conn.ok) {
      return { error: conn.error };
    }
    return { pushed: 0 };
  }

  let pushed = 0;
  let batchIndex = 0;
  let batches = initialBatches;

  while (batches.length > 0) {
    for (const batch of batches) {
      const res = await api.pushBatch(batch.entity, batch.rows);
      if (!res.ok) {
        return { error: res.error };
      }

      const clearEntries: OutboxClearEntry[] = batch.rows.map((row) => ({
        entity: batch.entity,
        id: row.id,
        updatedAt: row.updatedAt,
      }));
      clearOutbox(db, clearEntries);

      pushed += batch.rows.length;
      batchIndex += 1;
      onProgress?.({
        entity: batch.entity,
        batchIndex,
        pushedSoFar: pushed,
      });
    }

    batches = pendingOutbox(db, batchSize);
  }

  return { pushed };
}
