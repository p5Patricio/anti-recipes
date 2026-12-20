import { z } from 'zod';
import { DAY_TYPES } from '../domain/nutrition/dayType';
import { RECIPE_KINDS } from '../domain/recipes/recipeKind';
import { isValidUuidV7 } from '../ids/uuid';

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_TIMESTAMP_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_REGEX.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

function isValidIsoTimestamp(value: string): boolean {
  return ISO_TIMESTAMP_REGEX.test(value) && !Number.isNaN(Date.parse(value));
}

export const uuidV7Schema = z.string().refine(isValidUuidV7, {
  message: 'Expected a valid UUIDv7 string',
});

export const isoDateSchema = z.string().refine(isValidIsoDate, {
  message: 'Expected a valid YYYY-MM-DD date string',
});

export const isoTimestampSchema = z.string().refine(isValidIsoTimestamp, {
  message: 'Expected a valid ISO 8601 timestamp string',
});

export const dayTypeSchema = z.enum(DAY_TYPES);
export const recipeKindSchema = z.enum(RECIPE_KINDS);

const baseRowFields = {
  id: uuidV7Schema,
  updatedAt: z.number().int().nonnegative(),
  deletedAt: z.number().int().nonnegative().nullable(),
};

export const userProfileSchema = z
  .object({
    ...baseRowFields,
    bodyWeightKg: z.number().positive().nullable(),
    proteinGPerDay: z.number().positive(),
    fatGPerDay: z.number().positive(),
    mealsPerDay: z.number().int().min(1),
    proteinPerMealMin: z.number().nonnegative(),
    proteinPerMealMax: z.number().nonnegative(),
  })
  .strict();

export const dayTypeTargetSchema = z
  .object({
    ...baseRowFields,
    dayType: dayTypeSchema,
    kcalMin: z.number().nonnegative(),
    kcalMax: z.number().nonnegative(),
    carbsMin: z.number().nonnegative(),
    carbsMax: z.number().nonnegative(),
    fiberMin: z.number().nonnegative(),
    fiberMax: z.number().nonnegative(),
    waterMlMin: z.number().nonnegative(),
    waterMlMax: z.number().nonnegative(),
    fruitMin: z.number().nonnegative(),
    fruitMax: z.number().nonnegative(),
    vegMin: z.number().nonnegative(),
    vegMax: z.number().nonnegative(),
  })
  .strict();

export const weekScheduleSchema = z
  .object({
    ...baseRowFields,
    weekday: z.number().int().min(1).max(7),
    dayType: dayTypeSchema,
  })
  .strict();

export const ingredientSchema = z
  .object({
    ...baseRowFields,
    name: z.string().min(1),
    category: z.string(),
    isFruit: z.boolean(),
    isVegetable: z.boolean(),
    servingG: z.number().positive().nullable(),
    kcal100: z.number().nonnegative(),
    protein100: z.number().nonnegative(),
    fat100: z.number().nonnegative(),
    carbs100: z.number().nonnegative(),
    fiber100: z.number().nonnegative(),
  })
  .strict();

export const toolSchema = z
  .object({
    ...baseRowFields,
    name: z.string().min(1),
    imagePath: z.string().nullable(),
  })
  .strict();

export const recipeSchema = z
  .object({
    ...baseRowFields,
    name: z.string().min(1),
    kind: recipeKindSchema,
    expectedYieldFactor: z.number().positive(),
    notes: z.string().nullable(),
    imagePath: z.string().nullable(),
    createdAt: isoTimestampSchema,
  })
  .strict();

export const recipeIngredientSchema = z
  .object({
    ...baseRowFields,
    recipeId: uuidV7Schema,
    ingredientId: uuidV7Schema,
    rawG: z.number().positive(),
  })
  .strict();

export const recipeStepSchema = z
  .object({
    ...baseRowFields,
    recipeId: uuidV7Schema,
    position: z.number().int().nonnegative(),
    technique: z.string().min(1),
    tempC: z.number().int().nullable(),
    minutes: z.number().int().nonnegative().nullable(),
    toolId: uuidV7Schema.nullable(),
  })
  .strict();

export const recipeToolSchema = z
  .object({
    ...baseRowFields,
    recipeId: uuidV7Schema,
    toolId: uuidV7Schema,
  })
  .strict();

export const batchSessionSchema = z
  .object({
    ...baseRowFields,
    cookedOn: isoDateSchema,
    coversFrom: isoDateSchema,
    coversTo: isoDateSchema,
  })
  .strict();

export const batchItemSchema = z
  .object({
    ...baseRowFields,
    batchSessionId: uuidV7Schema,
    recipeId: uuidV7Schema,
    rawTotalG: z.number().positive(),
    cookedTotalG: z.number().positive(),
  })
  .strict();

export const mealLogSchema = z
  .object({
    ...baseRowFields,
    date: isoDateSchema,
    slot: z.number().int().min(1).max(3),
    dayType: dayTypeSchema,
  })
  .strict();

export const mealComponentSchema = z
  .object({
    ...baseRowFields,
    mealLogId: uuidV7Schema,
    batchItemId: uuidV7Schema.nullable(),
    ingredientId: uuidV7Schema.nullable(),
    grams: z.number().positive(),
  })
  .strict()
  .superRefine((row, ctx) => {
    const hasBatch = row.batchItemId !== null;
    const hasIngredient = row.ingredientId !== null;
    if (hasBatch === hasIngredient) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Exactly one of batchItemId or ingredientId must be non-null',
      });
    }
  });

export const hydrationLogSchema = z
  .object({
    ...baseRowFields,
    date: isoDateSchema,
    ml: z.number().int().positive(),
    loggedAt: isoTimestampSchema,
  })
  .strict();

export const dayLogSchema = z
  .object({
    ...baseRowFields,
    date: isoDateSchema,
    fruitPortions: z.number().int().nonnegative(),
    vegPortions: z.number().int().nonnegative(),
  })
  .strict();

export const appSettingSchema = z
  .object({
    ...baseRowFields,
    key: z.string().min(1),
    value: z.string(),
  })
  .strict();

/** Every table in foreign-key dependency order (parents before children). */
export const ENTITY_NAMES = [
  'userProfiles',
  'dayTypeTargets',
  'weekSchedule',
  'ingredients',
  'tools',
  'recipes',
  'recipeIngredients',
  'recipeSteps',
  'recipeTools',
  'batchSessions',
  'batchItems',
  'mealLogs',
  'mealComponents',
  'hydrationLogs',
  'dayLogs',
  'appSettings',
] as const;

export type EntityName = (typeof ENTITY_NAMES)[number];

export const ENTITY_SCHEMAS = {
  userProfiles: userProfileSchema,
  dayTypeTargets: dayTypeTargetSchema,
  weekSchedule: weekScheduleSchema,
  ingredients: ingredientSchema,
  tools: toolSchema,
  recipes: recipeSchema,
  recipeIngredients: recipeIngredientSchema,
  recipeSteps: recipeStepSchema,
  recipeTools: recipeToolSchema,
  batchSessions: batchSessionSchema,
  batchItems: batchItemSchema,
  mealLogs: mealLogSchema,
  mealComponents: mealComponentSchema,
  hydrationLogs: hydrationLogSchema,
  dayLogs: dayLogSchema,
  appSettings: appSettingSchema,
} as const;

export type EntityRowMap = {
  [E in EntityName]: z.infer<(typeof ENTITY_SCHEMAS)[E]>;
};

export type EntityRow<E extends EntityName = EntityName> = EntityRowMap[E];
