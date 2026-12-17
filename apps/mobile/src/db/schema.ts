import { sql } from 'drizzle-orm';
import {
  check,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import type {
  DayType,
  EntityName,
  EntityRowMap,
  RecipeKind,
} from '@anti-recipes/shared';

const baseColumns = () => ({
  id: text('id').primaryKey(),
  updatedAt: integer('updated_at').notNull(),
  deletedAt: integer('deleted_at'),
});

export const userProfiles = sqliteTable('user_profiles', {
  ...baseColumns(),
  bodyWeightKg: real('body_weight_kg'),
  proteinGPerDay: real('protein_g_per_day').notNull(),
  fatGPerDay: real('fat_g_per_day').notNull(),
  mealsPerDay: integer('meals_per_day').notNull(),
  proteinPerMealMin: real('protein_per_meal_min').notNull(),
  proteinPerMealMax: real('protein_per_meal_max').notNull(),
});

export const dayTypeTargets = sqliteTable(
  'day_type_targets',
  {
    ...baseColumns(),
    dayType: text('day_type').$type<DayType>().notNull(),
    kcalMin: real('kcal_min').notNull(),
    kcalMax: real('kcal_max').notNull(),
    carbsMin: real('carbs_min').notNull(),
    carbsMax: real('carbs_max').notNull(),
    fiberMin: real('fiber_min').notNull(),
    fiberMax: real('fiber_max').notNull(),
    waterMlMin: real('water_ml_min').notNull(),
    waterMlMax: real('water_ml_max').notNull(),
    fruitMin: real('fruit_min').notNull(),
    fruitMax: real('fruit_max').notNull(),
    vegMin: real('veg_min').notNull(),
    vegMax: real('veg_max').notNull(),
  },
  (t) => [
    uniqueIndex('idx_day_type_targets_active')
      .on(t.dayType)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const weekSchedule = sqliteTable(
  'week_schedule',
  {
    ...baseColumns(),
    weekday: integer('weekday').notNull(),
    dayType: text('day_type').$type<DayType>().notNull(),
  },
  (t) => [
    uniqueIndex('idx_week_schedule_active')
      .on(t.weekday)
      .where(sql`${t.deletedAt} IS NULL`),
    check('chk_week_schedule_weekday', sql`${t.weekday} BETWEEN 1 AND 7`),
  ],
);

export const ingredients = sqliteTable(
  'ingredients',
  {
    ...baseColumns(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    isFruit: integer('is_fruit', { mode: 'boolean' }).notNull().default(false),
    isVegetable: integer('is_vegetable', { mode: 'boolean' })
      .notNull()
      .default(false),
    servingG: real('serving_g'),
    kcal100: real('kcal_100').notNull(),
    protein100: real('protein_100').notNull(),
    fat100: real('fat_100').notNull(),
    carbs100: real('carbs_100').notNull(),
    fiber100: real('fiber_100').notNull(),
  },
  (t) => [
    uniqueIndex('idx_ingredients_name_active')
      .on(t.name)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const tools = sqliteTable(
  'tools',
  {
    ...baseColumns(),
    name: text('name').notNull(),
    imagePath: text('image_path'),
  },
  (t) => [
    uniqueIndex('idx_tools_name_active')
      .on(t.name)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const recipes = sqliteTable('recipes', {
  ...baseColumns(),
  name: text('name').notNull(),
  kind: text('kind').$type<RecipeKind>().notNull(),
  expectedYieldFactor: real('expected_yield_factor').notNull().default(1.0),
  notes: text('notes'),
  imagePath: text('image_path'),
  createdAt: text('created_at').notNull(),
});

export const recipeIngredients = sqliteTable(
  'recipe_ingredients',
  {
    ...baseColumns(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id),
    ingredientId: text('ingredient_id')
      .notNull()
      .references(() => ingredients.id),
    rawG: real('raw_g').notNull(),
  },
  (t) => [
    uniqueIndex('idx_recipe_ingredients_active')
      .on(t.recipeId, t.ingredientId)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const recipeSteps = sqliteTable('recipe_steps', {
  ...baseColumns(),
  recipeId: text('recipe_id')
    .notNull()
    .references(() => recipes.id),
  position: integer('position').notNull(),
  technique: text('technique').notNull(),
  tempC: integer('temp_c'),
  minutes: integer('minutes'),
  toolId: text('tool_id').references(() => tools.id),
});

export const recipeTools = sqliteTable(
  'recipe_tools',
  {
    ...baseColumns(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id),
    toolId: text('tool_id')
      .notNull()
      .references(() => tools.id),
  },
  (t) => [
    uniqueIndex('idx_recipe_tools_active')
      .on(t.recipeId, t.toolId)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const batchSessions = sqliteTable('batch_sessions', {
  ...baseColumns(),
  cookedOn: text('cooked_on').notNull(),
  coversFrom: text('covers_from').notNull(),
  coversTo: text('covers_to').notNull(),
});

export const batchItems = sqliteTable('batch_items', {
  ...baseColumns(),
  batchSessionId: text('batch_session_id')
    .notNull()
    .references(() => batchSessions.id),
  recipeId: text('recipe_id')
    .notNull()
    .references(() => recipes.id),
  rawTotalG: real('raw_total_g').notNull(),
  cookedTotalG: real('cooked_total_g').notNull(),
});

export const mealLogs = sqliteTable(
  'meal_logs',
  {
    ...baseColumns(),
    date: text('date').notNull(),
    slot: integer('slot').notNull(),
    dayType: text('day_type').$type<DayType>().notNull(),
  },
  (t) => [
    uniqueIndex('idx_meal_logs_date_slot_active')
      .on(t.date, t.slot)
      .where(sql`${t.deletedAt} IS NULL`),
    check('chk_meal_logs_slot', sql`${t.slot} BETWEEN 1 AND 3`),
  ],
);

export const mealComponents = sqliteTable(
  'meal_components',
  {
    ...baseColumns(),
    mealLogId: text('meal_log_id')
      .notNull()
      .references(() => mealLogs.id),
    batchItemId: text('batch_item_id').references(() => batchItems.id),
    ingredientId: text('ingredient_id').references(() => ingredients.id),
    grams: real('grams').notNull(),
  },
  (t) => [
    check(
      'chk_meal_components_source',
      sql`(${t.batchItemId} IS NULL) <> (${t.ingredientId} IS NULL)`,
    ),
  ],
);

export const hydrationLogs = sqliteTable('hydration_logs', {
  ...baseColumns(),
  date: text('date').notNull(),
  ml: integer('ml').notNull(),
  loggedAt: text('logged_at').notNull(),
});

export const dayLogs = sqliteTable(
  'day_logs',
  {
    ...baseColumns(),
    date: text('date').notNull(),
    fruitPortions: integer('fruit_portions').notNull().default(0),
    vegPortions: integer('veg_portions').notNull().default(0),
  },
  (t) => [
    uniqueIndex('idx_day_logs_date_active')
      .on(t.date)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const appSettings = sqliteTable(
  'app_settings',
  {
    ...baseColumns(),
    key: text('key').notNull(),
    value: text('value').notNull(),
  },
  (t) => [
    uniqueIndex('idx_app_settings_key_active')
      .on(t.key)
      .where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const outbox = sqliteTable(
  'outbox',
  {
    entity: text('entity').$type<EntityName>().notNull(),
    id: text('id').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.entity, t.id] })],
);

export const ENTITY_TABLES = {
  userProfiles,
  dayTypeTargets,
  weekSchedule,
  ingredients,
  tools,
  recipes,
  recipeIngredients,
  recipeSteps,
  recipeTools,
  batchSessions,
  batchItems,
  mealLogs,
  mealComponents,
  hydrationLogs,
  dayLogs,
  appSettings,
} as const;

export type EntityTableMap = typeof ENTITY_TABLES;

// Compile-time check that every Drizzle table's inferred select row matches @anti-recipes/shared.
type _AssertRowCompat<E extends EntityName> =
  EntityTableMap[E]['$inferSelect'] extends EntityRowMap[E]
    ? EntityRowMap[E] extends EntityTableMap[E]['$inferSelect']
      ? true
      : never
    : never;

export type _SchemaCheck = { [E in EntityName]: _AssertRowCompat<E> };
