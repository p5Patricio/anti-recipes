import 'dart:convert';

import 'package:anti_recipes/core/database/app_database.dart';
import 'package:anti_recipes/features/backup/domain/backup_exception.dart';
import 'package:anti_recipes/features/backup/domain/backup_file_gateway.dart';
import 'package:anti_recipes/features/inventory/data/inventory_dao.dart';
import 'package:anti_recipes/features/meal_log/data/meal_log_dao.dart';
import 'package:anti_recipes/features/nutrition_targets/domain/day_type.dart';
import 'package:anti_recipes/features/nutrition_targets/domain/nutrition_plan.dart';
import 'package:anti_recipes/features/recipes/data/recipes_dao.dart';
import 'package:anti_recipes/features/recipes/domain/recipe_kind.dart';
import 'package:drift/drift.dart' show Value;

import 'db_seed.dart';

/// Fills [db] (a freshly created, seeded database) with at least one row in
/// every table and values that differ from the defaults.
Future<void> populateRichDb(AppDatabase db) async {
  final defaults = NutritionPlan.exampleDefaults();
  await db.targetsDao.savePlan(
    NutritionPlan(
      proteinGPerDay: 172.5,
      fatGPerDay: defaults.fatGPerDay,
      mealsPerDay: defaults.mealsPerDay,
      proteinPerMeal: defaults.proteinPerMeal,
      dayTypes: defaults.dayTypes,
    ),
  );
  await db.targetsDao.saveSchedule(
    WeekSchedule({
      for (var d = 1; d <= 7; d++) d: d == 3 ? DayType.training : DayType.rest,
    }),
  );
  await db.targetsDao.saveBodyWeightKg(81.4);

  final blender = await db.recipesDao.addTool('Blender');
  final oven = (await (db.select(
    db.tools,
  )..where((t) => t.name.equals('Oven'))).getSingle()).id;
  final lentils = await db.recipesDao.saveIngredient(
    IngredientsCompanion.insert(
      name: 'Lentils',
      category: 'carb',
      kcal100: 353,
      protein100: 25.8,
      fat100: 1.1,
      carbs100: 60,
      fiber100: 10.7,
      servingG: const Value(45),
    ),
  );
  final chicken = await ingredientIdByName(db, 'Chicken breast');
  final rice = await ingredientIdByName(db, 'White rice');

  final chickenRecipe = await db.recipesDao.saveRecipe(
    RecipeDraft(
      name: 'Roast chicken',
      kind: RecipeKind.proteinBase,
      expectedYieldFactor: 0.72,
      notes: 'Rest 5 minutes before slicing.',
      ingredients: [RecipeIngredientDraft(ingredientId: chicken, rawG: 800)],
      steps: [
        RecipeStepDraft(
          technique: 'Roast',
          tempC: 200,
          minutes: 35,
          toolId: oven,
        ),
        const RecipeStepDraft(technique: 'Rest'),
      ],
      toolIds: [oven, blender],
    ),
  );
  final riceRecipe = await db.recipesDao.saveRecipe(
    RecipeDraft(
      name: 'Lentil rice',
      kind: RecipeKind.carbBase,
      expectedYieldFactor: 2.4,
      ingredients: [
        RecipeIngredientDraft(ingredientId: rice, rawG: 300),
        RecipeIngredientDraft(ingredientId: lentils, rawG: 100),
      ],
    ),
  );

  final day = DateTime(2026, 10, 1);
  await db.inventoryDao.createBatch(
    cookedOn: day,
    coversFrom: day,
    coversTo: day.add(const Duration(days: 3)),
    items: [
      BatchItemDraft(
        recipeId: chickenRecipe,
        rawTotalG: 1600,
        cookedTotalG: 1150,
      ),
      BatchItemDraft(recipeId: riceRecipe, rawTotalG: 800, cookedTotalG: 1900),
    ],
  );
  final items = await db.select(db.batchItems).get();
  final chickenBatch = items.firstWhere((i) => i.recipeId == chickenRecipe);
  final riceBatch = items.firstWhere((i) => i.recipeId == riceRecipe);

  await db.mealLogDao.upsertMeal(
    date: monday,
    slot: 1,
    dayType: DayType.training,
    components: [
      MealComponentDraft(batchItemId: chickenBatch.id, grams: 180),
      MealComponentDraft(batchItemId: riceBatch.id, grams: 220),
    ],
  );
  await db.mealLogDao.upsertMeal(
    date: monday,
    slot: 2,
    dayType: DayType.training,
    components: [MealComponentDraft(ingredientId: chicken, grams: 150.5)],
  );
  await db.mealLogDao.addHydration(
    monday,
    500,
    loggedAt: DateTime(2026, 10, 5, 8, 15),
  );
  await db.mealLogDao.addHydration(
    monday,
    750,
    loggedAt: DateTime(2026, 10, 5, 13, 40),
  );
  await db.mealLogDao.adjustServings(monday, fruitDelta: 2, vegDelta: 3);
  await db.settingsDao.setSetting('theme_mode', 'system');
  await db.settingsDao.setSetting(
    'active_plan_selection',
    jsonEncode({
      'from': '2026-10-05T00:00:00.000',
      'dayCount': 3,
      'recipeIds': {'proteinBase': chickenRecipe, 'carbBase': riceRecipe},
      'sideGramsPerMeal': {'vegetable': 150.0, 'sauce': 30.0},
      'fresh': [
        {'ingredientId': chicken, 'gramsPerMeal': 50.0},
      ],
      'leftoverIds': [chickenBatch.id],
    }),
  );
  await db.settingsDao.setSetting(
    'shopping_checked_ids',
    jsonEncode([chicken, rice]..sort()),
  );
}

