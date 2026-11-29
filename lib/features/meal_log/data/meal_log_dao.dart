import 'package:drift/drift.dart';

import '../../../core/database/app_database.dart';
import '../../../core/database/date_utils.dart';
import '../../../core/database/ingredient_nutrients.dart';
import '../../../core/database/tables.dart';
import '../../../core/ids/uuid.dart';
import '../../../core/nutrition/nutrients.dart';
import '../../inventory/data/batch_nutrition.dart';
import '../../nutrition_targets/domain/day_type.dart';

part 'meal_log_dao.g.dart';

/// Exactly one of [batchItemId] / [ingredientId] must be set.
class MealComponentDraft {
  const MealComponentDraft({
    this.batchItemId,
    this.ingredientId,
    required this.grams,
  });
  final String? batchItemId;
  final String? ingredientId;
  final double grams;
}

class MealComponentView {
  const MealComponentView({
    required this.id,
    required this.batchItemId,
    required this.ingredientId,
    required this.label,
    required this.grams,
    required this.nutrients,
  });
  final String id;
  final String? batchItemId;
  final String? ingredientId;
  final String label;
  final double grams;
  final Nutrients nutrients;
}

class MealView {
  const MealView({
    required this.id,
    required this.date,
    required this.slot,
    required this.dayType,
    required this.components,
  });
  final String id;
  final DateTime date;
  final int slot;
  final DayType dayType;
  final List<MealComponentView> components;

  Nutrients get nutrients => Nutrients.sum(components.map((c) => c.nutrients));
}

/// Fruit and vegetable portions logged for one day.
class DayServings {
  const DayServings({this.fruit = 0, this.veg = 0});

  final int fruit;
  final int veg;

  @override
  bool operator ==(Object other) =>
      other is DayServings && other.fruit == fruit && other.veg == veg;

  @override
  int get hashCode => Object.hash(fruit, veg);
}

@DriftAccessor(
  tables: [
    MealLogs,
    MealComponents,
    HydrationLogs,
    DayLogs,
    BatchItems,
    Recipes,
    RecipeIngredients,
    Ingredients,
  ],
)
class MealLogDao extends DatabaseAccessor<AppDatabase> with _$MealLogDaoMixin {
  MealLogDao(super.db);

  /// Creates the meal for `(date, slot)` or replaces its components.
  Future<String> upsertMeal({
    required DateTime date,
    required int slot,
    required DayType dayType,
    required List<MealComponentDraft> components,
  }) => transaction(() async {
    final day = dateOnly(date);
    final existing =
        await (select(mealLogs)
              ..where((m) => m.date.equals(day) & m.slot.equals(slot)))
            .getSingleOrNull();
    final String id;
    if (existing == null) {
      id = newUuid();
      await into(mealLogs).insert(
        MealLogsCompanion.insert(
          id: Value(id),
          date: day,
          slot: slot,
          dayType: dayType,
        ),
      );
    } else {
      id = existing.id;
      await (update(mealLogs)..where((m) => m.id.equals(id))).write(
        MealLogsCompanion(dayType: Value(dayType)),
      );
      await (delete(mealComponents)..where((c) => c.mealLogId.equals(id))).go();
    }
    await batch((b) {
      b.insertAll(mealComponents, [
        for (final c in components)
          MealComponentsCompanion.insert(
            id: Value(newUuid()),
            mealLogId: id,
            batchItemId: Value(c.batchItemId),
            ingredientId: Value(c.ingredientId),
            grams: c.grams,
          ),
      ]);
    });
    return id;
  });

  Future<int> deleteMeal(DateTime date, int slot) => (delete(
    mealLogs,
  )..where((m) => m.date.equals(dateOnly(date)) & m.slot.equals(slot))).go();

  Stream<List<MealView>> watchDay(DateTime date) => customSelect(
    // Drift shares streams by SQL text alone, so every watcher needs its own.
    'SELECT 1 AS watch_day',
    readsFrom: {
      mealLogs,
      mealComponents,
      batchItems,
      recipes,
      recipeIngredients,
      ingredients,
    },
  ).watch().asyncMap((_) => loadDay(date));

