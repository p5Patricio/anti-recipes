import type { DayType, IsoDateString } from '../nutrition/dayType';
import type { Nutrients } from '../nutrition/nutrients';
import type { TargetStatus } from '../nutrition/range';
import type {
  FreshAddition,
  PantryLeftover,
  PlanRecipe,
  PlanRole,
} from './planInputs';

/** What one covered day asks for. */
export interface DayNeed {
  readonly date: IsoDateString;
  readonly dayType: DayType;
  readonly kcal: number;
  readonly proteinG: number;
  readonly fatG: number;
  readonly carbsG: number;
}

/** One ingredient line of a recipe after scaling to the planned quantity. */
export interface PlannedLine {
  readonly ingredientId: string;
  readonly name: string;
  readonly category: string;
  /** Raw grams, already rounded up to the practical increment. */
  readonly rawG: number;
  readonly servingG?: number | null;
}

/** A recipe scaled to what the block needs. */
export interface PlannedRecipe {
  readonly role: PlanRole;
  readonly recipe: PlanRecipe;
  readonly lines: readonly PlannedLine[];
  /** Sum of the rounded [lines]. */
  readonly rawG: number;
  /** Expected cooked weight of [rawG] at the recipe's yield factor. */
  readonly cookedG: number;
  /** Nutrients of the whole planned quantity. */
  readonly nutrients: Nutrients;
  /** One portion per meal of the block. */
  readonly portions: number;
  readonly isNeeded: boolean;
  readonly gramsPerPortion: number;
  readonly perPortion: Nutrients;
}

/** A fresh ingredient with the total quantity the block needs. */
export interface PlannedFresh {
  readonly addition: FreshAddition;
  readonly totalG: number;
  readonly nutrients: Nutrients;
}

/**
 * Result of [planBatch]: quantities to cook and how well they match
 * the block's targets.
 */
export interface BatchPlan {
  readonly days: readonly DayNeed[];
  readonly mealsPerDay: number;
  /** Sum of the per-day targets (kcal, protein, fat, carbs). */
  readonly target: Nutrients;
  /**
   * Protein and carbs left for the sized bases after fresh additions,
   * leftovers and the fixed side recipes; never negative.
   */
  readonly proteinToCookG: number;
  readonly carbsToCookG: number;
  readonly recipes: readonly PlannedRecipe[];
  readonly fresh: readonly PlannedFresh[];
  readonly leftovers: readonly PantryLeftover[];
  /** Everything the block provides: recipes, fresh additions and leftovers. */
  readonly covered: Nutrients;
  readonly mealCount: number;
  /** Covered minus target; positive means a surplus. */
  readonly proteinResidualG: number;
  readonly carbsResidualG: number;
  readonly proteinStatus: TargetStatus;
  readonly carbsStatus: TargetStatus;
  /** Average nutrients of one meal. */
  readonly perMeal: Nutrients;
  /** What each day receives; portions are equal, so every day gets the same. */
  readonly coveredPerDay: Nutrients;
  readonly freshNutrients: Nutrients;
  readonly leftoverNutrients: Nutrients;
}

export function recipeForRole(
  plan: BatchPlan,
  role: PlanRole,
): PlannedRecipe | undefined {
  return plan.recipes.find((r) => r.role === role);
}
