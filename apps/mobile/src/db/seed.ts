import { and, eq, isNull } from 'drizzle-orm';
import {
  exampleNutritionPlan,
  exampleWeekSchedule,
  newId,
} from '@anti-recipes/shared';
import type { AppDb } from './client';
import { write } from './outbox';
import { ingredients, tools, userProfiles } from './schema';
import { savePlan, saveSchedule } from './repos/targetsRepo';

/**
 * English -> Spanish names of the 10 starter ingredients seeded on first run
 * (ported verbatim from `lib/core/database/seed_names.dart`).
 */
export const SEED_INGREDIENT_NAMES: Readonly<Record<string, string>> = {
  'Chicken breast': 'Pechuga de pollo',
  'Lean ground beef 90/10': 'Carne molida magra 90/10',
  Egg: 'Huevo',
  'White rice': 'Arroz blanco',
  'Rolled oats': 'Avena en hojuelas',
  Potato: 'Papa',
  Broccoli: 'Brócoli',
  Banana: 'Plátano',
  Apple: 'Manzana',
  'Olive oil': 'Aceite de oliva',
};

/**
 * English -> Spanish names of the 6 starter tools seeded on first run
 * (ported verbatim from `lib/core/database/seed_names.dart`).
 */
export const SEED_TOOL_NAMES: Readonly<Record<string, string>> = {
  Oven: 'Horno',
  'Air fryer': 'Freidora de aire',
  'Cast iron skillet': 'Sartén de hierro fundido',
  'Kitchen scale': 'Báscula de cocina',
  'Rice cooker': 'Arrocera',
  'Sheet pan': 'Bandeja para hornear',
};

export interface StarterIngredient {
  readonly name: string;
  readonly category: string;
  readonly kcal100: number;
  readonly protein100: number;
  readonly fat100: number;
  readonly carbs100: number;
  readonly fiber100: number;
  readonly isFruit: boolean;
  readonly isVegetable: boolean;
  readonly servingG: number | null;
}

/** Raw values per 100 g, USDA-like (ported from `app_database.dart`). */
export const STARTER_INGREDIENTS: readonly StarterIngredient[] = [
  {
    name: 'Chicken breast',
    category: 'protein',
    kcal100: 120,
    protein100: 22.5,
    fat100: 2.6,
    carbs100: 0,
    fiber100: 0,
    isFruit: false,
    isVegetable: false,
    servingG: null,
  },
  {
    name: 'Lean ground beef 90/10',
    category: 'protein',
    kcal100: 176,
    protein100: 20,
    fat100: 10,
    carbs100: 0,
    fiber100: 0,
    isFruit: false,
    isVegetable: false,
    servingG: null,
  },
  {
    name: 'Egg',
    category: 'protein',
    kcal100: 143,
    protein100: 12.6,
    fat100: 9.5,
    carbs100: 0.7,
    fiber100: 0,
    isFruit: false,
    isVegetable: false,
    servingG: 50,
  },
  {
    name: 'White rice',
    category: 'carb',
    kcal100: 365,
    protein100: 7.1,
    fat100: 0.7,
    carbs100: 80,
    fiber100: 1.3,
    isFruit: false,
    isVegetable: false,
    servingG: null,
  },
  {
    name: 'Rolled oats',
    category: 'carb',
    kcal100: 379,
    protein100: 13.2,
    fat100: 6.5,
    carbs100: 67.7,
    fiber100: 10.1,
    isFruit: false,
    isVegetable: false,
    servingG: null,
  },
  {
    name: 'Potato',
    category: 'carb',
    kcal100: 77,
    protein100: 2,
    fat100: 0.1,
    carbs100: 17.5,
    fiber100: 2.2,
    isFruit: false,
    isVegetable: false,
    servingG: null,
  },
  {
    name: 'Broccoli',
    category: 'vegetable',
    kcal100: 34,
    protein100: 2.8,
    fat100: 0.4,
    carbs100: 6.6,
    fiber100: 2.6,
    isFruit: false,
    isVegetable: true,
    servingG: null,
  },
  {
    name: 'Banana',
    category: 'fruit',
    kcal100: 89,
    protein100: 1.1,
    fat100: 0.3,
    carbs100: 22.8,
    fiber100: 2.6,
    isFruit: true,
    isVegetable: false,
    servingG: 118,
  },
  {
    name: 'Apple',
    category: 'fruit',
    kcal100: 52,
    protein100: 0.3,
    fat100: 0.2,
    carbs100: 13.8,
    fiber100: 2.4,
    isFruit: true,
    isVegetable: false,
    servingG: 182,
  },
  {
    name: 'Olive oil',
    category: 'fat',
    kcal100: 884,
    protein100: 0,
    fat100: 100,
    carbs100: 0,
    fiber100: 0,
    isFruit: false,
    isVegetable: false,
    servingG: null,
  },
];

