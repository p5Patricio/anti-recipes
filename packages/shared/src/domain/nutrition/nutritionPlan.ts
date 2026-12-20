import {
  DAY_TYPES,
  WEEKDAYS,
  isoWeekday,
  type DayType,
  type IsoDateString,
  type Weekday,
} from './dayType';
import { deriveCarbs } from './nutrients';
import { createRange, rangeMidpoint, type Range } from './range';

/** Per-day-type targets that are ranges. */
export interface DayTypeTargets {
  readonly kcal: Range;
  readonly carbs: Range;
  readonly fiber: Range;
  readonly waterMl: Range;
  readonly fruitPortions: Range;
  readonly vegPortions: Range;
}

/** Maps weekday (1 = Monday .. 7 = Sunday) to a [DayType]. */
export type WeekSchedule = Readonly<Record<Weekday, DayType>>;

/**
 * Validates and freezes a [WeekSchedule].
 * Throws [RangeError] unless weekdays 1..7 are all present and no extra keys exist.
 */
export function createWeekSchedule(
  days: Record<number, DayType>,
): WeekSchedule {
  const keys = Object.keys(days);
  const complete =
    keys.length === 7 && WEEKDAYS.every((w) => days[w] !== undefined);
  if (!complete) {
    throw new RangeError('Schedule must define weekdays 1..7');
  }
  return Object.freeze({
    1: days[1],
    2: days[2],
    3: days[3],
    4: days[4],
    5: days[5],
    6: days[6],
    7: days[7],
  });
}

/** Mon, Tue, Thu, Fri training; Wed, Sat, Sun rest. */
export function exampleWeekSchedule(): WeekSchedule {
  return createWeekSchedule({
    1: 'training',
    2: 'training',
    3: 'rest',
    4: 'training',
    5: 'training',
    6: 'rest',
    7: 'rest',
  });
}

export function dayTypeFor(
  schedule: WeekSchedule,
  date: IsoDateString | Date,
): DayType {
  return schedule[isoWeekday(date)];
}

export interface NutritionPlan {
  readonly proteinGPerDay: number;
  readonly fatGPerDay: number;
  readonly mealsPerDay: number;
  readonly proteinPerMeal: Range;
  readonly dayTypes: Readonly<Record<DayType, DayTypeTargets>>;
}

export interface NutritionPlanInput {
  readonly proteinGPerDay: number;
  readonly fatGPerDay: number;
  readonly mealsPerDay: number;
  readonly proteinPerMeal: Range;
  readonly dayTypes: Partial<Record<DayType, DayTypeTargets>>;
}

/**
 * Validates and builds a [NutritionPlan].
 * Throws [RangeError] for non-positive meals, protein or fat, or when a
 * [DayType] has no targets.
 */
export function createNutritionPlan(input: NutritionPlanInput): NutritionPlan {
  if (input.mealsPerDay < 1 || !Number.isInteger(input.mealsPerDay)) {
    throw new RangeError('mealsPerDay must be >= 1');
  }
  if (!(input.proteinGPerDay > 0)) {
    throw new RangeError('proteinGPerDay must be > 0');
  }
  if (!(input.fatGPerDay > 0)) {
    throw new RangeError('fatGPerDay must be > 0');
  }
  for (const type of DAY_TYPES) {
    if (!input.dayTypes[type]) {
      throw new RangeError(`Missing targets for day type ${type}`);
    }
  }
  return {
    proteinGPerDay: input.proteinGPerDay,
    fatGPerDay: input.fatGPerDay,
    mealsPerDay: input.mealsPerDay,
    proteinPerMeal: input.proteinPerMeal,
    dayTypes: Object.freeze({
      training: input.dayTypes.training!,
      rest: input.dayTypes.rest!,
    }),
  };
}

/** Example values only; real user data is never committed. */
export function exampleNutritionPlan(): NutritionPlan {
  return createNutritionPlan({
    proteinGPerDay: 160,
    fatGPerDay: 70,
    mealsPerDay: 3,
    proteinPerMeal: createRange(50, 55),
    dayTypes: {
      training: {
        kcal: createRange(2400, 2500),
        carbs: createRange(270, 305),
        fiber: createRange(30, 35),
        waterMl: createRange(3500, 4250),
        fruitPortions: createRange(1, 3),
        vegPortions: createRange(2, 3),
      },
      rest: {
        kcal: createRange(2230, 2320),
        carbs: createRange(245, 305),
        fiber: createRange(30, 35),
        waterMl: createRange(3000, 3500),
        fruitPortions: createRange(1, 3),
        vegPortions: createRange(2, 3),
      },
    },
  });
}

export function targetsForDayType(
  plan: NutritionPlan,
  type: DayType,
): DayTypeTargets {
  return plan.dayTypes[type];
}

/** Carbs (g) left after protein and fat at the kcal midpoint of [type]. */
export function derivedCarbsG(plan: NutritionPlan, type: DayType): number {
  return deriveCarbs(
    rangeMidpoint(targetsForDayType(plan, type).kcal),
    plan.proteinGPerDay,
    plan.fatGPerDay,
  );
}
