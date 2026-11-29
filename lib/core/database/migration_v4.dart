import 'package:drift/drift.dart';

import '../ids/uuid.dart';
import 'app_database.dart';
import 'settings_id_remapper.dart';

/// All 16 tables in dependency order (parents before children).
const _dependencyOrder = <String>[
  'user_profiles',
  'day_type_target_rows',
  'week_schedule_entries',
  'ingredients',
  'tools',
  'recipes',
  'recipe_ingredients',
  'recipe_steps',
  'recipe_tools',
  'batch_sessions',
  'batch_items',
  'meal_logs',
  'meal_components',
  'hydration_logs',
  'day_logs',
  'app_settings',
];

/// Deterministic SQL `ORDER BY` clauses for reading v3 rows so that new
/// monotonic UUIDv7 ids preserve the original ascending integer `id` order
/// (and a deterministic order of the old natural/composite keys).
const _v3OrderBy = <String, String>{
  'user_profiles': 'id ASC',
  'day_type_target_rows': 'day_type ASC',
  'week_schedule_entries': 'weekday ASC',
  'ingredients': 'id ASC',
  'tools': 'id ASC',
  'recipes': 'id ASC',
  'recipe_ingredients': 'recipe_id ASC, ingredient_id ASC',
  'recipe_steps': 'id ASC',
  'recipe_tools': 'recipe_id ASC, tool_id ASC',
  'batch_sessions': 'id ASC',
  'batch_items': 'id ASC',
  'meal_logs': 'id ASC',
  'meal_components': 'id ASC',
  'hydration_logs': 'id ASC',
  'day_logs': 'date ASC',
  'app_settings': '"key" ASC',
};

