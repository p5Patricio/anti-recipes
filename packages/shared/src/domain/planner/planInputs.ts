import { addIsoDays, type IsoDateString } from '../nutrition/dayType';
import {
  ZERO_NUTRIENTS,
  scaleNutrients,
  type Nutrients,
} from '../nutrition/nutrients';
import {
  recipeNutrition,
  type RecipeNutritionResult,
} from '../recipes/recipeNutrition';

/**
 * Part a recipe plays in a planned block of days.
 *
 * The declaration order is the display order of the planned recipes.
 */
export const PLAN_ROLES = [
  'proteinBase',
  'carbBase',
  'vegetable',
  'sauce',
] as const;

export type PlanRole = (typeof PLAN_ROLES)[number];

/** Roles that are sized to cover a nutrient need. */
export function isBaseRole(role: PlanRole): boolean {
  return role === 'proteinBase' || role === 'carbBase';
}

export const MAX_PLAN_DAYS = 7;

/**
 * One raw ingredient line of a recipe, with the identity needed to build a
 * shopping list.
 */
export interface PlanIngredientLine {
  readonly ingredientId: string;
  readonly name: string;
  readonly category: string;
  /** Raw nutrients per 100 g. */
  readonly per100: Nutrients;
  readonly rawG: number;
  /** Typical weight of one unit (an egg, a banana), when known. */
  readonly servingG?: number | null;
}

/** A recipe as written (raw weights) plus its expected cooked/raw yield. */
export interface PlanRecipe {
  readonly id: string;
  readonly name: string;
  readonly yieldFactor: number;
  readonly lines: readonly PlanIngredientLine[];
  readonly nutrition: RecipeNutritionResult;
  readonly rawTotalG: number;
  /** Nutrients in one cooked gram; zero while the recipe has no weight. */
  readonly perCookedGram: Nutrients;
}

export interface PlanRecipeInput {
  readonly id: string;
  readonly name: string;
  readonly yieldFactor: number;
  readonly lines: Iterable<PlanIngredientLine>;
}

/**
 * Validates and builds a [PlanRecipe].
 * Throws [RangeError] when [yieldFactor] is not above zero.
 */
export function createPlanRecipe(input: PlanRecipeInput): PlanRecipe {
  if (!(input.yieldFactor > 0)) {
    throw new RangeError(
      `yieldFactor must be > 0, got ${input.yieldFactor}`,
    );
  }
  const lines = [...input.lines];
  const nutrition = recipeNutrition(
    lines.map((l) => ({ per100: l.per100, rawGrams: l.rawG })),
    input.yieldFactor,
  );
  const cooked = nutrition.cookedTotalG;
  const perCookedGram =
    cooked > 0 ? scaleNutrients(nutrition.total, 1 / cooked) : ZERO_NUTRIENTS;

  return {
    id: input.id,
    name: input.name,
    yieldFactor: input.yieldFactor,
    lines,
    nutrition,
    rawTotalG: nutrition.rawTotalG,
    perCookedGram,
  };
}

/** A recipe chosen for a [PlanRole]. */
export interface PlanComponent {
  readonly role: PlanRole;
  readonly recipe: PlanRecipe;
  /**
   * Cooked grams eaten per meal. Only used by the vegetable and sauce roles;
   * the quantity of a base is derived from the nutrient it must cover.
   */
  readonly cookedGPerMeal: number;
}

export interface PlanComponentInput {
  readonly role: PlanRole;
  readonly recipe: PlanRecipe;
  readonly cookedGPerMeal?: number;
}

/** Throws [RangeError] for a negative [cookedGPerMeal]. */
export function createPlanComponent(input: PlanComponentInput): PlanComponent {
  const cookedGPerMeal = input.cookedGPerMeal ?? 0;
  if (cookedGPerMeal < 0) {
    throw new RangeError(
      `cookedGPerMeal must be >= 0, got ${cookedGPerMeal}`,
    );
  }
  return {
    role: input.role,
    recipe: input.recipe,
    cookedGPerMeal,
  };
}

