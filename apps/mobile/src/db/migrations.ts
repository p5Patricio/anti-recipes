import { sql } from 'drizzle-orm';
import type { AppDb } from './client';

export interface Migration {
  readonly id: string;
  readonly statements: readonly string[];
}

export const MIGRATIONS: readonly Migration[] = [
  {
    id: '0000_initial',
    statements: [
      `CREATE TABLE IF NOT EXISTS user_profiles (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        body_weight_kg REAL,
        protein_g_per_day REAL NOT NULL,
        fat_g_per_day REAL NOT NULL,
        meals_per_day INTEGER NOT NULL,
        protein_per_meal_min REAL NOT NULL,
        protein_per_meal_max REAL NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS day_type_targets (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        day_type TEXT NOT NULL,
        kcal_min REAL NOT NULL,
        kcal_max REAL NOT NULL,
        carbs_min REAL NOT NULL,
        carbs_max REAL NOT NULL,
        fiber_min REAL NOT NULL,
        fiber_max REAL NOT NULL,
        water_ml_min REAL NOT NULL,
        water_ml_max REAL NOT NULL,
        fruit_min REAL NOT NULL,
        fruit_max REAL NOT NULL,
        veg_min REAL NOT NULL,
        veg_max REAL NOT NULL
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_day_type_targets_active
        ON day_type_targets(day_type) WHERE deleted_at IS NULL`,
      `CREATE TABLE IF NOT EXISTS week_schedule (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
        day_type TEXT NOT NULL
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_week_schedule_active
        ON week_schedule(weekday) WHERE deleted_at IS NULL`,
      `CREATE TABLE IF NOT EXISTS ingredients (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        is_fruit INTEGER NOT NULL DEFAULT 0,
        is_vegetable INTEGER NOT NULL DEFAULT 0,
        serving_g REAL,
        kcal_100 REAL NOT NULL,
        protein_100 REAL NOT NULL,
        fat_100 REAL NOT NULL,
        carbs_100 REAL NOT NULL,
        fiber_100 REAL NOT NULL
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_ingredients_name_active
        ON ingredients(name) WHERE deleted_at IS NULL`,
      `CREATE TABLE IF NOT EXISTS tools (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        name TEXT NOT NULL,
        image_path TEXT
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_tools_name_active
        ON tools(name) WHERE deleted_at IS NULL`,
      `CREATE TABLE IF NOT EXISTS recipes (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        name TEXT NOT NULL,
        kind TEXT NOT NULL,
        expected_yield_factor REAL NOT NULL DEFAULT 1.0,
        notes TEXT,
        image_path TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS recipe_ingredients (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        recipe_id TEXT NOT NULL REFERENCES recipes(id),
        ingredient_id TEXT NOT NULL REFERENCES ingredients(id),
        raw_g REAL NOT NULL
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_recipe_ingredients_active
        ON recipe_ingredients(recipe_id, ingredient_id) WHERE deleted_at IS NULL`,
      `CREATE TABLE IF NOT EXISTS recipe_steps (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        recipe_id TEXT NOT NULL REFERENCES recipes(id),
        position INTEGER NOT NULL,
        technique TEXT NOT NULL,
        temp_c INTEGER,
        minutes INTEGER,
        tool_id TEXT REFERENCES tools(id)
      )`,
      `CREATE TABLE IF NOT EXISTS recipe_tools (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        recipe_id TEXT NOT NULL REFERENCES recipes(id),
        tool_id TEXT NOT NULL REFERENCES tools(id)
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_recipe_tools_active
        ON recipe_tools(recipe_id, tool_id) WHERE deleted_at IS NULL`,
      `CREATE TABLE IF NOT EXISTS batch_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        cooked_on TEXT NOT NULL,
        covers_from TEXT NOT NULL,
        covers_to TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS batch_items (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        batch_session_id TEXT NOT NULL REFERENCES batch_sessions(id),
        recipe_id TEXT NOT NULL REFERENCES recipes(id),
        raw_total_g REAL NOT NULL,
        cooked_total_g REAL NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS meal_logs (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        date TEXT NOT NULL,
        slot INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 3),
        day_type TEXT NOT NULL
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_meal_logs_date_slot_active
        ON meal_logs(date, slot) WHERE deleted_at IS NULL`,
      `CREATE TABLE IF NOT EXISTS meal_components (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        meal_log_id TEXT NOT NULL REFERENCES meal_logs(id),
        batch_item_id TEXT REFERENCES batch_items(id),
        ingredient_id TEXT REFERENCES ingredients(id),
        grams REAL NOT NULL,
        CHECK ((batch_item_id IS NULL) <> (ingredient_id IS NULL))
      )`,
      `CREATE TABLE IF NOT EXISTS hydration_logs (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        date TEXT NOT NULL,
        ml INTEGER NOT NULL,
        logged_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS day_logs (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        date TEXT NOT NULL,
        fruit_portions INTEGER NOT NULL DEFAULT 0,
        veg_portions INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_day_logs_date_active
        ON day_logs(date) WHERE deleted_at IS NULL`,
      `CREATE TABLE IF NOT EXISTS app_settings (
        id TEXT PRIMARY KEY NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER,
        key TEXT NOT NULL,
        value TEXT NOT NULL
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_app_settings_key_active
        ON app_settings(key) WHERE deleted_at IS NULL`,
      `CREATE TABLE IF NOT EXISTS outbox (
        entity TEXT NOT NULL,
        id TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (entity, id)
      )`,
    ],
  },
];

/**
 * Enables foreign keys and applies any pending bundled SQLite migrations
 * synchronously on either expo-sqlite or better-sqlite3.
 */
export function runMigrations(db: AppDb): void {
  db.run(sql.raw('PRAGMA foreign_keys = ON'));
  db.run(
    sql.raw(
      `CREATE TABLE IF NOT EXISTS __drizzle_migrations (
        id TEXT PRIMARY KEY NOT NULL,
        created_at INTEGER NOT NULL
      )`,
    ),
  );

  const applied = new Set(
    db
      .all<{ id: string }>(sql.raw('SELECT id FROM __drizzle_migrations'))
      .map((r) => r.id),
  );

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue;
    db.transaction((tx) => {
      for (const stmt of migration.statements) {
        tx.run(sql.raw(stmt));
      }
      tx.run(
        sql`INSERT INTO __drizzle_migrations (id, created_at) VALUES (${migration.id}, ${Date.now()})`,
      );
    });
  }
}