  Future<List<MealView>> loadDay(DateTime date) async {
    final meals =
        await (select(mealLogs)
              ..where((m) => m.date.equals(dateOnly(date)))
              ..orderBy([(m) => OrderingTerm.asc(m.slot)]))
            .get();
    if (meals.isEmpty) return const [];

    final components =
        await (select(mealComponents)
              ..where((c) => c.mealLogId.isIn(meals.map((m) => m.id)))
              ..orderBy([(c) => OrderingTerm.asc(c.id)]))
            .get();

    final batchIds = {
      for (final c in components)
        if (c.batchItemId != null) c.batchItemId!,
    };
    final items = batchIds.isEmpty
        ? <BatchItem>[]
        : await (select(batchItems)..where((i) => i.id.isIn(batchIds))).get();
    final perGram = await nutrientsPerCookedGramByBatchItem(
      attachedDatabase,
      items,
    );
    final recipeNames = <String, String>{
      for (final r in await (select(
        recipes,
      )..where((r) => r.id.isIn(items.map((i) => i.recipeId)))).get())
        r.id: r.name,
    };
    final itemRecipe = {for (final i in items) i.id: i.recipeId};

    final ingredientIds = {
      for (final c in components)
        if (c.ingredientId != null) c.ingredientId!,
    };
    final foods = {
      for (final i in await (select(
        ingredients,
      )..where((i) => i.id.isIn(ingredientIds))).get())
        i.id: i,
    };

    MealComponentView view(MealComponent c) {
      if (c.batchItemId != null) {
        return MealComponentView(
          id: c.id,
          batchItemId: c.batchItemId,
          ingredientId: null,
          label: recipeNames[itemRecipe[c.batchItemId]] ?? '',
          grams: c.grams,
          nutrients: (perGram[c.batchItemId] ?? Nutrients.zero).scale(c.grams),
        );
      }
      final food = foods[c.ingredientId]!;
      return MealComponentView(
        id: c.id,
        batchItemId: null,
        ingredientId: c.ingredientId,
        label: food.name,
        grams: c.grams,
        nutrients: Nutrients.fromPer100g(food.per100g, c.grams),
      );
    }

    return [
      for (final m in meals)
        MealView(
          id: m.id,
          date: m.date,
          slot: m.slot,
          dayType: m.dayType,
          components: [
            for (final c in components)
              if (c.mealLogId == m.id) view(c),
          ],
        ),
    ];
  }

  Future<String> addHydration(DateTime date, int ml, {DateTime? loggedAt}) =>
      transaction(() async {
        final day = dateOnly(date);
        var stamp = loggedAt ?? DateTime.now();
        if (loggedAt == null) {
          // Ensure strictly increasing timestamps at whole-second resolution so
          // undoLastHydration deterministically removes the latest entry even
          // when multiple entries are logged within the same second.
          final latest =
              await (select(hydrationLogs)
                    ..where((h) => h.date.equals(day))
                    ..orderBy([(h) => OrderingTerm.desc(h.loggedAt)])
                    ..limit(1))
                  .getSingleOrNull();
          if (latest != null) {
            final latestSec = latest.loggedAt.millisecondsSinceEpoch ~/ 1000;
            final stampSec = stamp.millisecondsSinceEpoch ~/ 1000;
            if (stampSec <= latestSec) {
              stamp = DateTime.fromMillisecondsSinceEpoch(
                (latestSec + 1) * 1000,
              );
            }
          }
        }
        final id = newUuid();
        await into(hydrationLogs).insert(
          HydrationLogsCompanion.insert(
            id: Value(id),
            date: day,
            ml: ml,
            loggedAt: Value(stamp),
          ),
        );
        return id;
      });

  Stream<int> watchHydrationMl(DateTime date) {
    final total = hydrationLogs.ml.sum();
    return (selectOnly(hydrationLogs)
          ..addColumns([total])
          ..where(hydrationLogs.date.equals(dateOnly(date))))
        .watchSingle()
        .map((row) => row.read(total) ?? 0);
  }

  /// Removes the most recent hydration entry of [date]; returns the removed
  /// amount in ml, or null when the day has none.
  Future<int?> undoLastHydration(DateTime date) => transaction(() async {
    final last =
        await (select(hydrationLogs)
              ..where((h) => h.date.equals(dateOnly(date)))
              ..orderBy([
                (h) => OrderingTerm.desc(h.loggedAt),
                (h) => OrderingTerm.desc(h.id),
              ])
              ..limit(1))
            .getSingleOrNull();
    if (last == null) return null;
    await (delete(hydrationLogs)..where((h) => h.id.equals(last.id))).go();
    return last.ml;
  });

  Stream<DayServings> watchServings(DateTime date) =>
      (select(
        dayLogs,
      )..where((d) => d.date.equals(dateOnly(date)))).watchSingleOrNull().map(
        (row) => row == null
            ? const DayServings()
            : DayServings(fruit: row.fruitPortions, veg: row.vegPortions),
      );

  /// Adds the (possibly negative) deltas to the day's portions, never going
  /// below zero, creating the row on first use.
  Future<void> adjustServings(
    DateTime date, {
    int fruitDelta = 0,
    int vegDelta = 0,
  }) => transaction(() async {
    final day = dateOnly(date);
    final row = await (select(
      dayLogs,
    )..where((d) => d.date.equals(day))).getSingleOrNull();
    final fruit = ((row?.fruitPortions ?? 0) + fruitDelta).clamp(0, 999);
    final veg = ((row?.vegPortions ?? 0) + vegDelta).clamp(0, 999);
    if (row != null) {
      await (update(dayLogs)..where((d) => d.id.equals(row.id))).write(
        DayLogsCompanion(fruitPortions: Value(fruit), vegPortions: Value(veg)),
      );
    } else {
      await into(dayLogs).insert(
        DayLogsCompanion.insert(
          id: Value(newUuid()),
          date: day,
          fruitPortions: Value(fruit),
          vegPortions: Value(veg),
        ),
      );
    }
  });
}
