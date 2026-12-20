import { asc } from 'drizzle-orm';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  ENTITY_NAMES,
  ENTITY_SCHEMAS,
  mergeRows,
  type BackupTables,
  type BackupV3,
  type EntityName,
  type EntityRow,
  type EntityRowMap,
} from '@anti-recipes/shared';
import type { AppDb } from './client';
import { softDelete, write, type WriteInput } from './outbox';
import { ENTITY_TABLES } from './schema';

/**
 * Exports every table (including soft-deleted tombstones) as a BackupV3 document.
 */
export function exportBackup(db: AppDb, now: Date = new Date()): BackupV3 {
  const tables = {} as BackupTables;

  for (const entity of ENTITY_NAMES) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Per-table union lookup.
    const table = ENTITY_TABLES[entity] as any;
    const rows = db.select().from(table).orderBy(asc(table.id)).all() as EntityRow[];
    (tables as Record<string, EntityRow[]>)[entity] = rows;
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    tables,
  };
}

function naturalKey(entity: EntityName, row: EntityRow): string | null {
  switch (entity) {
    case 'dayTypeTargets':
      return (row as EntityRowMap['dayTypeTargets']).dayType;
    case 'weekSchedule':
      return String((row as EntityRowMap['weekSchedule']).weekday);
    case 'ingredients':
      return (row as EntityRowMap['ingredients']).name;
    case 'tools':
      return (row as EntityRowMap['tools']).name;
    case 'recipeIngredients': {
      const r = row as EntityRowMap['recipeIngredients'];
      return `${r.recipeId}\0${r.ingredientId}`;
    }
    case 'recipeTools': {
      const r = row as EntityRowMap['recipeTools'];
      return `${r.recipeId}\0${r.toolId}`;
    }
    case 'mealLogs': {
      const r = row as EntityRowMap['mealLogs'];
      return `${r.date}\0${r.slot}`;
    }
    case 'dayLogs':
      return (row as EntityRowMap['dayLogs']).date;
    case 'appSettings':
      return (row as EntityRowMap['appSettings']).key;
    default:
      return null;
  }
}

/**
 * Validates and merges a BackupV3 document into the local database in a single
 * transaction using last-write-wins (`mergeRows`).
 *
 * Newer local rows and tombstones are never overwritten by older incoming data.
 * Every write flows through [write] / [softDelete].
 */
export function importBackup(
  db: AppDb,
  backup: BackupV3,
): { applied: number } {
  // Validate every incoming row before opening the write transaction.
  const validated = {} as BackupTables;
  for (const entity of ENTITY_NAMES) {
    const schema = ENTITY_SCHEMAS[entity];
    const rows = backup.tables[entity];
    const parsedRows: EntityRow[] = [];
    for (let i = 0; i < rows.length; i += 1) {
      const res = schema.safeParse(rows[i]);
      if (!res.success) {
        throw new Error(
          `Invalid row in ${entity}[${i}]: ${res.error.issues[0]?.message ?? 'schema error'}`,
        );
      }
      parsedRows.push(res.data);
    }
    (validated as Record<string, EntityRow[]>)[entity] = parsedRows;
  }

  let applied = 0;

  db.transaction((tx) => {
    for (const entity of ENTITY_NAMES) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Per-table union lookup.
      const table = ENTITY_TABLES[entity] as any;
      const localRows = tx.select().from(table).all() as EntityRow[];
      const incomingRows = validated[entity];
      const { upserts } = mergeRows(localRows, incomingRows);

      const activeByNaturalKey = new Map<string, EntityRow>();
      for (const local of localRows) {
        if (local.deletedAt !== null) continue;
        const nk = naturalKey(entity, local);
        if (nk !== null) activeByNaturalKey.set(nk, local);
      }

      for (const row of upserts) {
        const nk = row.deletedAt === null ? naturalKey(entity, row) : null;
        if (nk !== null) {
          const conflicting = activeByNaturalKey.get(nk);
          if (conflicting && conflicting.id !== row.id) {
            if (row.updatedAt > conflicting.updatedAt) {
              softDelete(tx, entity, conflicting.id, { updatedAt: row.updatedAt });
              activeByNaturalKey.delete(nk);
            } else {
              continue;
            }
          }
        }

        write(tx, entity, row as WriteInput<typeof entity>, {
          updatedAt: row.updatedAt,
        });
        if (nk !== null) {
          activeByNaturalKey.set(nk, row);
        }
        applied += 1;
      }
    }
  });

  return { applied };
}
