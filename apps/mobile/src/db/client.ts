import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';
import * as schema from './schema';
import { runMigrations } from './migrations';
import { seedDatabase } from './seed';

/**
 * Synchronous Drizzle SQLite database type shared by expo-sqlite (app runtime)
 * and better-sqlite3 (in-memory tests). Both top-level databases and
 * transactions are assignable to this type.
 */
export type AppDb = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

let singletonDb: AppDb | null = null;

/** Opens the on-device expo-sqlite database, runs migrations and seeds starter rows. */
export function openAppDatabase(name = 'anti_recipes.db'): AppDb {
  const sqlite = openDatabaseSync(name);
  const db = drizzle(sqlite, { schema }) as unknown as AppDb;
  runMigrations(db);
  seedDatabase(db);
  return db;
}

/** Returns the lazily initialized app database singleton. */
export function getDb(): AppDb {
  if (!singletonDb) {
    singletonDb = openAppDatabase();
  }
  return singletonDb;
}