/** An ingredient eaten as is (fresh fruit, raw vegetables) next to the batch. */
export interface FreshAddition {
  readonly ingredientId: string;
  readonly name: string;
  readonly category: string;
  readonly per100: Nutrients;
  readonly gramsPerMeal: number;
  readonly servingG?: number | null;
}

/** Throws [RangeError] for a negative [gramsPerMeal]. */
export function createFreshAddition(input: FreshAddition): FreshAddition {
  if (input.gramsPerMeal < 0) {
    throw new RangeError(
      `gramsPerMeal must be >= 0, got ${input.gramsPerMeal}`,
    );
  }
  return { ...input };
}

/** Cooked food still in the pantry that covers part of the block. */
export interface PantryLeftover {
  readonly batchItemId: string;
  readonly name: string;
  readonly remainingG: number;
  readonly perCookedGram: Nutrients;
}

export function leftoverNutrients(leftover: PantryLeftover): Nutrients {
  return leftover.remainingG > 0
    ? scaleNutrients(leftover.perCookedGram, leftover.remainingG)
    : ZERO_NUTRIENTS;
}

/** Everything the planner needs for one block of consecutive days. */
export interface BatchPlanInput {
  readonly dates: readonly IsoDateString[];
  readonly mealsPerDay: number;
  readonly components: readonly PlanComponent[];
  readonly fresh: readonly FreshAddition[];
  readonly leftovers: readonly PantryLeftover[];
  readonly mealCount: number;
}

export interface BatchPlanInputParams {
  readonly dates: Iterable<IsoDateString>;
  readonly mealsPerDay: number;
  readonly components?: Iterable<PlanComponent>;
  readonly fresh?: Iterable<FreshAddition>;
  readonly leftovers?: Iterable<PantryLeftover>;
}

/**
 * Validates and builds a [BatchPlanInput].
 * Throws [RangeError] unless 1..7 dates, at least one meal per day, and
 * at most one component per [PlanRole].
 */
export function createBatchPlanInput(
  params: BatchPlanInputParams,
): BatchPlanInput {
  const dates = [...params.dates];
  const components = params.components ? [...params.components] : [];
  const fresh = params.fresh ? [...params.fresh] : [];
  const leftovers = params.leftovers ? [...params.leftovers] : [];

  if (dates.length === 0 || dates.length > MAX_PLAN_DAYS) {
    throw new RangeError(`A plan covers 1..${MAX_PLAN_DAYS} days`);
  }
  if (params.mealsPerDay < 1 || !Number.isInteger(params.mealsPerDay)) {
    throw new RangeError(
      `mealsPerDay must be >= 1, got ${params.mealsPerDay}`,
    );
  }
  const roles = new Set(components.map((c) => c.role));
  if (roles.size !== components.length) {
    throw new RangeError('Each role can hold only one recipe');
  }

  return {
    dates,
    mealsPerDay: params.mealsPerDay,
    components,
    fresh,
    leftovers,
    mealCount: dates.length * params.mealsPerDay,
  };
}

/** [count] consecutive calendar days starting at [from] (YYYY-MM-DD, DST-safe). */
export function consecutiveDays(
  from: IsoDateString,
  count: number,
): IsoDateString[] {
  const result: IsoDateString[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(addIsoDays(from, i));
  }
  return result;
}

export interface BatchPlanFromDayOptions {
  readonly mealsPerDay: number;
  readonly components?: Iterable<PlanComponent>;
  readonly fresh?: Iterable<FreshAddition>;
  readonly leftovers?: Iterable<PantryLeftover>;
}

/** [count] consecutive calendar days starting at [from]. */
export function batchPlanInputFromDay(
  from: IsoDateString,
  count: number,
  options: BatchPlanFromDayOptions,
): BatchPlanInput {
  return createBatchPlanInput({
    dates: consecutiveDays(from, count),
    mealsPerDay: options.mealsPerDay,
    components: options.components,
    fresh: options.fresh,
    leftovers: options.leftovers,
  });
}

export function componentForRole(
  input: BatchPlanInput,
  role: PlanRole,
): PlanComponent | undefined {
  return input.components.find((c) => c.role === role);
}
