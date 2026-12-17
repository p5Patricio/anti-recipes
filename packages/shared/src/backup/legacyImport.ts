import { newId } from '../ids/uuid';
import {
  ENTITY_SCHEMAS,
  isoTimestampSchema,
  type EntityName,
  type EntityRow,
} from '../schema/entities';
import type { BackupTables, BackupV3 } from './backupV3';

export type LegacyImportErrorCode = 'invalidRow' | 'unsupportedVersion';

export class LegacyImportError extends Error {
  constructor(
    public readonly table: string,
    message: string,
    public readonly code: LegacyImportErrorCode = 'invalidRow',
  ) {
    super(`${table}: ${message}`);
    this.name = 'LegacyImportError';
  }
}

export interface LegacyImportOptions {
  /**
   * Returns the timezone offset from UTC in minutes for [instant] (positive
   * east of UTC, negative west of UTC, e.g. +120 for UTC+02:00, -180 for
   * UTC-03:00). Defaults to the runtime's local offset
   * (`-instant.getTimezoneOffset()`).
   */
  readonly timeZoneOffsetMinutes?: (instant: Date) => number;
}

interface LegacyTableSpec {
  readonly legacyName: string;
  readonly entity: EntityName;
  readonly sinceSchema: number;
}

const LEGACY_TABLE_SPECS: readonly LegacyTableSpec[] = [
  { legacyName: 'user_profiles', entity: 'userProfiles', sinceSchema: 1 },
  {
    legacyName: 'day_type_target_rows',
    entity: 'dayTypeTargets',
    sinceSchema: 1,
  },
  {
    legacyName: 'week_schedule_entries',
    entity: 'weekSchedule',
    sinceSchema: 1,
  },
  { legacyName: 'ingredients', entity: 'ingredients', sinceSchema: 1 },
  { legacyName: 'tools', entity: 'tools', sinceSchema: 1 },
  { legacyName: 'recipes', entity: 'recipes', sinceSchema: 1 },
  {
    legacyName: 'recipe_ingredients',
    entity: 'recipeIngredients',
    sinceSchema: 1,
  },
  { legacyName: 'recipe_steps', entity: 'recipeSteps', sinceSchema: 1 },
  { legacyName: 'recipe_tools', entity: 'recipeTools', sinceSchema: 1 },
  { legacyName: 'batch_sessions', entity: 'batchSessions', sinceSchema: 1 },
  { legacyName: 'batch_items', entity: 'batchItems', sinceSchema: 1 },
  { legacyName: 'meal_logs', entity: 'mealLogs', sinceSchema: 1 },
  { legacyName: 'meal_components', entity: 'mealComponents', sinceSchema: 1 },
  { legacyName: 'hydration_logs', entity: 'hydrationLogs', sinceSchema: 1 },
  { legacyName: 'day_logs', entity: 'dayLogs', sinceSchema: 2 },
  { legacyName: 'app_settings', entity: 'appSettings', sinceSchema: 3 },
];

type RawRecord = Record<string, unknown>;

