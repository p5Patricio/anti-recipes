import { WEEKDAYS, type DayType, type IsoDateString } from './dayType';
import type { Nutrients } from './nutrients';
import {
  dayTypeFor,
  derivedCarbsG,
  targetsForDayType,
  type DayTypeTargets,
  type NutritionPlan,
  type WeekSchedule,
} from './nutritionPlan';
import {
  rangeContains,
  rangeMidpoint,
  rangeStatus,
  type TargetStatus,
} from './range';

export type TargetWarning = 'carbsOutsideConfiguredRange';

export interface DailyTargets {
  readonly dayType: DayType;
  readonly kcal: number;
  readonly proteinG: number;
  readonly fatG: number;
  /** Derived from the kcal residual (source of truth), not from the carbs range. */
  readonly carbsG: number;
  readonly proteinPerMealG: number;
  readonly ranges: DayTypeTargets;
  readonly warnings: readonly TargetWarning[];
}

export interface MealCheck {
  readonly protein: TargetStatus;
}

export interface DayProgress {
  /** Remaining amounts may be negative when the target is exceeded. */
  readonly remainingKcal: number;
  readonly remainingProteinG: number;
  readonly remainingFatG: number;
  readonly remainingCarbsG: number;
  readonly kcal: TargetStatus;
  readonly fiber: TargetStatus;
  readonly water: TargetStatus;
  readonly fruit: TargetStatus;
  readonly veg: TargetStatus;
}

export interface DayProgressInput {
  readonly consumed: Nutrients;
  readonly waterMl: number;
  readonly fruitPortions: number;
  readonly vegPortions: number;
}

export function targetsFor(
  plan: NutritionPlan,
  schedule: WeekSchedule,
  date: IsoDateString | Date,
): DailyTargets {
  const dayType = dayTypeFor(schedule, date);
  const ranges = targetsForDayType(plan, dayType);
  const kcal = rangeMidpoint(ranges.kcal);
  const carbs = derivedCarbsG(plan, dayType);
  const warnings: TargetWarning[] = [];
  if (!rangeContains(ranges.carbs, carbs)) {
    warnings.push('carbsOutsideConfiguredRange');
  }
  return {
    dayType,
    kcal,
    proteinG: plan.proteinGPerDay,
    fatG: plan.fatGPerDay,
    carbsG: carbs,
    proteinPerMealG: plan.proteinGPerDay / plan.mealsPerDay,
    ranges,
    warnings,
  };
}

/** Mean of the kcal targets across the seven weekdays. */
export function weeklyAverageKcal(
  plan: NutritionPlan,
  schedule: WeekSchedule,
): number {
  let total = 0;
  for (const weekday of WEEKDAYS) {
    const dayType = schedule[weekday];
    total += rangeMidpoint(targetsForDayType(plan, dayType).kcal);
  }
  return total / WEEKDAYS.length;
}

export function checkMeal(plan: NutritionPlan, meal: Nutrients): MealCheck {
  return {
    protein: rangeStatus(plan.proteinPerMeal, meal.protein),
  };
}

export function progress(
  plan: NutritionPlan,
  schedule: WeekSchedule,
  date: IsoDateString | Date,
  input: DayProgressInput,
): DayProgress {
  const t = targetsFor(plan, schedule, date);
  return {
    remainingKcal: t.kcal - input.consumed.kcal,
    remainingProteinG: t.proteinG - input.consumed.protein,
    remainingFatG: t.fatG - input.consumed.fat,
    remainingCarbsG: t.carbsG - input.consumed.carbs,
    kcal: rangeStatus(t.ranges.kcal, input.consumed.kcal),
    fiber: rangeStatus(t.ranges.fiber, input.consumed.fiber),
    water: rangeStatus(t.ranges.waterMl, input.waterMl),
    fruit: rangeStatus(t.ranges.fruitPortions, input.fruitPortions),
    veg: rangeStatus(t.ranges.vegPortions, input.vegPortions),
  };
}
