import 'package:sqlite3/sqlite3.dart';

/// Unix seconds matching drift's default DateTime SQLite storage.
int driftEpochSeconds(DateTime dt) => dt.millisecondsSinceEpoch ~/ 1000;

/// Creates the exact schema of [version] (1, 2, or 3) on [raw] and sets
/// `PRAGMA user_version = version`.
void createLegacySchema(Database raw, {required int version}) {
  assert(version >= 1 && version <= 3);
  raw.execute('PRAGMA foreign_keys = ON');

  raw.execute('''
    CREATE TABLE user_profiles (
      id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      body_weight_kg REAL NULL,
      protein_g_per_day REAL NOT NULL,
      fat_g_per_day REAL NOT NULL,
      meals_per_day INTEGER NOT NULL,
      protein_per_meal_min REAL NOT NULL,
      protein_per_meal_max REAL NOT NULL
    )
  ''');

  raw.execute('''
    CREATE TABLE day_type_target_rows (
      day_type TEXT NOT NULL PRIMARY KEY,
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
    )
  ''');

  raw.execute('''
    CREATE TABLE week_schedule_entries (
      weekday INTEGER NOT NULL PRIMARY KEY CHECK (weekday BETWEEN 1 AND 7),
      day_type TEXT NOT NULL
    )
  ''');

  raw.execute('''
    CREATE TABLE ingredients (
      id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      is_fruit INTEGER NOT NULL DEFAULT 0 CHECK (is_fruit IN (0, 1)),
      is_vegetable INTEGER NOT NULL DEFAULT 0 CHECK (is_vegetable IN (0, 1)),
      serving_g REAL NULL,
      kcal100 REAL NOT NULL,
      protein100 REAL NOT NULL,
      fat100 REAL NOT NULL,
      carbs100 REAL NOT NULL,
      fiber100 REAL NOT NULL
    )
  ''');

  raw.execute('''
    CREATE TABLE tools (
      id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    )
  ''');

  raw.execute('''
    CREATE TABLE recipes (
      id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      expected_yield_factor REAL NOT NULL DEFAULT 1.0,
      notes TEXT NULL,
      created_at INTEGER NOT NULL DEFAULT (CAST(strftime('%s', CURRENT_TIMESTAMP) AS INTEGER))
    )
  ''');

  raw.execute('''
    CREATE TABLE recipe_ingredients (
      recipe_id INTEGER NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
      ingredient_id INTEGER NOT NULL REFERENCES ingredients (id) ON DELETE RESTRICT,
      raw_g REAL NOT NULL,
      PRIMARY KEY (recipe_id, ingredient_id)
    )
  ''');

  raw.execute('''
    CREATE TABLE recipe_steps (
      id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      recipe_id INTEGER NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      technique TEXT NOT NULL,
      temp_c INTEGER NULL,
      minutes INTEGER NULL,
      tool_id INTEGER NULL REFERENCES tools (id) ON DELETE SET NULL
    )
  ''');

  raw.execute('''
    CREATE TABLE recipe_tools (
      recipe_id INTEGER NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
      tool_id INTEGER NOT NULL REFERENCES tools (id) ON DELETE CASCADE,
      PRIMARY KEY (recipe_id, tool_id)
    )
  ''');

  raw.execute('''
    CREATE TABLE batch_sessions (
      id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      cooked_on INTEGER NOT NULL,
      covers_from INTEGER NOT NULL,
      covers_to INTEGER NOT NULL
    )
  ''');

  raw.execute('''
    CREATE TABLE batch_items (
      id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      batch_session_id INTEGER NOT NULL REFERENCES batch_sessions (id) ON DELETE CASCADE,
      recipe_id INTEGER NOT NULL REFERENCES recipes (id) ON DELETE RESTRICT,
      raw_total_g REAL NOT NULL,
      cooked_total_g REAL NOT NULL
    )
  ''');

  raw.execute('''
    CREATE TABLE meal_logs (
      id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      date INTEGER NOT NULL,
      slot INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 3),
      day_type TEXT NOT NULL,
      UNIQUE (date, slot)
    )
  ''');

  raw.execute('''
    CREATE TABLE meal_components (
      id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      meal_log_id INTEGER NOT NULL REFERENCES meal_logs (id) ON DELETE CASCADE,
      batch_item_id INTEGER NULL REFERENCES batch_items (id) ON DELETE RESTRICT,
      ingredient_id INTEGER NULL REFERENCES ingredients (id) ON DELETE RESTRICT,
      grams REAL NOT NULL,
      CHECK ((batch_item_id IS NULL) <> (ingredient_id IS NULL))
    )
  ''');

  raw.execute('''
    CREATE TABLE hydration_logs (
      id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      date INTEGER NOT NULL,
      ml INTEGER NOT NULL,
      logged_at INTEGER NOT NULL DEFAULT (CAST(strftime('%s', CURRENT_TIMESTAMP) AS INTEGER))
    )
  ''');

  if (version >= 2) {
    raw.execute('''
      CREATE TABLE day_logs (
        date INTEGER NOT NULL PRIMARY KEY,
        fruit_portions INTEGER NOT NULL DEFAULT 0,
        veg_portions INTEGER NOT NULL DEFAULT 0
      )
    ''');
  }

  if (version >= 3) {
    raw.execute('''
      CREATE TABLE app_settings (
        "key" TEXT NOT NULL PRIMARY KEY,
        value TEXT NOT NULL
      )
    ''');
  }

  raw.execute('PRAGMA user_version = $version');
}
