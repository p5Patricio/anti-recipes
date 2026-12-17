import BetterSqlite3, { type Database } from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from '../../src/db/schema';
import { runMigrations } from '../../src/db/migrations';
import type { AppDb } from '../../src/db/client';

export interface TestDbHandle {
  db: AppDb;
  sqlite: Database;
  close: () => void;
}

export function createTestDb(): TestDbHandle {
  const sqlite = new BetterSqlite3(':memory:');
  const db = drizzle(sqlite, { schema }) as unknown as AppDb;
  runMigrations(db);
  return {
    db,
    sqlite,
    close: () => sqlite.close(),
  };
}
