import { asc, isNull } from 'drizzle-orm';
import {
  DAY_TYPES,
  WEEKDAYS,
  createNutritionPlan,
  createRange,
  createWeekSchedule,
  newId,
  type DayType,
  type DayTypeTargets,
  type NutritionPlan,
  type WeekSchedule,
} from '@anti-recipes/shared';
import type { AppDb } from '../client';
import { write } from '../outbox';
import { dayTypeTargets, userProfiles, weekSchedule } from '../schema';

function activeProfile(db: AppDb) {
  return db
    .select()
    .from(userProfiles)
    .where(isNull(userProfiles.deletedAt))
    .orderBy(asc(userProfiles.id))
    .get();
}

/** Returns null until an active profile and a row for every DayType exist. */
export function loadPlan(db: AppDb): NutritionPlan | null {
  const profile = activeProfile(db);
  const rows = db
    .select()
    .from(dayTypeTargets)
    .where(isNull(dayTypeTargets.deletedAt))
    .all();

  if (!profile || rows.length !== DAY_TYPES.length) return null;

  const dayTypes: Partial<Record<DayType, DayTypeTargets>> = {};
  for (const row of rows) {
    dayTypes[row.dayType] = {
      kcal: createRange(row.kcalMin, row.kcalMax),
      carbs: createRange(row.carbsMin, row.carbsMax),
      fiber: createRange(row.fiberMin, row.fiberMax),
      waterMl: createRange(row.waterMlMin, row.waterMlMax),
      fruitPortions: createRange(row.fruitMin, row.fruitMax),
      vegPortions: createRange(row.vegMin, row.vegMax),
    };
  }

  return createNutritionPlan({
    proteinGPerDay: profile.proteinGPerDay,
    fatGPerDay: profile.fatGPerDay,
    mealsPerDay: profile.mealsPerDay,
    proteinPerMeal: createRange(
      profile.proteinPerMealMin,
      profile.proteinPerMealMax,
    ),
    dayTypes,
  });
}

/** Persists the nutrition plan (profile + per-day-type targets) atomically. */
export function savePlan(
  db: AppDb,
  plan: NutritionPlan,
  now?: number,
): void {
  const ts = now ?? Date.now();
  db.transaction((tx) => {
    const existingProfile = activeProfile(tx);
    write(
      tx,
      'userProfiles',
      {
        id: existingProfile?.id ?? newId(ts),
        bodyWeightKg: existingProfile?.bodyWeightKg ?? null,
        proteinGPerDay: plan.proteinGPerDay,
        fatGPerDay: plan.fatGPerDay,
        mealsPerDay: plan.mealsPerDay,
        proteinPerMealMin: plan.proteinPerMeal.min,
        proteinPerMealMax: plan.proteinPerMeal.max,
        deletedAt: null,
      },
      { updatedAt: ts },
    );

    const existingTargets = tx
      .select()
      .from(dayTypeTargets)
      .where(isNull(dayTypeTargets.deletedAt))
      .all();
    const targetByType = new Map(existingTargets.map((r) => [r.dayType, r]));

    for (const dayType of DAY_TYPES) {
      const t = plan.dayTypes[dayType];
      const existing = targetByType.get(dayType);
      write(
        tx,
        'dayTypeTargets',
        {
          id: existing?.id ?? newId(ts),
          dayType,
          kcalMin: t.kcal.min,
          kcalMax: t.kcal.max,
          carbsMin: t.carbs.min,
          carbsMax: t.carbs.max,
          fiberMin: t.fiber.min,
          fiberMax: t.fiber.max,
          waterMlMin: t.waterMl.min,
          waterMlMax: t.waterMl.max,
          fruitMin: t.fruitPortions.min,
          fruitMax: t.fruitPortions.max,
          vegMin: t.vegPortions.min,
          vegMax: t.vegPortions.max,
          deletedAt: null,
        },
        { updatedAt: ts },
      );
    }
  });
}

export function loadBodyWeightKg(db: AppDb): number | null {
  return activeProfile(db)?.bodyWeightKg ?? null;
}

export function saveBodyWeightKg(
  db: AppDb,
  kg: number | null,
  now?: number,
): void {
  const ts = now ?? Date.now();
  db.transaction((tx) => {
    const existing = activeProfile(tx);
    if (!existing) return;
    write(
      tx,
      'userProfiles',
      {
        ...existing,
        bodyWeightKg: kg,
      },
      { updatedAt: ts },
    );
  });
}

export function loadSchedule(db: AppDb): WeekSchedule | null {
  const rows = db
    .select()
    .from(weekSchedule)
    .where(isNull(weekSchedule.deletedAt))
    .all();
  if (rows.length !== 7) return null;
  const days: Record<number, DayType> = {};
  for (const row of rows) {
    days[row.weekday] = row.dayType;
  }
  return createWeekSchedule(days);
}

export function saveSchedule(
  db: AppDb,
  schedule: WeekSchedule,
  now?: number,
): void {
  const ts = now ?? Date.now();
  db.transaction((tx) => {
    const existingRows = tx
      .select()
      .from(weekSchedule)
      .where(isNull(weekSchedule.deletedAt))
      .all();
    const byWeekday = new Map(existingRows.map((r) => [r.weekday, r]));

    for (const weekday of WEEKDAYS) {
      const existing = byWeekday.get(weekday);
      write(
        tx,
        'weekSchedule',
        {
          id: existing?.id ?? newId(ts),
          weekday,
          dayType: schedule[weekday],
          deletedAt: null,
        },
        { updatedAt: ts },
      );
    }
  });
}
