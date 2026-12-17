import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  ENTITY_NAMES,
  type BackupTables,
  type BackupV3,
  type EntityName,
  type EntityRow,
} from '@anti-recipes/shared';
import { MongoClient, type AnyBulkWriteOperation, type Db } from 'mongodb';

interface StoredDocument {
  _id: string;
  id: string;
  updatedAt: number;
  deletedAt: number | null;
  [key: string]: unknown;
}

export interface MongoConnection {
  readonly client: MongoClient;
  readonly db: Db;
}

export async function connectMongo(
  uri: string,
  dbName?: string,
): Promise<MongoConnection> {
  const client = new MongoClient(uri);
  await client.connect();
  const db = dbName ? client.db(dbName) : client.db();
  return { client, db };
}

/**
 * Idempotently upserts entity rows using `_id = row.id`.
 *
 * A row is written only when no document with that `_id` exists yet or the
 * stored document has a strictly older `updatedAt`. Equal or newer documents
 * are left untouched without raising duplicate-key errors.
 */
export async function upsertEntityRows<E extends EntityName>(
  db: Db,
  entity: E,
  rows: readonly EntityRow<E>[],
): Promise<number> {
  if (rows.length === 0) return 0;

  const collection = db.collection<StoredDocument>(entity);
  const operations: AnyBulkWriteOperation<StoredDocument>[] = rows.map(
    (row) => {
      const doc: StoredDocument = {
        _id: row.id,
        ...(row as unknown as Record<string, unknown>),
        id: row.id,
        updatedAt: row.updatedAt,
        deletedAt: row.deletedAt,
      };
      return {
        updateOne: {
          filter: { _id: row.id },
          update: [
            {
              $replaceWith: {
                $cond: {
                  if: {
                    $or: [
                      { $eq: [{ $type: '$updatedAt' }, 'missing'] },
                      { $lt: ['$updatedAt', row.updatedAt] },
                    ],
                  },
                  then: { $literal: doc },
                  else: '$$ROOT',
                },
              },
            },
          ],
          upsert: true,
        },
      };
    },
  );

  await collection.bulkWrite(operations, { ordered: true });
  return rows.length;
}

/**
 * Exports every entity collection as a BackupV3 document, including tombstones.
 * Strips MongoDB's `_id` field so every row matches the strict shared schema.
 */
export async function exportAllEntities(
  db: Db,
  now: Date = new Date(),
): Promise<BackupV3> {
  const tables: Partial<BackupTables> = {};

  for (const entity of ENTITY_NAMES) {
    const docs = await db
      .collection<StoredDocument>(entity)
      .find({})
      .sort({ _id: 1 })
      .toArray();
    const rows = docs.map((doc) => {
      const { _id: _omit, ...rest } = doc;
      return rest as unknown as EntityRow<typeof entity>;
    });
    (tables as Record<string, EntityRow[]>)[entity] = rows;
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    tables: tables as BackupTables,
  };
}