function isPlainObject(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const defaultTimeZoneOffsetMinutes = (instant: Date): number =>
  -instant.getTimezoneOffset();

function toIsoDate(
  value: unknown,
  table: string,
  column: string,
  timeZoneOffsetMinutes: (instant: Date) => number,
): string {
  if (typeof value !== 'string') {
    throw new LegacyImportError(table, `column "${column}" must be a date string`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    throw new LegacyImportError(
      table,
      `column "${column}" has invalid date "${value}"`,
    );
  }
  const instant = new Date(parsed);
  const offsetMinutes = timeZoneOffsetMinutes(instant);
  const shifted = new Date(instant.getTime() + offsetMinutes * 60_000);
  const year = String(shifted.getUTCFullYear()).padStart(4, '0');
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface LegacyIdMaps {
  readonly ingredients: ReadonlyMap<number, string>;
  readonly tools: ReadonlyMap<number, string>;
  readonly recipes: ReadonlyMap<number, string>;
  readonly batchSessions: ReadonlyMap<number, string>;
  readonly batchItems: ReadonlyMap<number, string>;
  readonly mealLogs: ReadonlyMap<number, string>;
}

function remapIntIdArray(
  values: readonly unknown[],
  map: ReadonlyMap<number, string>,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of values) {
    if (typeof item !== 'number' || !Number.isInteger(item)) continue;
    const mapped = map.get(item);
    if (mapped !== undefined && !seen.has(mapped)) {
      seen.add(mapped);
      out.push(mapped);
    }
  }
  return out;
}

function remapAppSettingValue(
  key: unknown,
  value: unknown,
  idMaps: LegacyIdMaps,
): unknown {
  if (typeof key !== 'string' || typeof value !== 'string') {
    return value;
  }

  if (key === 'shopping_checked_ids') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      return value;
    }
    if (!Array.isArray(parsed)) {
      return value;
    }
    return JSON.stringify(remapIntIdArray(parsed, idMaps.ingredients));
  }

  if (key === 'active_plan_selection') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      return value;
    }
    if (!isPlainObject(parsed)) {
      return value;
    }
    const next: RawRecord = { ...parsed };
    if ('recipeIds' in parsed && isPlainObject(parsed.recipeIds)) {
      const remappedRecipes: Record<string, string> = {};
      for (const [role, rawId] of Object.entries(parsed.recipeIds)) {
        if (typeof rawId !== 'number' || !Number.isInteger(rawId)) continue;
        const mapped = idMaps.recipes.get(rawId);
        if (mapped !== undefined) {
          remappedRecipes[role] = mapped;
        }
      }
      next.recipeIds = remappedRecipes;
    }
    if ('fresh' in parsed && Array.isArray(parsed.fresh)) {
      const remappedFresh: RawRecord[] = [];
      for (const item of parsed.fresh) {
        if (
          !isPlainObject(item) ||
          typeof item.ingredientId !== 'number' ||
          !Number.isInteger(item.ingredientId)
        ) {
          continue;
        }
        const mapped = idMaps.ingredients.get(item.ingredientId);
        if (mapped !== undefined) {
          remappedFresh.push({ ...item, ingredientId: mapped });
        }
      }
      next.fresh = remappedFresh;
    }
    if ('leftoverIds' in parsed && Array.isArray(parsed.leftoverIds)) {
      next.leftoverIds = remapIntIdArray(parsed.leftoverIds, idMaps.batchItems);
    }
    return JSON.stringify(next);
  }

  return value;
}

function requireIntId(row: RawRecord, table: string, index: number): number {
  const id = row.id;
  if (typeof id !== 'number' || !Number.isInteger(id)) {
    throw new LegacyImportError(
      table,
      `row ${index} must have an integer "id"`,
    );
  }
  return id;
}

function sortByOldId(
  rows: readonly RawRecord[],
  table: string,
): readonly RawRecord[] {
  return rows
    .map((row, idx) => ({ row, id: requireIntId(row, table, idx) }))
    .sort((a, b) => a.id - b.id)
    .map((entry) => entry.row);
}

function remapFk(
  map: ReadonlyMap<number, string>,
  rawId: unknown,
  table: string,
  column: string,
  index: number,
): string {
  if (typeof rawId !== 'number' || !Number.isInteger(rawId)) {
    throw new LegacyImportError(
      table,
      `row ${index} column "${column}" must be an integer foreign key`,
    );
  }
  const mapped = map.get(rawId);
  if (!mapped) {
    throw new LegacyImportError(
      table,
      `row ${index} column "${column}" references missing id ${rawId}`,
    );
  }
  return mapped;
}

function remapNullableFk(
  map: ReadonlyMap<number, string>,
  rawId: unknown,
  table: string,
  column: string,
  index: number,
): string | null {
  if (rawId === null || rawId === undefined) return null;
  return remapFk(map, rawId, table, column, index);
}

function validateConvertedRows<E extends EntityName>(
  entity: E,
  legacyTable: string,
  rows: unknown[],
): EntityRow<E>[] {
  const schema = ENTITY_SCHEMAS[entity];
  const parsed: EntityRow<E>[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const res = schema.safeParse(rows[i]);
    if (!res.success) {
      const issue = res.error.issues[0];
      const path = issue?.path.join('.') ?? '';
      const msg = issue?.message ?? 'invalid row';
      throw new LegacyImportError(
        legacyTable,
        `row ${i}${path ? ` (${path})` : ''}: ${msg}`,
      );
    }
    parsed.push(res.data as EntityRow<E>);
  }
  return parsed;
}

