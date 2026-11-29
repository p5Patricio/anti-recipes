import 'package:drift/drift.dart';

import '../../../core/database/app_database.dart';
import '../../../core/database/tables.dart';
import '../../../core/ids/uuid.dart';
import '../../../core/nutrition/range.dart';
import '../domain/day_type.dart';
import '../domain/nutrition_plan.dart';

part 'targets_dao.g.dart';

@DriftAccessor(tables: [UserProfiles, DayTypeTargetRows, WeekScheduleEntries])
class TargetsDao extends DatabaseAccessor<AppDatabase> with _$TargetsDaoMixin {
  TargetsDao(super.db);

  Future<UserProfile?> _loadProfile() =>
      (select(userProfiles)..limit(1)).getSingleOrNull();

  /// Null until a profile and a row for every [DayType] exist.
  Future<NutritionPlan?> loadPlan() async {
    final profile = await _loadProfile();
    final rows = await select(dayTypeTargetRows).get();
    if (profile == null || rows.length != DayType.values.length) return null;
    return NutritionPlan(
      proteinGPerDay: profile.proteinGPerDay,
      fatGPerDay: profile.fatGPerDay,
      mealsPerDay: profile.mealsPerDay,
      proteinPerMeal: Range(
        profile.proteinPerMealMin,
        profile.proteinPerMealMax,
      ),
      dayTypes: {
        for (final r in rows)
          r.dayType: DayTypeTargets(
            kcal: Range(r.kcalMin, r.kcalMax),
            carbs: Range(r.carbsMin, r.carbsMax),
            fiber: Range(r.fiberMin, r.fiberMax),
            waterMl: Range(r.waterMlMin, r.waterMlMax),
            fruitPortions: Range(r.fruitMin, r.fruitMax),
            vegPortions: Range(r.vegMin, r.vegMax),
          ),
      },
    );
  }

  /// Re-emits whenever the profile or any day-type row changes.
  Stream<NutritionPlan?> watchPlan() => customSelect(
    // Drift shares streams by SQL text alone, so every watcher needs its own.
    'SELECT 1 AS watch_plan',
    readsFrom: {userProfiles, dayTypeTargetRows},
  ).watch().asyncMap((_) => loadPlan());

  Future<void> savePlan(NutritionPlan plan) => transaction(() async {
    final existingProfile = await _loadProfile();
    if (existingProfile != null) {
      await (update(
        userProfiles,
      )..where((p) => p.id.equals(existingProfile.id))).write(
        UserProfilesCompanion(
          proteinGPerDay: Value(plan.proteinGPerDay),
          fatGPerDay: Value(plan.fatGPerDay),
          mealsPerDay: Value(plan.mealsPerDay),
          proteinPerMealMin: Value(plan.proteinPerMeal.min),
          proteinPerMealMax: Value(plan.proteinPerMeal.max),
        ),
      );
    } else {
      await into(userProfiles).insert(
        UserProfilesCompanion.insert(
          id: Value(newUuid()),
          proteinGPerDay: plan.proteinGPerDay,
          fatGPerDay: plan.fatGPerDay,
          mealsPerDay: plan.mealsPerDay,
          proteinPerMealMin: plan.proteinPerMeal.min,
          proteinPerMealMax: plan.proteinPerMeal.max,
        ),
      );
    }
    for (final entry in plan.dayTypes.entries) {
      final t = entry.value;
      final existing = await (select(
        dayTypeTargetRows,
      )..where((r) => r.dayType.equalsValue(entry.key))).getSingleOrNull();
      if (existing != null) {
        await (update(
          dayTypeTargetRows,
        )..where((r) => r.id.equals(existing.id))).write(
          DayTypeTargetRowsCompanion(
            kcalMin: Value(t.kcal.min),
            kcalMax: Value(t.kcal.max),
            carbsMin: Value(t.carbs.min),
            carbsMax: Value(t.carbs.max),
            fiberMin: Value(t.fiber.min),
            fiberMax: Value(t.fiber.max),
            waterMlMin: Value(t.waterMl.min),
            waterMlMax: Value(t.waterMl.max),
            fruitMin: Value(t.fruitPortions.min),
            fruitMax: Value(t.fruitPortions.max),
            vegMin: Value(t.vegPortions.min),
            vegMax: Value(t.vegPortions.max),
          ),
        );
      } else {
        await into(dayTypeTargetRows).insert(
          DayTypeTargetRowsCompanion.insert(
            id: Value(newUuid()),
            dayType: entry.key,
            kcalMin: t.kcal.min,
            kcalMax: t.kcal.max,
            carbsMin: t.carbs.min,
            carbsMax: t.carbs.max,
            fiberMin: t.fiber.min,
            fiberMax: t.fiber.max,
            waterMlMin: t.waterMl.min,
            waterMlMax: t.waterMl.max,
            fruitMin: t.fruitPortions.min,
            fruitMax: t.fruitPortions.max,
            vegMin: t.vegPortions.min,
            vegMax: t.vegPortions.max,
          ),
        );
      }
    }
  });

  Future<double?> loadBodyWeightKg() async =>
      (await _loadProfile())?.bodyWeightKg;

  Future<void> saveBodyWeightKg(double? kg) async {
    final existing = await _loadProfile();
    if (existing == null) return;
    await (update(userProfiles)..where((p) => p.id.equals(existing.id))).write(
      UserProfilesCompanion(bodyWeightKg: Value(kg)),
    );
  }

  Future<WeekSchedule?> loadSchedule() async =>
      _toSchedule(await select(weekScheduleEntries).get());

  Stream<WeekSchedule?> watchSchedule() =>
      select(weekScheduleEntries).watch().map(_toSchedule);

  WeekSchedule? _toSchedule(List<WeekScheduleEntry> rows) => rows.length != 7
      ? null
      : WeekSchedule({for (final r in rows) r.weekday: r.dayType});

  Future<void> saveSchedule(WeekSchedule schedule) => transaction(() async {
    for (final e in schedule.days.entries) {
      final existing = await (select(
        weekScheduleEntries,
      )..where((w) => w.weekday.equals(e.key))).getSingleOrNull();
      if (existing != null) {
        await (update(weekScheduleEntries)
              ..where((w) => w.id.equals(existing.id)))
            .write(WeekScheduleEntriesCompanion(dayType: Value(e.value)));
      } else {
        await into(weekScheduleEntries).insert(
          WeekScheduleEntriesCompanion.insert(
            id: Value(newUuid()),
            weekday: e.key,
            dayType: e.value,
          ),
        );
      }
    }
  });
}
