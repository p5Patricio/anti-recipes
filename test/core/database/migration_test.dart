import 'dart:convert';

import 'package:anti_recipes/core/database/app_database.dart';
import 'package:anti_recipes/core/database/date_utils.dart';
import 'package:anti_recipes/core/database/ingredient_nutrients.dart';
import 'package:anti_recipes/core/ids/uuid.dart';
import 'package:anti_recipes/core/nutrition/nutrients.dart';
import 'package:anti_recipes/features/batch_planner/domain/plan_inputs.dart';
import 'package:anti_recipes/features/batch_planner/presentation/plan_providers.dart';
import 'package:anti_recipes/features/batch_planner/presentation/shopping_list_screen.dart';
import 'package:anti_recipes/features/meal_log/domain/day_summary.dart';
import 'package:anti_recipes/features/nutrition_targets/domain/nutrition_engine.dart';
import 'package:anti_recipes/features/nutrition_targets/domain/nutrition_plan.dart';
import 'package:anti_recipes/features/recipes/domain/recipe_nutrition.dart';
import 'package:anti_recipes/features/recipes/domain/yield_calculator.dart';
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqlite3/sqlite3.dart';

import '../../helpers/v3_schema_fixture.dart';

void main() {
  const all16Tables = [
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

  void seedBasicProfileAndSchedule(Database raw) {
    raw.execute(
      'INSERT INTO user_profiles '
      '(id, body_weight_kg, protein_g_per_day, fat_g_per_day, meals_per_day, '
      'protein_per_meal_min, protein_per_meal_max) '
      'VALUES (1, 80.5, 160.0, 70.0, 3, 50.0, 55.0)',
    );
    raw.execute(
      "INSERT INTO day_type_target_rows VALUES "
      "('training', 2400, 2500, 290, 320, 30, 38, 3500, 4250, 1, 3, 2, 3)",
    );
    raw.execute(
      "INSERT INTO day_type_target_rows VALUES "
      "('rest', 2200, 2350, 245, 305, 30, 38, 3000, 3500, 1, 3, 2, 3)",
    );
    const schedule = {
      1: 'training',
      2: 'training',
      3: 'rest',
      4: 'training',
      5: 'training',
      6: 'rest',
      7: 'rest',
    };
    for (final e in schedule.entries) {
      raw.execute(
        'INSERT INTO week_schedule_entries (weekday, day_type) VALUES (?, ?)',
        [e.key, e.value],
      );
    }
  }

  test('v3 -> v4 migration converts all 16 tables to UUIDs while preserving '
      'relationships, settings remapping, and derived nutrition', () async {
    final raw = sqlite3.openInMemory();
    addTearDown(raw.close);
    createLegacySchema(raw, version: 3);

    final monday = dateOnly(DateTime(2026, 10, 5));
    final cookedOn = dateOnly(DateTime(2026, 10, 1));
    final coversTo = dateOnly(DateTime(2026, 10, 4));
    final createdAt = DateTime.utc(2026, 10, 1, 9, 0);
    final hydro1At = DateTime(2026, 10, 5, 8, 15);
    final hydro2At = DateTime(2026, 10, 5, 13, 40);

    seedBasicProfileAndSchedule(raw);

    // Ingredients (raw per 100 g)
    raw.execute(
      'INSERT INTO ingredients VALUES '
      "(1, 'Chicken breast', 'protein', 0, 0, NULL, 120.0, 22.5, 2.6, 0.0, 0.0)",
    );
    raw.execute(
      'INSERT INTO ingredients VALUES '
      "(2, 'White rice', 'carb', 0, 0, NULL, 365.0, 7.1, 0.7, 80.0, 1.3)",
    );
    raw.execute(
      'INSERT INTO ingredients VALUES '
      "(3, 'Olive oil', 'fat', 0, 0, NULL, 884.0, 0.0, 100.0, 0.0, 0.0)",
    );
    raw.execute(
      'INSERT INTO ingredients VALUES '
      "(4, 'Banana', 'fruit', 1, 0, 118.0, 89.0, 1.1, 0.3, 22.8, 2.6)",
    );

    // Tools
    raw.execute("INSERT INTO tools VALUES (1, 'Oven')");
    raw.execute("INSERT INTO tools VALUES (2, 'Rice cooker')");

    // Recipes
    raw.execute('INSERT INTO recipes VALUES (?, ?, ?, ?, ?, ?)', [
      10,
      'Roast chicken',
      'proteinBase',
      0.75,
      'Rest 5 min',
      driftEpochSeconds(createdAt),
    ]);
    raw.execute('INSERT INTO recipes VALUES (?, ?, ?, ?, ?, ?)', [
      20,
      'Steamed rice',
      'carbBase',
      2.5,
      null,
      driftEpochSeconds(createdAt),
    ]);
    raw.execute('INSERT INTO recipes VALUES (?, ?, ?, ?, ?, ?)', [
      30,
      'Apple glaze',
      'sauce',
      1.0,
      null,
      driftEpochSeconds(createdAt),
    ]);

    // Recipe ingredients (composite PK in v3)
    raw.execute('INSERT INTO recipe_ingredients VALUES (10, 1, 400.0)');
    raw.execute('INSERT INTO recipe_ingredients VALUES (10, 3, 10.0)');
    raw.execute('INSERT INTO recipe_ingredients VALUES (20, 2, 200.0)');
    raw.execute('INSERT INTO recipe_ingredients VALUES (30, 3, 50.0)');

    // Recipe steps
    raw.execute(
      "INSERT INTO recipe_steps VALUES (100, 10, 1, 'Roast', 200, 30, 1)",
    );
    raw.execute(
      "INSERT INTO recipe_steps VALUES (101, 10, 2, 'Rest', NULL, 5, NULL)",
    );
    raw.execute(
      "INSERT INTO recipe_steps VALUES (102, 20, 1, 'Steam', NULL, 20, 2)",
    );

    // Recipe tools (composite PK in v3)
    raw.execute('INSERT INTO recipe_tools VALUES (10, 1)');
    raw.execute('INSERT INTO recipe_tools VALUES (20, 2)');

    // Batch session & items (deliberately non-alphabetical order across ids)
    raw.execute('INSERT INTO batch_sessions VALUES (5, ?, ?, ?)', [
      driftEpochSeconds(cookedOn),
      driftEpochSeconds(cookedOn),
      driftEpochSeconds(coversTo),
    ]);
    raw.execute('INSERT INTO batch_items VALUES (50, 5, 10, 820.0, 600.0)');
    raw.execute('INSERT INTO batch_items VALUES (51, 5, 20, 400.0, 1000.0)');
    raw.execute('INSERT INTO batch_items VALUES (52, 5, 30, 100.0, 100.0)');

    // Meal logs & components (both batch item and fresh ingredient refs,
    // deliberately non-alphabetical order in meal 1)
    raw.execute('INSERT INTO meal_logs VALUES (70, ?, 1, ?)', [
      driftEpochSeconds(monday),
      'training',
    ]);
    raw.execute('INSERT INTO meal_logs VALUES (71, ?, 2, ?)', [
      driftEpochSeconds(monday),
      'training',
    ]);
    raw.execute('INSERT INTO meal_components VALUES (80, 70, 51, NULL, 250.0)');
    raw.execute('INSERT INTO meal_components VALUES (81, 70, NULL, 4, 60.0)');
    raw.execute('INSERT INTO meal_components VALUES (82, 70, 50, NULL, 180.0)');
    raw.execute('INSERT INTO meal_components VALUES (83, 71, NULL, 4, 120.0)');

    // Hydration logs
    raw.execute('INSERT INTO hydration_logs VALUES (90, ?, 500, ?)', [
      driftEpochSeconds(monday),
      driftEpochSeconds(hydro1At),
    ]);
    raw.execute('INSERT INTO hydration_logs VALUES (91, ?, 750, ?)', [
      driftEpochSeconds(monday),
      driftEpochSeconds(hydro2At),
    ]);

    // Day logs (natural PK date in v3)
    raw.execute('INSERT INTO day_logs VALUES (?, 2, 3)', [
      driftEpochSeconds(monday),
    ]);

    // App settings (natural PK key in v3) with int IDs + dangling IDs
    raw.execute('INSERT INTO app_settings VALUES (?, ?)', ['app_locale', 'en']);
    raw.execute('INSERT INTO app_settings VALUES (?, ?)', [
      'active_plan_selection',
      jsonEncode({
        'from': '2026-10-05T00:00:00.000',
        'dayCount': 3,
        'recipeIds': {
          'proteinBase': 10,
          'carbBase': 20,
          'sauce': 9999, // missing -> must be dropped
        },
        'sideGramsPerMeal': {'vegetable': 150.0, 'sauce': 30.0},
        'fresh': [
          {'ingredientId': 4, 'gramsPerMeal': 100.0},
          {'ingredientId': 8888, 'gramsPerMeal': 50.0}, // missing -> drop
        ],
        'leftoverIds': [50, 7777], // 7777 missing -> drop
      }),
    ]);
    raw.execute(
      'INSERT INTO app_settings VALUES (?, ?)',
      ['shopping_checked_ids', '[1, 2, 9999]'], // 9999 missing -> drop
    );

    // Record exact pre-migration row counts per table.
    final beforeCounts = <String, int>{
      for (final table in all16Tables)
        table:
            raw.select('SELECT COUNT(*) AS c FROM "$table"').single['c'] as int,
    };
    for (final table in all16Tables) {
      expect(beforeCounts[table], greaterThan(0), reason: 'seed $table');
    }

    // Record exact pre-migration ordering for stock and meal components.
    final stockOrderBefore = raw
        .select(
          'SELECT r.name FROM batch_items bi '
          'JOIN batch_sessions bs ON bs.id = bi.batch_session_id '
          'JOIN recipes r ON r.id = bi.recipe_id '
          'ORDER BY bs.cooked_on DESC, bi.id DESC',
        )
        .map((r) => r['name'] as String)
        .toList();
    List<(String, double)> componentsBefore(int mealId) => raw
        .select(
          'SELECT COALESCE(r.name, i.name) AS label, mc.grams '
          'FROM meal_components mc '
          'LEFT JOIN batch_items bi ON bi.id = mc.batch_item_id '
          'LEFT JOIN recipes r ON r.id = bi.recipe_id '
          'LEFT JOIN ingredients i ON i.id = mc.ingredient_id '
          'WHERE mc.meal_log_id = ? '
          'ORDER BY mc.id ASC',
          [mealId],
        )
        .map((r) => (r['label'] as String, (r['grams'] as num).toDouble()))
        .toList();
    final meal1ComponentsBefore = componentsBefore(70);
    final meal2ComponentsBefore = componentsBefore(71);

    // Compute expected derived values BEFORE migration from the v3 data:
    // 1) Roast chicken per-100 g cooked nutrition (400 g chicken + 10 g oil, yield 0.75)
    final expectedChickenPer100 = RecipeNutrition([
      const RawIngredient(Nutrients(kcal: 120, proteinG: 22.5, fatG: 2.6), 400),
      const RawIngredient(Nutrients(kcal: 884, fatG: 100), 10),
    ], 0.75).per100Cooked;

    // 2) Day summary for Monday
    final chickenBatchPerG = YieldCalculator([
      const RawIngredient(Nutrients(kcal: 120, proteinG: 22.5, fatG: 2.6), 800),
      const RawIngredient(Nutrients(kcal: 884, fatG: 100), 20),
    ], 600).nutrientsPerCookedGram;
    final riceBatchPerG = YieldCalculator([
      const RawIngredient(
        Nutrients(kcal: 365, proteinG: 7.1, fatG: 0.7, carbsG: 80, fiberG: 1.3),
        400,
      ),
    ], 1000).nutrientsPerCookedGram;
    const bananaPer100 = Nutrients(
      kcal: 89,
      proteinG: 1.1,
      fatG: 0.3,
      carbsG: 22.8,
      fiberG: 2.6,
    );
    final meal1Before =
        riceBatchPerG.scale(250) +
        Nutrients.fromPer100g(bananaPer100, 60) +
        chickenBatchPerG.scale(180);
    final meal2Before = Nutrients.fromPer100g(bananaPer100, 120);
    final engineBefore = NutritionEngine(
      NutritionPlan.exampleDefaults(),
      WeekSchedule.exampleDefaults(),
    );
    final summaryBefore = summarizeDay(
      engineBefore,
      monday,
      meals: [
        (slot: 1, nutrients: meal1Before),
        (slot: 2, nutrients: meal2Before),
      ],
      waterMl: 1250,
      fruitPortions: 2,
      vegPortions: 3,
    );

    // Open with AppDatabase (schema v4) to trigger v3 -> v4 migration!
    final db = AppDatabase(
      NativeDatabase.opened(raw, closeUnderlyingOnClose: false),
    );
    addTearDown(db.close);

    // Trigger open + migration.
    final plan = await db.targetsDao.loadPlan();
    expect(plan, isNotNull);
    expect(raw.select('PRAGMA user_version').single.values.single, 4);

    // PRAGMA foreign_key_check must return no rows.
    expect(raw.select('PRAGMA foreign_key_check'), isEmpty);

    // Same row counts across all 16 tables, and every row has a valid v7 UUID id.
    for (final table in all16Tables) {
      final rows = raw.select('SELECT id FROM "$table"');
      expect(rows.length, beforeCounts[table], reason: 'row count of $table');
      for (final row in rows) {
        final id = row['id'];
        expect(id, isA<String>(), reason: '$table.id must be TEXT');
        expect(
          isValidUuidV7(id as String),
          isTrue,
          reason: '$table.id=$id must be valid UUID v7',
        );
      }
    }

    // Reserved nullable image_path columns exist on recipes and tools.
    final recipeCols = raw
        .select('PRAGMA table_info(recipes)')
        .map((r) => r['name'])
        .toSet();
    final toolCols = raw
        .select('PRAGMA table_info(tools)')
        .map((r) => r['name'])
        .toSet();
    expect(recipeCols, contains('image_path'));
    expect(toolCols, contains('image_path'));

    // Verify relationships: recipes -> ingredients, steps, tools.
    final recipes = await db.select(db.recipes).get();
    final roastChicken = recipes.singleWhere((r) => r.name == 'Roast chicken');
    final steamedRice = recipes.singleWhere((r) => r.name == 'Steamed rice');
    expect(roastChicken.imagePath, isNull);

    final chickenDetail = (await db.recipesDao.getRecipeDetail(
      roastChicken.id,
    ))!;
    expect(
      {for (final l in chickenDetail.ingredients) l.ingredient.name: l.rawG},
      {'Chicken breast': 400.0, 'Olive oil': 10.0},
    );
    expect(chickenDetail.tools.map((t) => t.name).toList(), ['Oven']);
    expect(chickenDetail.steps.map((s) => (s.position, s.technique)).toList(), [
      (1, 'Roast'),
      (2, 'Rest'),
    ]);
    final oven = (await (db.select(
      db.tools,
    )..where((t) => t.name.equals('Oven'))).getSingle());
    expect(oven.imagePath, isNull);
    expect(chickenDetail.steps.first.toolId, oven.id);
    expect(chickenDetail.steps.last.toolId, isNull);

    // Verify derived recipe per-100 g cooked nutrition is identical after migration.
    final chickenPer100After = RecipeNutrition([
      for (final l in chickenDetail.ingredients)
        RawIngredient(l.ingredient.per100g, l.rawG),
    ], chickenDetail.recipe.expectedYieldFactor).per100Cooked;
    expect(chickenPer100After.kcal, closeTo(expectedChickenPer100.kcal, 1e-9));
    expect(
      chickenPer100After.proteinG,
      closeTo(expectedChickenPer100.proteinG, 1e-9),
    );
    expect(chickenPer100After.fatG, closeTo(expectedChickenPer100.fatG, 1e-9));
    expect(
      chickenPer100After.carbsG,
      closeTo(expectedChickenPer100.carbsG, 1e-9),
    );

    // Verify stock and meals (including exact pre-migration ordering) + derived day summary equality.
    final stock = await db.inventoryDao.loadStock();
    expect(stock.map((s) => s.recipeName).toList(), stockOrderBefore);
    final chickenStock = stock.singleWhere(
      (s) => s.recipeName == 'Roast chicken',
    );
    final riceStock = stock.singleWhere((s) => s.recipeName == 'Steamed rice');
    expect(chickenStock.remainingG, closeTo(600 - 180, 1e-9));
    expect(riceStock.remainingG, closeTo(1000 - 250, 1e-9));

    final mealsAfter = await db.mealLogDao.loadDay(monday);
    expect(mealsAfter, hasLength(2));
    expect(
      mealsAfter[0].components.map((c) => (c.label, c.grams)).toList(),
      meal1ComponentsBefore,
    );
    expect(
      mealsAfter[1].components.map((c) => (c.label, c.grams)).toList(),
      meal2ComponentsBefore,
    );

    final scheduleAfter = (await db.targetsDao.loadSchedule())!;
    final engineAfter = NutritionEngine(plan!, scheduleAfter);
    final servingsAfter = await db.mealLogDao.watchServings(monday).first;
    final waterAfter = await db.mealLogDao.watchHydrationMl(monday).first;
    final summaryAfter = summarizeDay(
      engineAfter,
      monday,
      meals: [
        for (final m in mealsAfter) (slot: m.slot, nutrients: m.nutrients),
      ],
      waterMl: waterAfter,
      fruitPortions: servingsAfter.fruit,
      vegPortions: servingsAfter.veg,
    );

    expect(
      summaryAfter.consumed.kcal,
      closeTo(summaryBefore.consumed.kcal, 1e-9),
    );
    expect(
      summaryAfter.consumed.proteinG,
      closeTo(summaryBefore.consumed.proteinG, 1e-9),
    );
    expect(
      summaryAfter.consumed.fatG,
      closeTo(summaryBefore.consumed.fatG, 1e-9),
    );
    expect(
      summaryAfter.consumed.carbsG,
      closeTo(summaryBefore.consumed.carbsG, 1e-9),
    );
    expect(
      summaryAfter.consumed.fiberG,
      closeTo(summaryBefore.consumed.fiberG, 1e-9),
    );
    expect(summaryAfter.water.consumed, summaryBefore.water.consumed);
    expect(summaryAfter.fruit.consumed, summaryBefore.fruit.consumed);
    expect(summaryAfter.veg.consumed, summaryBefore.veg.consumed);
    expect(summaryAfter.kcal.status, summaryBefore.kcal.status);
    expect(summaryAfter.protein.status, summaryBefore.protein.status);

    // Verify app_settings remapped to the exact new UUIDs and dropped dangling entries.
    expect(await db.settingsDao.getSetting('app_locale'), 'en');
    final chickenIng = (await (db.select(
      db.ingredients,
    )..where((i) => i.name.equals('Chicken breast'))).getSingle()).id;
    final riceIng = (await (db.select(
      db.ingredients,
    )..where((i) => i.name.equals('White rice'))).getSingle()).id;
    final bananaIng = (await (db.select(
      db.ingredients,
    )..where((i) => i.name.equals('Banana'))).getSingle()).id;

    final planSettingRaw = await db.settingsDao.getSetting(
      'active_plan_selection',
    );
    final planSelection = PlanSelection.fromJson(
      jsonDecode(planSettingRaw!) as Map<String, dynamic>,
    );
    expect(planSelection.recipeIds, {
      PlanRole.proteinBase: roastChicken.id,
      PlanRole.carbBase: steamedRice.id,
    });
    expect(planSelection.fresh, [FreshSelection(bananaIng, 100.0)]);
    expect(planSelection.leftoverIds, {chickenStock.batchItemId});

    final checkedRaw = await db.settingsDao.getSetting('shopping_checked_ids');
    expect(deserializeShoppingChecked(checkedRaw), {chickenIng, riceIng});

    // Hydration undo preserves pre-migration insertion order (id 91 before 90).
    expect(await db.mealLogDao.undoLastHydration(monday), 750);
    expect(await db.mealLogDao.undoLastHydration(monday), 500);
  });

  test('upgrading a v2 database creates app_settings, migrates to UUIDs, and keeps its data', () async {
    final raw = sqlite3.openInMemory();
    addTearDown(raw.close);
    createLegacySchema(raw, version: 2);
    seedBasicProfileAndSchedule(raw);

    final day = dateOnly(DateTime(2026, 10, 5));
    raw.execute('INSERT INTO hydration_logs VALUES (1, ?, 500, ?)', [
      driftEpochSeconds(day),
      driftEpochSeconds(DateTime(2026, 10, 5, 10)),
    ]);
    raw.execute('INSERT INTO day_logs VALUES (?, 2, 3)', [
      driftEpochSeconds(day),
    ]);

    final upgraded = AppDatabase(
      NativeDatabase.opened(raw, closeUnderlyingOnClose: false),
    );
    addTearDown(upgraded.close);

    await upgraded.settingsDao.setSetting('test_key', 'test_value');
    expect(await upgraded.settingsDao.getSetting('test_key'), 'test_value');

    expect(await upgraded.mealLogDao.watchHydrationMl(day).first, 500);
    final servings = await upgraded.mealLogDao.watchServings(day).first;
    expect(servings.fruit, 2);
    expect(servings.veg, 3);
    expect(raw.select('PRAGMA user_version').single.values.single, 4);
    expect(raw.select('PRAGMA foreign_key_check'), isEmpty);
  });

  test(
    'upgrading a v1 database upgrades all the way to v4 and keeps its data',
    () async {
      final raw = sqlite3.openInMemory();
      addTearDown(raw.close);
      createLegacySchema(raw, version: 1);
      seedBasicProfileAndSchedule(raw);

      final day = dateOnly(DateTime(2026, 10, 5));
      raw.execute('INSERT INTO hydration_logs VALUES (1, ?, 500, ?)', [
        driftEpochSeconds(day),
        driftEpochSeconds(DateTime(2026, 10, 5, 10)),
      ]);
      raw.execute(
        'INSERT INTO ingredients VALUES '
        "(1, 'Chicken breast', 'protein', 0, 0, NULL, 120, 22.5, 2.6, 0, 0)",
      );
      raw.execute('INSERT INTO recipes VALUES (1, ?, ?, 0.75, NULL, ?)', [
        'V1 Chicken',
        'proteinBase',
        driftEpochSeconds(day),
      ]);
      raw.execute('INSERT INTO recipe_ingredients VALUES (1, 1, 500.0)');

      expect(
        raw
            .select(
              "SELECT name FROM sqlite_master WHERE name IN ('day_logs', 'app_settings')",
            )
            .isEmpty,
        isTrue,
      );

      final upgraded = AppDatabase(
        NativeDatabase.opened(raw, closeUnderlyingOnClose: false),
      );
      addTearDown(upgraded.close);

      await upgraded.mealLogDao.adjustServings(day, fruitDelta: 2);
      expect((await upgraded.mealLogDao.watchServings(day).first).fruit, 2);
      expect(await upgraded.mealLogDao.watchHydrationMl(day).first, 500);

      await upgraded.settingsDao.setSetting('test_key', 'test_value');
      expect(await upgraded.settingsDao.getSetting('test_key'), 'test_value');

      expect(await upgraded.targetsDao.loadPlan(), isNotNull);
      final recipe = (await upgraded.select(upgraded.recipes).get()).single;
      expect(recipe.name, 'V1 Chicken');
      expect(isValidUuidV7(recipe.id), isTrue);
      final detail = (await upgraded.recipesDao.getRecipeDetail(recipe.id))!;
      expect(detail.ingredients.single.ingredient.name, 'Chicken breast');
      expect(detail.ingredients.single.rawG, 500.0);

      expect(raw.select('PRAGMA user_version').single.values.single, 4);
      expect(raw.select('PRAGMA foreign_key_check'), isEmpty);
    },
  );
}