/**
 * Converts a Flutter backup document (version 1 or 2, snake_case tables,
 * integer ids) into a validated BackupV3 document.
 *
 * Integer ids are converted to UUIDv7 in ascending old-id order per table,
 * all foreign keys are remapped, `updatedAt` is set to [now], `deletedAt` is
 * set to `null`, and `imagePath` on recipes and tools defaults to `null`.
 */
export function legacyToV3(
  doc: unknown,
  now: number,
  options?: LegacyImportOptions,
): BackupV3 {
  const timeZoneOffsetMinutes =
    options?.timeZoneOffsetMinutes ?? defaultTimeZoneOffsetMinutes;

  if (!isPlainObject(doc)) {
    throw new LegacyImportError('envelope', 'Expected backup object');
  }

  const schemaVersionRaw = doc.schemaVersion;
  const schemaVersion =
    schemaVersionRaw === undefined
      ? 3
      : typeof schemaVersionRaw === 'number' &&
          Number.isInteger(schemaVersionRaw) &&
          schemaVersionRaw >= 1 &&
          schemaVersionRaw <= 3
        ? schemaVersionRaw
        : null;
  if (schemaVersion === null) {
    throw new LegacyImportError(
      'envelope',
      `Unsupported legacy schemaVersion ${String(schemaVersionRaw)}`,
      'unsupportedVersion',
    );
  }

  const exportedAtRes = isoTimestampSchema.safeParse(doc.exportedAt);
  if (!exportedAtRes.success) {
    throw new LegacyImportError(
      'envelope',
      'exportedAt must be a valid ISO 8601 timestamp',
    );
  }
  const exportedAt = exportedAtRes.data;

  const data = doc.data;
  if (!isPlainObject(data)) {
    throw new LegacyImportError('envelope', 'Missing "data" object');
  }

  const knownLegacy = new Set(LEGACY_TABLE_SPECS.map((s) => s.legacyName));
  for (const key of Object.keys(data)) {
    if (!knownLegacy.has(key)) {
      throw new LegacyImportError(key, `Unknown table "${key}"`);
    }
  }

  const readLegacyRows = (spec: LegacyTableSpec): RawRecord[] => {
    const raw = data[spec.legacyName];
    if (raw === undefined || raw === null) {
      if (spec.sinceSchema > schemaVersion) return [];
      throw new LegacyImportError(
        spec.legacyName,
        `Required table "${spec.legacyName}" is missing`,
      );
    }
    if (!Array.isArray(raw)) {
      throw new LegacyImportError(
        spec.legacyName,
        `Table "${spec.legacyName}" must be an array`,
      );
    }
    const out: RawRecord[] = [];
    for (let i = 0; i < raw.length; i += 1) {
      if (!isPlainObject(raw[i])) {
        throw new LegacyImportError(
          spec.legacyName,
          `row ${i} must be an object`,
        );
      }
      out.push(raw[i] as RawRecord);
    }
    return out;
  };

  const rawByLegacy = new Map<string, RawRecord[]>();
  for (const spec of LEGACY_TABLE_SPECS) {
    rawByLegacy.set(spec.legacyName, readLegacyRows(spec));
  }

  const idMaps = {
    ingredients: new Map<number, string>(),
    tools: new Map<number, string>(),
    recipes: new Map<number, string>(),
    batchSessions: new Map<number, string>(),
    batchItems: new Map<number, string>(),
    mealLogs: new Map<number, string>(),
  };

  const base = (id: string) => ({
    id,
    updatedAt: now,
    deletedAt: null,
  });

  // 1. user_profiles
  const userProfiles = validateConvertedRows(
    'userProfiles',
    'user_profiles',
    sortByOldId(rawByLegacy.get('user_profiles')!, 'user_profiles').map(
      (r) => ({
        ...base(newId(now)),
        bodyWeightKg: r.body_weight_kg ?? null,
        proteinGPerDay: r.protein_g_per_day,
        fatGPerDay: r.fat_g_per_day,
        mealsPerDay: r.meals_per_day,
        proteinPerMealMin: r.protein_per_meal_min,
        proteinPerMealMax: r.protein_per_meal_max,
      }),
    ),
  );

  // 2. day_type_target_rows
  const dayTypeTargets = validateConvertedRows(
    'dayTypeTargets',
    'day_type_target_rows',
    rawByLegacy.get('day_type_target_rows')!.map((r) => ({
      ...base(newId(now)),
      dayType: r.day_type,
      kcalMin: r.kcal_min,
      kcalMax: r.kcal_max,
      carbsMin: r.carbs_min,
      carbsMax: r.carbs_max,
      fiberMin: r.fiber_min,
      fiberMax: r.fiber_max,
      waterMlMin: r.water_ml_min,
      waterMlMax: r.water_ml_max,
      fruitMin: r.fruit_min,
      fruitMax: r.fruit_max,
      vegMin: r.veg_min,
      vegMax: r.veg_max,
    })),
  );

  // 3. week_schedule_entries
  const weekSchedule = validateConvertedRows(
    'weekSchedule',
    'week_schedule_entries',
    rawByLegacy.get('week_schedule_entries')!.map((r) => ({
      ...base(newId(now)),
      weekday: r.weekday,
      dayType: r.day_type,
    })),
  );

  // 4. ingredients
  const ingredients = validateConvertedRows(
    'ingredients',
    'ingredients',
    sortByOldId(rawByLegacy.get('ingredients')!, 'ingredients').map((r) => {
      const id = newId(now);
      idMaps.ingredients.set(r.id as number, id);
      return {
        ...base(id),
        name: r.name,
        category: r.category,
        isFruit: r.is_fruit ?? false,
        isVegetable: r.is_vegetable ?? false,
        servingG: r.serving_g ?? null,
        kcal100: r.kcal_100,
        protein100: r.protein_100,
        fat100: r.fat_100,
        carbs100: r.carbs_100,
        fiber100: r.fiber_100,
      };
    }),
  );

  // 5. tools
  const tools = validateConvertedRows(
    'tools',
    'tools',
    sortByOldId(rawByLegacy.get('tools')!, 'tools').map((r) => {
      const id = newId(now);
      idMaps.tools.set(r.id as number, id);
      return {
        ...base(id),
        name: r.name,
        imagePath: null,
      };
    }),
  );

  // 6. recipes
  const recipes = validateConvertedRows(
    'recipes',
    'recipes',
    sortByOldId(rawByLegacy.get('recipes')!, 'recipes').map((r) => {
      const id = newId(now);
      idMaps.recipes.set(r.id as number, id);
      return {
        ...base(id),
        name: r.name,
        kind: r.kind,
        expectedYieldFactor: r.expected_yield_factor ?? 1.0,
        notes: r.notes ?? null,
        imagePath: null,
        createdAt: r.created_at ?? exportedAt,
      };
    }),
  );

  // 7. recipe_ingredients
  const recipeIngredients = validateConvertedRows(
    'recipeIngredients',
    'recipe_ingredients',
    rawByLegacy.get('recipe_ingredients')!.map((r, i) => ({
      ...base(newId(now)),
      recipeId: remapFk(
        idMaps.recipes,
        r.recipe_id,
        'recipe_ingredients',
        'recipe_id',
        i,
      ),
      ingredientId: remapFk(
        idMaps.ingredients,
        r.ingredient_id,
        'recipe_ingredients',
        'ingredient_id',
        i,
      ),
      rawG: r.raw_g,
    })),
  );

  // 8. recipe_steps
  const recipeSteps = validateConvertedRows(
    'recipeSteps',
    'recipe_steps',
    sortByOldId(rawByLegacy.get('recipe_steps')!, 'recipe_steps').map(
      (r, i) => ({
        ...base(newId(now)),
        recipeId: remapFk(
          idMaps.recipes,
          r.recipe_id,
          'recipe_steps',
          'recipe_id',
          i,
        ),
        position: r.position,
        technique: r.technique,
        tempC: r.temp_c ?? null,
        minutes: r.minutes ?? null,
        toolId: remapNullableFk(
          idMaps.tools,
          r.tool_id,
          'recipe_steps',
          'tool_id',
          i,
        ),
      }),
    ),
  );

  // 9. recipe_tools
  const recipeTools = validateConvertedRows(
    'recipeTools',
    'recipe_tools',
    rawByLegacy.get('recipe_tools')!.map((r, i) => ({
      ...base(newId(now)),
      recipeId: remapFk(
        idMaps.recipes,
        r.recipe_id,
        'recipe_tools',
        'recipe_id',
        i,
      ),
      toolId: remapFk(idMaps.tools, r.tool_id, 'recipe_tools', 'tool_id', i),
    })),
  );

  // 10. batch_sessions
  const batchSessions = validateConvertedRows(
    'batchSessions',
    'batch_sessions',
    sortByOldId(rawByLegacy.get('batch_sessions')!, 'batch_sessions').map(
      (r) => {
        const id = newId(now);
        idMaps.batchSessions.set(r.id as number, id);
        return {
          ...base(id),
          cookedOn: toIsoDate(
            r.cooked_on,
            'batch_sessions',
            'cooked_on',
            timeZoneOffsetMinutes,
          ),
          coversFrom: toIsoDate(
            r.covers_from,
            'batch_sessions',
            'covers_from',
            timeZoneOffsetMinutes,
          ),
          coversTo: toIsoDate(
            r.covers_to,
            'batch_sessions',
            'covers_to',
            timeZoneOffsetMinutes,
          ),
        };
      },
    ),
  );

  // 11. batch_items
  const batchItems = validateConvertedRows(
    'batchItems',
    'batch_items',
    sortByOldId(rawByLegacy.get('batch_items')!, 'batch_items').map((r, i) => {
      const id = newId(now);
      idMaps.batchItems.set(r.id as number, id);
      return {
        ...base(id),
        batchSessionId: remapFk(
          idMaps.batchSessions,
          r.batch_session_id,
          'batch_items',
          'batch_session_id',
          i,
        ),
        recipeId: remapFk(
          idMaps.recipes,
          r.recipe_id,
          'batch_items',
          'recipe_id',
          i,
        ),
        rawTotalG: r.raw_total_g,
        cookedTotalG: r.cooked_total_g,
      };
    }),
  );

  // 12. meal_logs
  const mealLogs = validateConvertedRows(
    'mealLogs',
    'meal_logs',
    sortByOldId(rawByLegacy.get('meal_logs')!, 'meal_logs').map((r) => {
      const id = newId(now);
      idMaps.mealLogs.set(r.id as number, id);
      return {
        ...base(id),
        date: toIsoDate(r.date, 'meal_logs', 'date', timeZoneOffsetMinutes),
        slot: r.slot,
        dayType: r.day_type,
      };
    }),
  );

  // 13. meal_components
  const mealComponents = validateConvertedRows(
    'mealComponents',
    'meal_components',
    sortByOldId(rawByLegacy.get('meal_components')!, 'meal_components').map(
      (r, i) => ({
        ...base(newId(now)),
        mealLogId: remapFk(
          idMaps.mealLogs,
          r.meal_log_id,
          'meal_components',
          'meal_log_id',
          i,
        ),
        batchItemId: remapNullableFk(
          idMaps.batchItems,
          r.batch_item_id,
          'meal_components',
          'batch_item_id',
          i,
        ),
        ingredientId: remapNullableFk(
          idMaps.ingredients,
          r.ingredient_id,
          'meal_components',
          'ingredient_id',
          i,
        ),
        grams: r.grams,
      }),
    ),
  );

  // 14. hydration_logs
  const hydrationLogs = validateConvertedRows(
    'hydrationLogs',
    'hydration_logs',
    sortByOldId(rawByLegacy.get('hydration_logs')!, 'hydration_logs').map(
      (r) => ({
        ...base(newId(now)),
        date: toIsoDate(
          r.date,
          'hydration_logs',
          'date',
          timeZoneOffsetMinutes,
        ),
        ml: r.ml,
        loggedAt: r.logged_at ?? exportedAt,
      }),
    ),
  );

  // 15. day_logs
  const dayLogs = validateConvertedRows(
    'dayLogs',
    'day_logs',
    rawByLegacy.get('day_logs')!.map((r) => ({
      ...base(newId(now)),
      date: toIsoDate(r.date, 'day_logs', 'date', timeZoneOffsetMinutes),
      fruitPortions: r.fruit_portions ?? 0,
      vegPortions: r.veg_portions ?? 0,
    })),
  );

  // 16. app_settings
  const appSettings = validateConvertedRows(
    'appSettings',
    'app_settings',
    rawByLegacy.get('app_settings')!.map((r) => ({
      ...base(newId(now)),
      key: r.key,
      value: remapAppSettingValue(r.key, r.value, idMaps),
    })),
  );

  const tables: BackupTables = {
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
  };

  return {
    format: 'anti-recipes-backup',
    version: 3,
    exportedAt,
    tables,
  };
}
