import type { DayType, IsoDateString } from '../nutrition/dayType';
import { sumNutrients, type Nutrients } from '../nutrition/nutrients';
import { checkMeal, progress, targetsFor } from '../nutrition/nutritionEngine';
import type { NutritionPlan, WeekSchedule } from '../nutrition/nutritionPlan';
import {
  rangeMidpoint,
  singleTargetStatus,
  type Range,
  type TargetStatus,
} from '../nutrition/range';

/** Meal slots offered per day (matches the MealLogs slot check constraint). */
export const MEAL_SLOTS = [1, 2, 3] as const;

export interface LoggedMealInput {
  readonly slot: number;
  readonly nutrients: Nutrients;
}

/** Consumed amount of one metric against its target. */
export interface MetricProgress {
  readonly consumed: number;
  /** Single value the bar fills against (midpoint for range-based metrics). */
  readonly target: number;
  /** Configured range, when the metric has one. */
  readonly range: Range | null;
  readonly status: TargetStatus;
  /** Negative when the target is exceeded. */
  readonly remaining: number;
  /** Bar fill in 0..1. */
  readonly fraction: number;
}

/** One of the day's meal slots; [nutrients] is null while the slot is empty. */
export interface MealSlotSummary {
  readonly slot: number;
  readonly nutrients: Nutrients | null;
  readonly proteinStatus: TargetStatus | null;
  readonly isEmpty: boolean;
  readonly proteinG: number;
}

/** Everything the Today dashboard shows, ready to render. */
export interface DaySummary {
  readonly date: IsoDateString;
  readonly dayType: DayType;
  readonly consumed: Nutrients;
  readonly kcal: MetricProgress;
  readonly protein: MetricProgress;
  readonly fat: MetricProgress;
  readonly carbs: MetricProgress;
  readonly fiber: MetricProgress;
  /** In ml. */
  readonly water: MetricProgress;
  /** Portions. */
  readonly fruit: MetricProgress;
  readonly veg: MetricProgress;
  readonly slots: readonly MealSlotSummary[];
  readonly proteinPerMeal: Range;
  /** The derived carbs target lies outside the configured carbs range. */
  readonly carbsOutsideConfiguredRange: boolean;
}

export interface SummarizeDayInput {
  readonly meals: Iterable<LoggedMealInput>;
  readonly waterMl: number;
  readonly fruitPortions: number;
  readonly vegPortions: number;
}

function makeMetricProgress(
  consumed: number,
  target: number,
  status: TargetStatus,
  range: Range | null = null,
): MetricProgress {
  const remaining = target - consumed;
  const fraction =
    target <= 0 ? 0 : Math.min(1, Math.max(0, consumed / target));
  return { consumed, target, range, status, remaining, fraction };
}

/**
 * Combines the logged meals ([slot] plus nutrients), hydration and servings
 * of [date] with the engine's targets.
 */
export function summarizeDay(
  plan: NutritionPlan,
  schedule: WeekSchedule,
  date: IsoDateString,
  input: SummarizeDayInput,
): DaySummary {
  const mealList = [...input.meals];
  const targets = targetsFor(plan, schedule, date);
  const consumed = sumNutrients(mealList.map((m) => m.nutrients));
  const dayProg = progress(plan, schedule, date, {
    consumed,
    waterMl: input.waterMl,
    fruitPortions: input.fruitPortions,
    vegPortions: input.vegPortions,
  });
  const ranges = targets.ranges;

  const single = (value: number, target: number): MetricProgress =>
    makeMetricProgress(value, target, singleTargetStatus(value, target));

  const ranged = (
    value: number,
    range: Range,
    status: TargetStatus,
  ): MetricProgress =>
    makeMetricProgress(value, rangeMidpoint(range), status, range);

  const bySlot = new Map<number, Nutrients>();
  for (const m of mealList) {
    bySlot.set(m.slot, m.nutrients);
  }

  const slots: MealSlotSummary[] = MEAL_SLOTS.map((slot) => {
    const nutrients = bySlot.get(slot) ?? null;
    return {
      slot,
      nutrients,
      proteinStatus:
        nutrients === null ? null : checkMeal(plan, nutrients).protein,
      isEmpty: nutrients === null,
      proteinG: nutrients?.protein ?? 0,
    };
  });

  return {
    date,
    dayType: targets.dayType,
    consumed,
    kcal: ranged(consumed.kcal, ranges.kcal, dayProg.kcal),
    protein: single(consumed.protein, targets.proteinG),
    fat: single(consumed.fat, targets.fatG),
    carbs: makeMetricProgress(
      consumed.carbs,
      targets.carbsG,
      singleTargetStatus(consumed.carbs, targets.carbsG),
      ranges.carbs,
    ),
    fiber: ranged(consumed.fiber, ranges.fiber, dayProg.fiber),
    water: ranged(input.waterMl, ranges.waterMl, dayProg.water),
    fruit: ranged(input.fruitPortions, ranges.fruitPortions, dayProg.fruit),
    veg: ranged(input.vegPortions, ranges.vegPortions, dayProg.veg),
    slots,
    proteinPerMeal: plan.proteinPerMeal,
    carbsOutsideConfiguredRange: targets.warnings.includes(
      'carbsOutsideConfiguredRange',
    ),
  };
}