/// A realistic backup format v1 (schema v3, integer and natural/composite keys)
/// covering all 16 tables, including `app_settings` values with integer ids
/// (and a dangling integer id that must be dropped on import).
Map<String, Object?> sampleV1BackupDocument({int schemaVersion = 3}) => {
  'format': 'anti-recipes-backup',
  'version': 1,
  'schemaVersion': schemaVersion,
  'exportedAt': '2026-10-06T15:30:12.481Z',
  'data': {
    'user_profiles': [
      {
        'id': 1,
        'body_weight_kg': 81.4,
        'protein_g_per_day': 172.5,
        'fat_g_per_day': 70.0,
        'meals_per_day': 3,
        'protein_per_meal_min': 50.0,
        'protein_per_meal_max': 55.0,
      },
    ],
    'day_type_target_rows': [
      {
        'day_type': 'training',
        'kcal_min': 2400.0,
        'kcal_max': 2500.0,
        'carbs_min': 290.0,
        'carbs_max': 320.0,
        'fiber_min': 30.0,
        'fiber_max': 38.0,
        'water_ml_min': 3500.0,
        'water_ml_max': 4250.0,
        'fruit_min': 1.0,
        'fruit_max': 3.0,
        'veg_min': 2.0,
        'veg_max': 3.0,
      },
      {
        'day_type': 'rest',
        'kcal_min': 2200.0,
        'kcal_max': 2350.0,
        'carbs_min': 245.0,
        'carbs_max': 305.0,
        'fiber_min': 30.0,
        'fiber_max': 38.0,
        'water_ml_min': 3000.0,
        'water_ml_max': 3500.0,
        'fruit_min': 1.0,
        'fruit_max': 3.0,
        'veg_min': 2.0,
        'veg_max': 3.0,
      },
    ],
    'week_schedule_entries': [
      for (var d = 1; d <= 7; d++)
        {'weekday': d, 'day_type': d == 3 ? 'training' : 'rest'},
    ],
    'ingredients': [
      {
        'id': 1,
        'name': 'Chicken breast',
        'category': 'protein',
        'is_fruit': false,
        'is_vegetable': false,
        'serving_g': null,
        'kcal100': 120.0,
        'protein100': 22.5,
        'fat100': 2.6,
        'carbs100': 0.0,
        'fiber100': 0.0,
      },
      {
        'id': 2,
        'name': 'White rice',
        'category': 'carb',
        'is_fruit': false,
        'is_vegetable': false,
        'serving_g': null,
        'kcal100': 365.0,
        'protein100': 7.1,
        'fat100': 0.7,
        'carbs100': 80.0,
        'fiber100': 1.3,
      },
      {
        'id': 3,
        'name': 'Lentils',
        'category': 'carb',
        'is_fruit': false,
        'is_vegetable': false,
        'serving_g': 45.0,
        'kcal100': 353.0,
        'protein100': 25.8,
        'fat100': 1.1,
        'carbs100': 60.0,
        'fiber100': 10.7,
      },
    ],
    'tools': [
      {'id': 1, 'name': 'Oven'},
      {'id': 2, 'name': 'Blender'},
    ],
    'recipes': [
      {
        'id': 10,
        'name': 'Roast chicken',
        'kind': 'proteinBase',
        'expected_yield_factor': 0.72,
        'notes': 'Rest 5 minutes before slicing.',
        'created_at': '2026-10-01T09:00:00.000Z',
      },
      {
        'id': 20,
        'name': 'Lentil rice',
        'kind': 'carbBase',
        'expected_yield_factor': 2.4,
        'notes': null,
        'created_at': '2026-10-01T09:05:00.000Z',
      },
    ],
    'recipe_ingredients': [
      {'recipe_id': 10, 'ingredient_id': 1, 'raw_g': 800.0},
      {'recipe_id': 20, 'ingredient_id': 2, 'raw_g': 300.0},
      {'recipe_id': 20, 'ingredient_id': 3, 'raw_g': 100.0},
    ],
    'recipe_steps': [
      {
        'id': 100,
        'recipe_id': 10,
        'position': 1,
        'technique': 'Roast',
        'temp_c': 200,
        'minutes': 35,
        'tool_id': 1,
      },
      {
        'id': 101,
        'recipe_id': 10,
        'position': 2,
        'technique': 'Rest',
        'temp_c': null,
        'minutes': null,
        'tool_id': null,
      },
    ],
    'recipe_tools': [
      {'recipe_id': 10, 'tool_id': 1},
      {'recipe_id': 10, 'tool_id': 2},
    ],
    'batch_sessions': [
      {
        'id': 5,
        'cooked_on': DateTime(2026, 10, 1).toUtc().toIso8601String(),
        'covers_from': DateTime(2026, 10, 1).toUtc().toIso8601String(),
        'covers_to': DateTime(2026, 10, 4).toUtc().toIso8601String(),
      },
    ],
    'batch_items': [
      {
        'id': 50,
        'batch_session_id': 5,
        'recipe_id': 10,
        'raw_total_g': 1600.0,
        'cooked_total_g': 1150.0,
      },
      {
        'id': 51,
        'batch_session_id': 5,
        'recipe_id': 20,
        'raw_total_g': 800.0,
        'cooked_total_g': 1900.0,
      },
    ],
    'meal_logs': [
      {
        'id': 70,
        'date': monday.toUtc().toIso8601String(),
        'slot': 1,
        'day_type': 'training',
      },
      {
        'id': 71,
        'date': monday.toUtc().toIso8601String(),
        'slot': 2,
        'day_type': 'training',
      },
    ],
    'meal_components': [
      {
        'id': 80,
        'meal_log_id': 70,
        'batch_item_id': 50,
        'ingredient_id': null,
        'grams': 180.0,
      },
      {
        'id': 81,
        'meal_log_id': 70,
        'batch_item_id': 51,
        'ingredient_id': null,
        'grams': 220.0,
      },
      {
        'id': 82,
        'meal_log_id': 71,
        'batch_item_id': null,
        'ingredient_id': 1,
        'grams': 150.5,
      },
    ],
    'hydration_logs': [
      {
        'id': 90,
        'date': monday.toUtc().toIso8601String(),
        'ml': 500,
        'logged_at': DateTime(2026, 10, 5, 8, 15).toUtc().toIso8601String(),
      },
      {
        'id': 91,
        'date': monday.toUtc().toIso8601String(),
        'ml': 750,
        'logged_at': DateTime(2026, 10, 5, 13, 40).toUtc().toIso8601String(),
      },
    ],
    if (schemaVersion >= 2)
      'day_logs': [
        {
          'date': monday.toUtc().toIso8601String(),
          'fruit_portions': 2,
          'veg_portions': 3,
        },
      ],
    if (schemaVersion >= 3)
      'app_settings': [
        {'key': 'theme_mode', 'value': 'system'},
        {
          'key': 'active_plan_selection',
          'value': jsonEncode({
            'from': '2026-10-05T00:00:00.000',
            'dayCount': 3,
            'recipeIds': {'proteinBase': 10, 'carbBase': 20, 'sauce': 9999},
            'sideGramsPerMeal': {'vegetable': 150.0, 'sauce': 30.0},
            'fresh': [
              {'ingredientId': 1, 'gramsPerMeal': 50.0},
              {'ingredientId': 8888, 'gramsPerMeal': 25.0},
            ],
            'leftoverIds': [50, 7777],
          }),
        },
        {'key': 'shopping_checked_ids', 'value': '[1, 2, 9999]'},
      ],
  },
};

/// Parsed export with the volatile `exportedAt` removed, for comparisons.
Map<String, Object?> withoutTimestamp(String json) =>
    (jsonDecode(json) as Map<String, dynamic>)..remove('exportedAt');

/// In-memory [BackupFileGateway] that records what the app saved.
class FakeBackupFileGateway implements BackupFileGateway {
  FakeBackupFileGateway({this.pickResult, this.saveLocation = 'backup.json'});

  /// Returned by [pickBackup]; null simulates the user cancelling.
  String? pickResult;

  /// Returned by [saveBackup]; null simulates the user cancelling.
  String? saveLocation;

  /// Makes [pickBackup] throw, like an unreadable file.
  BackupException? pickError;

  final saved = <({String fileName, String contents})>[];

  @override
  Future<String?> saveBackup({
    required String fileName,
    required String contents,
  }) async {
    if (saveLocation != null) {
      saved.add((fileName: fileName, contents: contents));
    }
    return saveLocation;
  }

  @override
  Future<String?> pickBackup() async {
    if (pickError != null) throw pickError!;
    return pickResult;
  }
}