export const STARTER_TOOLS: readonly string[] = Object.keys(SEED_TOOL_NAMES);

/**
 * Seeds generic example defaults on a brand-new database.
 * Idempotent: skips if any profile, ingredient or tool row already exists.
 */
export function seedDatabase(db: AppDb, now?: number): boolean {
  const hasProfile = db.select({ id: userProfiles.id }).from(userProfiles).limit(1).get();
  const hasIngredient = db.select({ id: ingredients.id }).from(ingredients).limit(1).get();
  const hasTool = db.select({ id: tools.id }).from(tools).limit(1).get();
  if (hasProfile || hasIngredient || hasTool) {
    return false;
  }

  const ts = now ?? Date.now();
  db.transaction((tx) => {
    savePlan(tx, exampleNutritionPlan(), ts);
    saveSchedule(tx, exampleWeekSchedule(), ts);

    for (const name of STARTER_TOOLS) {
      write(
        tx,
        'tools',
        {
          id: newId(ts),
          name,
          imagePath: null,
          deletedAt: null,
        },
        { updatedAt: ts },
      );
    }

    for (const food of STARTER_INGREDIENTS) {
      write(
        tx,
        'ingredients',
        {
          id: newId(ts),
          ...food,
          deletedAt: null,
        },
        { updatedAt: ts },
      );
    }
  });

  return true;
}

/**
 * Renames seeded ingredients and tools to [languageCode] (`es` or `en`;
 * any other code is treated as English).
 *
 * A row is renamed only when its current name is exactly the seeded name in
 * the other language and no active row already uses the target name. Every
 * rename flows through [write]. Returns the number of renamed rows.
 */
export function syncSeedNames(
  db: AppDb,
  languageCode: string,
  now?: number,
): number {
  const toSpanish = languageCode === 'es';
  const ts = now ?? Date.now();
  let renamed = 0;

  db.transaction((tx) => {
    for (const [enName, esName] of Object.entries(SEED_INGREDIENT_NAMES)) {
      const [from, to] = toSpanish ? [enName, esName] : [esName, enName];
      const taken = tx
        .select({ id: ingredients.id })
        .from(ingredients)
        .where(and(eq(ingredients.name, to), isNull(ingredients.deletedAt)))
        .limit(1)
        .get();
      if (taken) continue;

      const match = tx
        .select()
        .from(ingredients)
        .where(and(eq(ingredients.name, from), isNull(ingredients.deletedAt)))
        .get();
      if (!match) continue;

      write(tx, 'ingredients', { ...match, name: to }, { updatedAt: ts });
      renamed += 1;
    }

    for (const [enName, esName] of Object.entries(SEED_TOOL_NAMES)) {
      const [from, to] = toSpanish ? [enName, esName] : [esName, enName];
      const taken = tx
        .select({ id: tools.id })
        .from(tools)
        .where(and(eq(tools.name, to), isNull(tools.deletedAt)))
        .limit(1)
        .get();
      if (taken) continue;

      const match = tx
        .select()
        .from(tools)
        .where(and(eq(tools.name, from), isNull(tools.deletedAt)))
        .get();
      if (!match) continue;

      write(tx, 'tools', { ...match, name: to }, { updatedAt: ts });
      renamed += 1;
    }
  });

  return renamed;
}
