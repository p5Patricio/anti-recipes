import {
  MAX_PLAN_DAYS,
  PLAN_ROLES,
  batchPlanInputFromDay,
  createFreshAddition,
  createPlanComponent,
  createPlanRecipe,
  isBaseRole,
  planBatch,
  type BatchPlan,
  type IsoDateString,
  type PlanIngredientLine,
  type PlanRecipe,
  type PlanRole,
} from '@anti-recipes/shared';
import {
  getSetting,
  ingredientPer100g,
  listIngredients,
  listRecipeLines,
  listRecipes,
  loadPlan,
  loadSchedule,
  loadStock,
  setSetting,
  type AppDb,
} from '../../db';

export const ACTIVE_PLAN_SELECTION_KEY = 'active_plan_selection' as const;
export const SHOPPING_CHECKED_IDS_KEY = 'shopping_checked_ids' as const;

export const DEFAULT_SIDE_GRAMS_PER_MEAL: Readonly<
  Partial<Record<PlanRole, number>>
> = {
  vegetable: 150,
  sauce: 30,
};

export interface FreshSelection {
  readonly ingredientId: string;
  readonly gramsPerMeal: number;
}

export interface PlanSelection {
  readonly from: IsoDateString;
  readonly dayCount: number;
  readonly recipeIds: Readonly<Partial<Record<PlanRole, string>>>;
  readonly sideGramsPerMeal: Readonly<Partial<Record<PlanRole, number>>>;
  readonly fresh: readonly FreshSelection[];
  readonly leftoverIds: readonly string[];
}

export function defaultPlanSelection(from: IsoDateString): PlanSelection {
  return {
    from,
    dayCount: 3,
    recipeIds: {},
    sideGramsPerMeal: { ...DEFAULT_SIDE_GRAMS_PER_MEAL },
    fresh: [],
    leftoverIds: [],
  };
}

function isIsoDate(v: unknown): v is IsoDateString {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function isPlanRole(v: string): v is PlanRole {
  return (PLAN_ROLES as readonly string[]).includes(v);
}

export function serializePlanSelection(selection: PlanSelection): string {
  return JSON.stringify({
    from: selection.from,
    dayCount: selection.dayCount,
    recipeIds: selection.recipeIds,
    sideGramsPerMeal: selection.sideGramsPerMeal,
    fresh: selection.fresh,
    leftoverIds: [...selection.leftoverIds].sort(),
  });
}

export function deserializePlanSelection(
  raw: string | null,
  fallbackFrom: IsoDateString,
): PlanSelection {
  if (!raw) return defaultPlanSelection(fallbackFrom);
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return defaultPlanSelection(fallbackFrom);
    }

    const storedFrom = isIsoDate(parsed.from)
      ? parsed.from
      : typeof parsed.from === 'string' && /^\d{4}-\d{2}-\d{2}/.test(parsed.from)
        ? parsed.from.slice(0, 10)
        : fallbackFrom;
    // A plan never starts in the past; ISO dates compare as strings.
    const from = storedFrom < fallbackFrom ? fallbackFrom : storedFrom;

    const rawDayCount =
      typeof parsed.dayCount === 'number' ? Math.trunc(parsed.dayCount) : 3;
    const dayCount = Math.min(MAX_PLAN_DAYS, Math.max(1, rawDayCount));

    const recipeIds: Partial<Record<PlanRole, string>> = {};
    if (parsed.recipeIds && typeof parsed.recipeIds === 'object') {
      for (const [k, v] of Object.entries(
        parsed.recipeIds as Record<string, unknown>,
      )) {
        if (isPlanRole(k) && typeof v === 'string' && v.length > 0) {
          recipeIds[k] = v;
        }
      }
    }

    const sideGramsPerMeal: Partial<Record<PlanRole, number>> = {
      ...DEFAULT_SIDE_GRAMS_PER_MEAL,
    };
    if (parsed.sideGramsPerMeal && typeof parsed.sideGramsPerMeal === 'object') {
      for (const [k, v] of Object.entries(
        parsed.sideGramsPerMeal as Record<string, unknown>,
      )) {
        if (isPlanRole(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          sideGramsPerMeal[k] = v;
        }
      }
    }

    const fresh: FreshSelection[] = [];
    if (Array.isArray(parsed.fresh)) {
      for (const item of parsed.fresh) {
        if (
          item &&
          typeof item === 'object' &&
          typeof (item as Record<string, unknown>).ingredientId === 'string' &&
          typeof (item as Record<string, unknown>).gramsPerMeal === 'number'
        ) {
          fresh.push({
            ingredientId: (item as { ingredientId: string }).ingredientId,
            gramsPerMeal: (item as { gramsPerMeal: number }).gramsPerMeal,
          });
        }
      }
    }

    const leftoverIds: string[] = [];
    if (Array.isArray(parsed.leftoverIds)) {
      for (const id of parsed.leftoverIds) {
        if (typeof id === 'string' && id.length > 0) {
          leftoverIds.push(id);
        }
      }
    }

    return {
      from,
      dayCount,
      recipeIds,
      sideGramsPerMeal,
      fresh,
      leftoverIds,
    };
  } catch {
    return defaultPlanSelection(fallbackFrom);
  }
}

