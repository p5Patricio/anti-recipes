export interface VersionedRow {
  readonly id: string;
  readonly updatedAt: number;
}

export interface MergeResult<T extends VersionedRow> {
  readonly upserts: T[];
}

/**
 * Computes which [incoming] rows should be upserted over [local] rows using
 * last-write-wins by [updatedAt].
 *
 * Incoming wins only when `incoming.updatedAt > local.updatedAt` or the id is
 * absent locally. Tombstones (rows with `deletedAt` set) are treated like any
 * other row so deletions travel both ways and older live rows never resurrect
 * newer tombstones.
 */
export function mergeRows<T extends VersionedRow>(
  local: readonly T[],
  incoming: readonly T[],
): MergeResult<T> {
  const localById = new Map<string, T>();
  for (const row of local) {
    localById.set(row.id, row);
  }

  const incomingById = new Map<string, T>();
  for (const row of incoming) {
    const prev = incomingById.get(row.id);
    if (!prev || row.updatedAt > prev.updatedAt) {
      incomingById.set(row.id, row);
    }
  }

  const upserts: T[] = [];
  for (const row of incomingById.values()) {
    const existing = localById.get(row.id);
    if (!existing || row.updatedAt > existing.updatedAt) {
      upserts.push(row);
    }
  }

  return { upserts };
}
