import 'package:anti_recipes/core/database/app_database.dart';
import 'package:anti_recipes/features/meal_log/data/meal_log_dao.dart';
import 'package:anti_recipes/features/nutrition_targets/domain/day_type.dart';
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../../helpers/db_seed.dart';

void main() {
  late AppDatabase db;
  final day = DateTime(2026, 10, 5);

  setUp(() => db = AppDatabase(NativeDatabase.memory()));
  tearDown(() => db.close());

  group('servings', () {
    test('an untouched day has no portions', () async {
      expect(await db.mealLogDao.watchServings(day).first, const DayServings());
      expect(await db.select(db.dayLogs).get(), isEmpty);
    });

    test('adjusting creates the row and increments each kind', () async {
      await db.mealLogDao.adjustServings(day, fruitDelta: 1);
      await db.mealLogDao.adjustServings(day, vegDelta: 2);
      await db.mealLogDao.adjustServings(
        DateTime(2026, 10, 5, 18, 30),
        fruitDelta: 1,
      );

      expect(
        await db.mealLogDao.watchServings(day).first,
        const DayServings(fruit: 2, veg: 2),
      );
      expect(await db.select(db.dayLogs).get(), hasLength(1));
    });

    test('portions never go below zero and days are independent', () async {
      await db.mealLogDao.adjustServings(day, fruitDelta: 1);
      await db.mealLogDao.adjustServings(day, fruitDelta: -3, vegDelta: -1);

      expect(await db.mealLogDao.watchServings(day).first, const DayServings());
      expect(
        await db.mealLogDao.watchServings(DateTime(2026, 10, 6)).first,
        const DayServings(),
      );
    });

    test('the stream re-emits after a change', () async {
      final emitted = <DayServings>[];
      final sub = db.mealLogDao.watchServings(day).listen(emitted.add);
      addTearDown(sub.cancel);
      await pumpEventQueue();
      await db.mealLogDao.adjustServings(day, vegDelta: 1);
      await pumpEventQueue();

      expect(emitted.last, const DayServings(veg: 1));
    });
  });

  group('undo hydration', () {
    test(
      'removes the most recent entry of the day and returns its ml',
      () async {
        await db.mealLogDao.addHydration(day, 250);
        await db.mealLogDao.addHydration(day, 500);
        await db.mealLogDao.addHydration(DateTime(2026, 10, 6), 750);

        expect(await db.mealLogDao.undoLastHydration(day), 500);
        expect(await db.mealLogDao.watchHydrationMl(day).first, 250);
        expect(await db.mealLogDao.undoLastHydration(day), 250);
        expect(await db.mealLogDao.watchHydrationMl(day).first, 0);
        // The next day was never touched.
        expect(
          await db.mealLogDao.watchHydrationMl(DateTime(2026, 10, 6)).first,
          750,
        );
      },
    );

    test('returns null when the day has nothing logged', () async {
      expect(await db.mealLogDao.undoLastHydration(day), isNull);
    });

    test('two entries logged within the same millisecond store real timestamps '
        'and undo removes the most recently inserted one', () async {
      // Explicit identical timestamp (same millisecond).
      final exactStamp = DateTime(2026, 10, 5, 14, 30, 0);
      final firstId = await db.mealLogDao.addHydration(
        day,
        250,
        loggedAt: exactStamp,
      );
      final secondId = await db.mealLogDao.addHydration(
        day,
        500,
        loggedAt: exactStamp,
      );

      final rows = await db.select(db.hydrationLogs).get();
      final byId = {for (final r in rows) r.id: r};
      expect(byId[firstId]!.loggedAt, exactStamp);
      expect(byId[secondId]!.loggedAt, exactStamp);
      expect(secondId.compareTo(firstId), greaterThan(0));

      expect(await db.mealLogDao.undoLastHydration(day), 500);
      expect(await db.mealLogDao.undoLastHydration(day), 250);

      // Default DateTime.now() back-to-back calls must not bump timestamps
      // into future seconds.
      final otherDay = DateTime(2026, 10, 7);
      final beforeSec = DateTime.now().millisecondsSinceEpoch ~/ 1000;
      final rapid1 = await db.mealLogDao.addHydration(otherDay, 200);
      final rapid2 = await db.mealLogDao.addHydration(otherDay, 350);
      final afterSec = DateTime.now().millisecondsSinceEpoch ~/ 1000;

      final rapidRows = await db.select(db.hydrationLogs).get();
      final rapidById = {for (final r in rapidRows) r.id: r};
      for (final id in [rapid1, rapid2]) {
        final storedSec =
            rapidById[id]!.loggedAt.millisecondsSinceEpoch ~/ 1000;
        expect(storedSec, inInclusiveRange(beforeSec, afterSec));
      }
      expect(await db.mealLogDao.undoLastHydration(otherDay), 350);
      expect(await db.mealLogDao.undoLastHydration(otherDay), 200);
    });
  });

  group('loadDay ordering', () {
    test('returns meal components in insertion order', () async {
      final chickenRecipe = await seedRecipe(db, 'Roast chicken');
      final riceRecipe = await seedRecipe(db, 'Steamed rice');
      final chickenBatch = await seedBatchItem(db, chickenRecipe);
      final riceBatch = await seedBatchItem(db, riceRecipe);

      final allIngredients = await db.select(db.ingredients).get();
      String ingId(String name) =>
          allIngredients.singleWhere((i) => i.name == name).id;

      // Deliberately non-alphabetical order mixing fresh and batch components.
      await db.mealLogDao.upsertMeal(
        date: day,
        slot: 1,
        dayType: DayType.training,
        components: [
          MealComponentDraft(ingredientId: ingId('Olive oil'), grams: 10),
          MealComponentDraft(batchItemId: chickenBatch, grams: 180),
          MealComponentDraft(ingredientId: ingId('Banana'), grams: 120),
          MealComponentDraft(batchItemId: riceBatch, grams: 240),
          MealComponentDraft(ingredientId: ingId('Apple'), grams: 150),
        ],
      );

      final meals = await db.mealLogDao.loadDay(day);
      expect(meals, hasLength(1));
      expect(meals.single.components.map((c) => c.label).toList(), [
        'Olive oil',
        'Roast chicken',
        'Banana',
        'Steamed rice',
        'Apple',
      ]);
    });
  });

  test('watchDay keeps emitting while other watchers are active', () async {
    // Drift shares streams that have identical SQL; the watchers must not
    // collapse into the first one that was opened.
    final plan = db.targetsDao.watchPlan().listen((_) {});
    final stock = db.inventoryDao.watchStock().listen((_) {});
    addTearDown(plan.cancel);
    addTearDown(stock.cancel);
    final counts = <int>[];
    final sub = db.mealLogDao.watchDay(day).listen((m) => counts.add(m.length));
    addTearDown(sub.cancel);
    await pumpEventQueue();

    await db.mealLogDao.upsertMeal(
      date: day,
      slot: 1,
      dayType: DayType.training,
      components: const [],
    );
    await pumpEventQueue();

    expect(counts, [0, 1]);
  });
}
