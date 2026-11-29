/// One table of the database as the backup format knows it.
class BackupTableSpec {
  const BackupTableSpec(this.name, {this.since = 1, this.orderBy = 'id'});

  /// SQL table name, also the key in the backup's `data` object.
  final String name;

  /// Database schema version that introduced the table. Backups taken before
  /// it may omit the table, which then loads as empty.
  final int since;

  /// Deterministic SQL `ORDER BY` clause used on export (never `rowid`).
  final String orderBy;
}

/// Every table, in dependency order: parents before the tables that
/// reference them. Imports insert in this order and delete in reverse, so
/// foreign keys stay enforced throughout.
///
/// Adding a table to `AppDatabase` without listing it here fails the backup
/// coverage test and makes `BackupCodec` refuse to start.
const backupTables = <BackupTableSpec>[
  BackupTableSpec('user_profiles', orderBy: 'id'),
  BackupTableSpec('day_type_target_rows', orderBy: 'day_type, id'),
  BackupTableSpec('week_schedule_entries', orderBy: 'weekday, id'),
  BackupTableSpec('ingredients', orderBy: 'name, id'),
  BackupTableSpec('tools', orderBy: 'name, id'),
  BackupTableSpec('recipes', orderBy: 'name, id'),
  BackupTableSpec(
    'recipe_ingredients',
    orderBy: 'recipe_id, ingredient_id, id',
  ),
  BackupTableSpec('recipe_steps', orderBy: 'recipe_id, position, id'),
  BackupTableSpec('recipe_tools', orderBy: 'recipe_id, tool_id, id'),
  BackupTableSpec(
    'batch_sessions',
    orderBy: 'cooked_on, covers_from, covers_to, id',
  ),
  BackupTableSpec('batch_items', orderBy: 'batch_session_id, recipe_id, id'),
  BackupTableSpec('meal_logs', orderBy: 'date, slot, id'),
  BackupTableSpec('meal_components', orderBy: 'meal_log_id, id'),
  BackupTableSpec('hydration_logs', orderBy: 'date, logged_at, id'),
  BackupTableSpec('day_logs', since: 2, orderBy: 'date, id'),
  BackupTableSpec('app_settings', since: 3, orderBy: '"key", id'),
];