export function loadPlanSelection(
  db: AppDb,
  fallbackFrom: IsoDateString,
): PlanSelection {
  return deserializePlanSelection(
    getSetting(db, ACTIVE_PLAN_SELECTION_KEY),
    fallbackFrom,
  );
}

export function savePlanSelection(db: AppDb, selection: PlanSelection): void {
  setSetting(db, ACTIVE_PLAN_SELECTION_KEY, serializePlanSelection(selection));
}

export function serializeShoppingChecked(ids: ReadonlySet<string>): string {
  return JSON.stringify(Array.from(ids).sort());
}

export function deserializeShoppingChecked(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((v): v is string => typeof v === 'string' && v.length > 0),
    );
  } catch {
    return new Set();
  }
}

export function loadShoppingChecked(db: AppDb): Set<string> {
  return deserializeShoppingChecked(getSetting(db, SHOPPING_CHECKED_IDS_KEY));
}

export function saveShoppingChecked(db: AppDb, ids: ReadonlySet<string>): void {
  setSetting(db, SHOPPING_CHECKED_IDS_KEY, serializeShoppingChecked(ids));
}

/** Builds a `BatchPlan` from the persisted `PlanSelection` and current DB rows. */
export function buildBatchPlanFromSelection(
  db: AppDb,
  selection: PlanSelection,
): BatchPlan | null {
  const plan = loadPlan(db);
  const schedule = loadSchedule(db);
  if (!plan || !schedule) return null;

  const allRecipes = listRecipes(db);
  const allLines = listRecipeLines(db);
  const allIngredients = listIngredients(db);
  const allStock = loadStock(db);

  const linesByRecipe = new Map<string, PlanIngredientLine[]>();
  for (const l of allLines) {
    const list = linesByRecipe.get(l.recipeId) ?? [];
    list.push({
      ingredientId: l.ingredientId,
      name: l.ingredientName,
      category: l.category,
      per100: l.per100,
      rawG: l.rawG,
      servingG: l.servingG,
    });
    linesByRecipe.set(l.recipeId, list);
  }

  const planRecipeById = new Map<string, PlanRecipe>();
  for (const r of allRecipes) {
    if (!(r.expectedYieldFactor > 0)) continue;
    planRecipeById.set(
      r.id,
      createPlanRecipe({
        id: r.id,
        name: r.name,
        yieldFactor: r.expectedYieldFactor,
        lines: linesByRecipe.get(r.id) ?? [],
      }),
    );
  }

  const components = [];
  for (const role of PLAN_ROLES) {
    const rId = selection.recipeIds[role];
    const recipe = rId ? planRecipeById.get(rId) : undefined;
    if (!recipe) continue;
    components.push(
      createPlanComponent({
        role,
        recipe,
        cookedGPerMeal: isBaseRole(role)
          ? 0
          : (selection.sideGramsPerMeal[role] ??
            DEFAULT_SIDE_GRAMS_PER_MEAL[role] ??
            0),
      }),
    );
  }

  const ingredientById = new Map(allIngredients.map((i) => [i.id, i]));
  const fresh = [];
  for (const f of selection.fresh) {
    const food = ingredientById.get(f.ingredientId);
    if (!food) continue;
    fresh.push(
      createFreshAddition({
        ingredientId: food.id,
        name: food.name,
        category: food.category,
        per100: ingredientPer100g(food),
        gramsPerMeal: f.gramsPerMeal,
        servingG: food.servingG,
      }),
    );
  }

  const leftoverSet = new Set(selection.leftoverIds);
  const leftovers = allStock
    .filter((s) => leftoverSet.has(s.batchItemId) && s.remainingG > 0)
    .map((s) => ({
      batchItemId: s.batchItemId,
      name: s.recipeName,
      remainingG: s.remainingG,
      perCookedGram: s.nutrientsPerCookedGram,
    }));

  const input = batchPlanInputFromDay(selection.from, selection.dayCount, {
    mealsPerDay: plan.mealsPerDay,
    components,
    fresh,
    leftovers,
  });

  return planBatch(plan, schedule, input);
}
