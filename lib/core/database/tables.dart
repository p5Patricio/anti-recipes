import 'package:drift/drift.dart';

import '../../features/nutrition_targets/domain/day_type.dart';
import '../../features/recipes/domain/recipe_kind.dart';
import '../ids/uuid.dart';

/// Single-row profile holding the daily macro targets.
class UserProfiles extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  RealColumn get bodyWeightKg => real().nullable()();
  RealColumn get proteinGPerDay => real()();
  RealColumn get fatGPerDay => real()();
  IntColumn get mealsPerDay => integer()();
  RealColumn get proteinPerMealMin => real()();
  RealColumn get proteinPerMealMax => real()();

  @override
  Set<Column> get primaryKey => {id};
}

class DayTypeTargetRows extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  TextColumn get dayType => textEnum<DayType>().unique()();
  RealColumn get kcalMin => real()();
  RealColumn get kcalMax => real()();
  RealColumn get carbsMin => real()();
  RealColumn get carbsMax => real()();
  RealColumn get fiberMin => real()();
  RealColumn get fiberMax => real()();
  RealColumn get waterMlMin => real()();
  RealColumn get waterMlMax => real()();
  RealColumn get fruitMin => real()();
  RealColumn get fruitMax => real()();
  RealColumn get vegMin => real()();
  RealColumn get vegMax => real()();

  @override
  Set<Column> get primaryKey => {id};
}

class WeekScheduleEntries extends Table {
  TextColumn get id => text().clientDefault(newUuid)();

  /// 1 = Monday .. 7 = Sunday.
  IntColumn get weekday =>
      // ignore: recursive_getters
      integer().unique().check(weekday.isBetweenValues(1, 7))();
  TextColumn get dayType => textEnum<DayType>()();

  @override
  Set<Column> get primaryKey => {id};
}

/// Raw nutrient values per 100 g.
class Ingredients extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  TextColumn get name => text().unique()();
  TextColumn get category => text()();
  BoolColumn get isFruit => boolean().withDefault(const Constant(false))();
  BoolColumn get isVegetable => boolean().withDefault(const Constant(false))();
  RealColumn get servingG => real().nullable()();
  RealColumn get kcal100 => real()();
  RealColumn get protein100 => real()();
  RealColumn get fat100 => real()();
  RealColumn get carbs100 => real()();
  RealColumn get fiber100 => real()();

  @override
  Set<Column> get primaryKey => {id};
}

class Tools extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  TextColumn get name => text().unique()();
  TextColumn get imagePath => text().nullable()();

  @override
  Set<Column> get primaryKey => {id};
}

class Recipes extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  TextColumn get name => text()();
  TextColumn get kind => textEnum<RecipeKind>()();
  RealColumn get expectedYieldFactor =>
      real().withDefault(const Constant(1.0))();
  TextColumn get notes => text().nullable()();
  DateTimeColumn get createdAt => dateTime().withDefault(currentDateAndTime)();
  TextColumn get imagePath => text().nullable()();

  @override
  Set<Column> get primaryKey => {id};
}

class RecipeIngredients extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  TextColumn get recipeId =>
      text().references(Recipes, #id, onDelete: KeyAction.cascade)();
  TextColumn get ingredientId =>
      text().references(Ingredients, #id, onDelete: KeyAction.restrict)();
  RealColumn get rawG => real()();

  @override
  Set<Column> get primaryKey => {id};

  @override
  List<Set<Column>> get uniqueKeys => [
    {recipeId, ingredientId},
  ];
}

class RecipeSteps extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  TextColumn get recipeId =>
      text().references(Recipes, #id, onDelete: KeyAction.cascade)();
  IntColumn get position => integer()();
  TextColumn get technique => text()();
  IntColumn get tempC => integer().nullable()();
  IntColumn get minutes => integer().nullable()();
  TextColumn get toolId =>
      text().nullable().references(Tools, #id, onDelete: KeyAction.setNull)();

  @override
  Set<Column> get primaryKey => {id};
}

class RecipeTools extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  TextColumn get recipeId =>
      text().references(Recipes, #id, onDelete: KeyAction.cascade)();
  TextColumn get toolId =>
      text().references(Tools, #id, onDelete: KeyAction.cascade)();

  @override
  Set<Column> get primaryKey => {id};

  @override
  List<Set<Column>> get uniqueKeys => [
    {recipeId, toolId},
  ];
}

class BatchSessions extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  DateTimeColumn get cookedOn => dateTime()();
  DateTimeColumn get coversFrom => dateTime()();
  DateTimeColumn get coversTo => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class BatchItems extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  TextColumn get batchSessionId =>
      text().references(BatchSessions, #id, onDelete: KeyAction.cascade)();
  TextColumn get recipeId =>
      text().references(Recipes, #id, onDelete: KeyAction.restrict)();
  RealColumn get rawTotalG => real()();
  RealColumn get cookedTotalG => real()();

  @override
  Set<Column> get primaryKey => {id};
}

class MealLogs extends Table {
  TextColumn get id => text().clientDefault(newUuid)();

  /// Local midnight of the calendar day (see `dateOnly`).
  DateTimeColumn get date => dateTime()();
  // ignore: recursive_getters
  IntColumn get slot => integer().check(slot.isBetweenValues(1, 3))();

  /// Day type snapshot taken when the meal was logged.
  TextColumn get dayType => textEnum<DayType>()();

  @override
  Set<Column> get primaryKey => {id};

  @override
  List<Set<Column>> get uniqueKeys => [
    {date, slot},
  ];
}

class MealComponents extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  TextColumn get mealLogId =>
      text().references(MealLogs, #id, onDelete: KeyAction.cascade)();
  TextColumn get batchItemId => text().nullable().references(
    BatchItems,
    #id,
    onDelete: KeyAction.restrict,
  )();
  TextColumn get ingredientId => text().nullable().references(
    Ingredients,
    #id,
    onDelete: KeyAction.restrict,
  )();
  RealColumn get grams => real()();

  @override
  Set<Column> get primaryKey => {id};

  @override
  List<String> get customConstraints => [
    'CHECK ((batch_item_id IS NULL) <> (ingredient_id IS NULL))',
  ];
}

class HydrationLogs extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  DateTimeColumn get date => dateTime()();
  IntColumn get ml => integer()();
  DateTimeColumn get loggedAt => dateTime().withDefault(currentDateAndTime)();

  @override
  Set<Column> get primaryKey => {id};
}

/// Per-day counters that are not tied to a logged meal (fruit and vegetable
/// portions). A row exists only once the day was touched.
class DayLogs extends Table {
  TextColumn get id => text().clientDefault(newUuid)();

  /// Local midnight of the calendar day (see `dateOnly`).
  DateTimeColumn get date => dateTime().unique()();
  IntColumn get fruitPortions => integer().withDefault(const Constant(0))();
  IntColumn get vegPortions => integer().withDefault(const Constant(0))();

  @override
  Set<Column> get primaryKey => {id};
}

/// Key-value store for app settings, user preferences, and UI session state
/// (e.g. active plan selection, shopping checklist, onboarding status, theme mode).
class AppSettings extends Table {
  TextColumn get id => text().clientDefault(newUuid)();
  TextColumn get key => text().unique()();
  TextColumn get value => text()();

  @override
  Set<Column> get primaryKey => {id};
}