/// Upgrades a schema v3 database (integer and natural/composite primary keys)
/// to schema v4 (time-ordered UUID v7 text primary keys on all 16 tables plus
/// nullable `image_path` columns on `recipes` and `tools`).
///
/// Runs inside a single transaction and validates referential integrity with
/// `PRAGMA foreign_key_check` before committing and again after the transaction.
Future<void> migrateV3ToV4(AppDatabase db, Migrator m) async {
  // PRAGMA foreign_keys cannot be toggled inside a transaction in SQLite.
  final fkRows = await db.customSelect('PRAGMA foreign_keys').get();
  final fkWasOn =
      fkRows.isNotEmpty && (fkRows.first.data.values.first as int? ?? 0) != 0;
  if (fkWasOn) {
    await db.customStatement('PRAGMA foreign_keys = OFF');
  }

  try {
    await db.transaction(() async {
      // 1. Snapshot every existing v3 table in deterministic key order before
      //    rebuilding the schema.
      final snapshot = <String, List<Map<String, Object?>>>{};
      for (final table in _dependencyOrder) {
        final orderBy = _v3OrderBy[table]!;
        final rows = await db
            .customSelect('SELECT * FROM "$table" ORDER BY $orderBy')
            .get();
        snapshot[table] = [
          for (final r in rows) Map<String, Object?>.of(r.data),
        ];
      }

      // 2. Assign a fresh monotonic UUIDv7 to every row that had an integer
      //    primary key, in ascending old-id order so ORDER BY id is preserved.
      Map<int, String> mapIntIds(String table) => {
        for (final row in snapshot[table]!) (row['id']! as int): newId(),
      };

      final userProfileIds = mapIntIds('user_profiles');
      final ingredientIds = mapIntIds('ingredients');
      final toolIds = mapIntIds('tools');
      final recipeIds = mapIntIds('recipes');
      final recipeStepIds = mapIntIds('recipe_steps');
      final batchSessionIds = mapIntIds('batch_sessions');
      final batchItemIds = mapIntIds('batch_items');
      final mealLogIds = mapIntIds('meal_logs');
      final mealComponentIds = mapIntIds('meal_components');
      final hydrationLogIds = mapIntIds('hydration_logs');

      String requireMapped(
        Map<int, String> map,
        Object? oldId,
        String table,
        String column,
      ) {
        final mapped = oldId is int ? map[oldId] : null;
        if (mapped == null) {
          throw StateError(
            'v3->v4 migration: $table.$column references missing id $oldId',
          );
        }
        return mapped;
      }

      String? mapNullable(
        Map<int, String> map,
        Object? oldId,
        String table,
        String column,
      ) => oldId == null ? null : requireMapped(map, oldId, table, column);

      // 3. Drop all v3 tables in reverse dependency order and create v4 schema.
      for (final table in _dependencyOrder.reversed) {
        await db.customStatement('DROP TABLE IF EXISTS "$table"');
      }
      await m.createAll();

      // 4. Re-insert every row in dependency order with UUID primary/foreign keys.
      Future<void> insert(
        String table,
        List<String> columns,
        List<Object?> values,
      ) async {
        final cols = columns.map((c) => '"$c"').join(', ');
        final placeholders = List.filled(columns.length, '?').join(', ');
        await db.customStatement(
          'INSERT INTO "$table" ($cols) VALUES ($placeholders)',
          values,
        );
      }

      for (final r in snapshot['user_profiles']!) {
        await insert(
          'user_profiles',
          const [
            'id',
            'body_weight_kg',
            'protein_g_per_day',
            'fat_g_per_day',
            'meals_per_day',
            'protein_per_meal_min',
            'protein_per_meal_max',
          ],
          [
            userProfileIds[r['id']! as int]!,
            r['body_weight_kg'],
            r['protein_g_per_day'],
            r['fat_g_per_day'],
            r['meals_per_day'],
            r['protein_per_meal_min'],
            r['protein_per_meal_max'],
          ],
        );
      }

      for (final r in snapshot['day_type_target_rows']!) {
        await insert(
          'day_type_target_rows',
          const [
            'id',
            'day_type',
            'kcal_min',
            'kcal_max',
            'carbs_min',
            'carbs_max',
            'fiber_min',
            'fiber_max',
            'water_ml_min',
            'water_ml_max',
            'fruit_min',
            'fruit_max',
            'veg_min',
            'veg_max',
          ],
          [
            newId(),
            r['day_type'],
            r['kcal_min'],
            r['kcal_max'],
            r['carbs_min'],
            r['carbs_max'],
            r['fiber_min'],
            r['fiber_max'],
            r['water_ml_min'],
            r['water_ml_max'],
            r['fruit_min'],
            r['fruit_max'],
            r['veg_min'],
            r['veg_max'],
          ],
        );
      }

      for (final r in snapshot['week_schedule_entries']!) {
        await insert(
          'week_schedule_entries',
          const ['id', 'weekday', 'day_type'],
          [newId(), r['weekday'], r['day_type']],
        );
      }

      for (final r in snapshot['ingredients']!) {
        await insert(
          'ingredients',
          const [
            'id',
            'name',
            'category',
            'is_fruit',
            'is_vegetable',
            'serving_g',
            'kcal100',
            'protein100',
            'fat100',
            'carbs100',
            'fiber100',
          ],
          [
            ingredientIds[r['id']! as int]!,
            r['name'],
            r['category'],
            r['is_fruit'],
            r['is_vegetable'],
            r['serving_g'],
            r['kcal100'],
            r['protein100'],
            r['fat100'],
            r['carbs100'],
            r['fiber100'],
          ],
        );
      }

      for (final r in snapshot['tools']!) {
        await insert(
          'tools',
          const ['id', 'name', 'image_path'],
          [toolIds[r['id']! as int]!, r['name'], null],
        );
      }

      for (final r in snapshot['recipes']!) {
        await insert(
          'recipes',
          const [
            'id',
            'name',
            'kind',
            'expected_yield_factor',
            'notes',
            'created_at',
            'image_path',
          ],
          [
            recipeIds[r['id']! as int]!,
            r['name'],
            r['kind'],
            r['expected_yield_factor'],
            r['notes'],
            r['created_at'],
            null,
          ],
        );
      }

      for (final r in snapshot['recipe_ingredients']!) {
        await insert(
          'recipe_ingredients',
          const ['id', 'recipe_id', 'ingredient_id', 'raw_g'],
          [
            newId(),
            requireMapped(
              recipeIds,
              r['recipe_id'],
              'recipe_ingredients',
              'recipe_id',
            ),
            requireMapped(
              ingredientIds,
              r['ingredient_id'],
              'recipe_ingredients',
              'ingredient_id',
            ),
            r['raw_g'],
          ],
        );
      }

      for (final r in snapshot['recipe_steps']!) {
        await insert(
          'recipe_steps',
          const [
            'id',
            'recipe_id',
            'position',
            'technique',
            'temp_c',
            'minutes',
            'tool_id',
          ],
          [
            recipeStepIds[r['id']! as int]!,
            requireMapped(
              recipeIds,
              r['recipe_id'],
              'recipe_steps',
              'recipe_id',
            ),
            r['position'],
            r['technique'],
            r['temp_c'],
            r['minutes'],
            mapNullable(toolIds, r['tool_id'], 'recipe_steps', 'tool_id'),
          ],
        );
      }

      for (final r in snapshot['recipe_tools']!) {
        await insert(
          'recipe_tools',
          const ['id', 'recipe_id', 'tool_id'],
          [
            newId(),
            requireMapped(
              recipeIds,
              r['recipe_id'],
              'recipe_tools',
              'recipe_id',
            ),
            requireMapped(toolIds, r['tool_id'], 'recipe_tools', 'tool_id'),
          ],
        );
      }

      for (final r in snapshot['batch_sessions']!) {
        await insert(
          'batch_sessions',
          const ['id', 'cooked_on', 'covers_from', 'covers_to'],
          [
            batchSessionIds[r['id']! as int]!,
            r['cooked_on'],
            r['covers_from'],
            r['covers_to'],
          ],
        );
      }

      for (final r in snapshot['batch_items']!) {
        await insert(
          'batch_items',
          const [
            'id',
            'batch_session_id',
            'recipe_id',
            'raw_total_g',
            'cooked_total_g',
          ],
          [
            batchItemIds[r['id']! as int]!,
            requireMapped(
              batchSessionIds,
              r['batch_session_id'],
              'batch_items',
              'batch_session_id',
            ),
            requireMapped(
              recipeIds,
              r['recipe_id'],
              'batch_items',
              'recipe_id',
            ),
            r['raw_total_g'],
            r['cooked_total_g'],
          ],
        );
      }

      for (final r in snapshot['meal_logs']!) {
        await insert(
          'meal_logs',
          const ['id', 'date', 'slot', 'day_type'],
          [mealLogIds[r['id']! as int]!, r['date'], r['slot'], r['day_type']],
        );
      }

      for (final r in snapshot['meal_components']!) {
        await insert(
          'meal_components',
          const [
            'id',
            'meal_log_id',
            'batch_item_id',
            'ingredient_id',
            'grams',
          ],
          [
            mealComponentIds[r['id']! as int]!,
            requireMapped(
              mealLogIds,
              r['meal_log_id'],
              'meal_components',
              'meal_log_id',
            ),
            mapNullable(
              batchItemIds,
              r['batch_item_id'],
              'meal_components',
              'batch_item_id',
            ),
            mapNullable(
              ingredientIds,
              r['ingredient_id'],
              'meal_components',
              'ingredient_id',
            ),
            r['grams'],
          ],
        );
      }

      for (final r in snapshot['hydration_logs']!) {
        await insert(
          'hydration_logs',
          const ['id', 'date', 'ml', 'logged_at'],
          [
            hydrationLogIds[r['id']! as int]!,
            r['date'],
            r['ml'],
            r['logged_at'],
          ],
        );
      }

      for (final r in snapshot['day_logs']!) {
        await insert(
          'day_logs',
          const ['id', 'date', 'fruit_portions', 'veg_portions'],
          [newId(), r['date'], r['fruit_portions'], r['veg_portions']],
        );
      }

      for (final r in snapshot['app_settings']!) {
        final key = r['key']! as String;
        final rawValue = r['value']! as String;
        final remappedValue = remapAppSettingValue(
          key: key,
          value: rawValue,
          recipeIds: recipeIds,
          ingredientIds: ingredientIds,
          batchItemIds: batchItemIds,
        );
        await insert(
          'app_settings',
          const ['id', 'key', 'value'],
          [newId(), key, remappedValue],
        );
      }

      // 5. Verify referential integrity before committing the transaction.
      final fkIssues = await db.customSelect('PRAGMA foreign_key_check').get();
      if (fkIssues.isNotEmpty) {
        throw StateError(
          'PRAGMA foreign_key_check failed after v3->v4 migration: '
          '${fkIssues.map((r) => r.data).toList()}',
        );
      }
    });
  } finally {
    if (fkWasOn) {
      await db.customStatement('PRAGMA foreign_keys = ON');
    }
  }

  // Final post-transaction foreign key check.
  final postCheck = await db.customSelect('PRAGMA foreign_key_check').get();
  if (postCheck.isNotEmpty) {
    throw StateError(
      'PRAGMA foreign_key_check failed after v3->v4 commit: '
      '${postCheck.map((r) => r.data).toList()}',
    );
  }
}
