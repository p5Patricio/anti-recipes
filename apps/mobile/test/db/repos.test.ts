/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { exampleNutritionPlan, exampleWeekSchedule } from '@anti-recipes/shared';
import { createTestDb, type TestDbHandle } from './helpers';
import {
  createSettingsLocaleStorage,
  deleteSetting,
  getSetting,
  loadAll,
  setSetting,
} from '../../src/db/repos/settingsRepo';
import { initLocaleFromStorage, setLocaleOverride } from '../../src/i18n';
import {
  loadBodyWeightKg,
  loadPlan,
  loadSchedule,
  saveBodyWeightKg,
  savePlan,
  saveSchedule,
} from '../../src/db/repos/targetsRepo';
import {
  addTool,
  deleteIngredient,
  deleteRecipe,
  deleteTool,
  getRecipeDetail,
  isIngredientInUse,
  isRecipeInUse,
  listIngredients,
  listRecipeLines,
  listRecipes,
  listTools,
  recipeNutrients,
  saveIngredient,
  saveRecipe,
  updateExpectedYield,
} from '../../src/db/repos/recipesRepo';
import {
  createBatch,
  deleteBatchItemIfUnused,
  isBatchItemConsumed,
  loadConsumption,
  loadStock,
} from '../../src/db/repos/inventoryRepo';
import {
  addHydration,
  adjustServings,
  deleteMeal,
  loadDay,
  loadHydrationMl,
  loadServings,
  undoLastHydration,
  upsertMeal,
} from '../../src/db/repos/mealLogRepo';
import { pendingOutbox } from '../../src/db/outbox';

describe('repositories', () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  it('settingsRepo reads, updates, deletes and loads all active settings through outbox', () => {
    expect(getSetting(handle.db, 'app_locale')).toBeNull();
    setSetting(handle.db, 'app_locale', 'es', 1000);
    expect(getSetting(handle.db, 'app_locale')).toBe('es');

    setSetting(handle.db, 'app_locale', 'en', 2000);
    setSetting(handle.db, 'shopping_checked_ids', '[]', 2100);
    expect(loadAll(handle.db)).toEqual({
      app_locale: 'en',
      shopping_checked_ids: '[]',
    });

    expect(deleteSetting(handle.db, 'app_locale', 3000)).toBe(true);
    expect(getSetting(handle.db, 'app_locale')).toBeNull();
    expect(loadAll(handle.db)).toEqual({ shopping_checked_ids: '[]' });

    const outbox = pendingOutbox(handle.db, 50).find((b) => b.entity === 'appSettings');
    expect(outbox?.rows).toHaveLength(2);
  });

  it('targetsRepo persists plan, body weight and week schedule', () => {
    expect(loadPlan(handle.db)).toBeNull();
    expect(loadSchedule(handle.db)).toBeNull();

    const plan = exampleNutritionPlan();
    const schedule = exampleWeekSchedule();
    savePlan(handle.db, plan, 1000);
    saveSchedule(handle.db, schedule, 1000);

    expect(loadPlan(handle.db)).toEqual(plan);
    expect(loadSchedule(handle.db)).toEqual(schedule);

    expect(loadBodyWeightKg(handle.db)).toBeNull();
    saveBodyWeightKg(handle.db, 78.5, 2000);
    expect(loadBodyWeightKg(handle.db)).toBe(78.5);
    // Saving plan preserves bodyWeightKg
    savePlan(handle.db, { ...plan, proteinGPerDay: 170 }, 3000);
    expect(loadBodyWeightKg(handle.db)).toBe(78.5);
    expect(loadPlan(handle.db)?.proteinGPerDay).toBe(170);
  });

  it('recipesRepo manages ingredients, tools, recipes, yield updates and in-use guards', () => {
    const chickenId = saveIngredient(
      handle.db,
      {
        name: 'Chicken breast',
        category: 'protein',
        isFruit: false,
        isVegetable: false,
        servingG: null,
        kcal100: 120,
        protein100: 22.5,
        fat100: 2.6,
        carbs100: 0,
        fiber100: 0,
      },
      1000,
    );
    const ovenId = addTool(handle.db, 'Oven', null, 1000);
    expect(listIngredients(handle.db)).toHaveLength(1);
    expect(listTools(handle.db)).toHaveLength(1);

    const recipeId = saveRecipe(
      handle.db,
      {
        name: 'Roast chicken',
        kind: 'proteinBase',
        expectedYieldFactor: 0.75,
        notes: 'Season well',
        imagePath: 'images/roast.jpg',
        ingredients: [{ ingredientId: chickenId, rawG: 1000 }],
        steps: [{ technique: 'Roast', tempC: 200, minutes: 35, toolId: ovenId }],
        toolIds: [ovenId],
      },
      1100,
    );

    expect(listRecipes(handle.db)).toHaveLength(1);
    expect(isIngredientInUse(handle.db, chickenId)).toBe(true);
    expect(() => deleteIngredient(handle.db, chickenId, 1200)).toThrow();

    const detail = getRecipeDetail(handle.db, recipeId)!;
    expect(detail.recipe.name).toBe('Roast chicken');
    expect(detail.recipe.imagePath).toBe('images/roast.jpg');
    expect(detail.ingredients).toHaveLength(1);
    expect(detail.ingredients[0].rawG).toBe(1000);
    expect(detail.steps).toHaveLength(1);
    expect(detail.steps[0].position).toBe(1);
    expect(detail.tools.map((t) => t.id)).toEqual([ovenId]);

    expect(listRecipeLines(handle.db)).toHaveLength(1);
    const totals = recipeNutrients(handle.db, recipeId);
    expect(totals.kcal).toBeCloseTo(1200, 5);
    expect(totals.protein).toBeCloseTo(225, 5);

    updateExpectedYield(handle.db, recipeId, 0.78, 1300);
    expect(getRecipeDetail(handle.db, recipeId)?.recipe.expectedYieldFactor).toBe(0.78);

    // Deleting a tool clears step.toolId and soft-deletes recipeTools
    deleteTool(handle.db, ovenId, 1400);
    expect(listTools(handle.db)).toHaveLength(0);
    const afterToolDelete = getRecipeDetail(handle.db, recipeId)!;
    expect(afterToolDelete.tools).toHaveLength(0);
    expect(afterToolDelete.steps[0].toolId).toBeNull();

    // Deleting an unused recipe succeeds and frees its ingredient
    deleteRecipe(handle.db, recipeId, 1500);
    expect(listRecipes(handle.db)).toHaveLength(0);
    expect(isIngredientInUse(handle.db, chickenId)).toBe(false);
    deleteIngredient(handle.db, chickenId, 1600);
    expect(listIngredients(handle.db)).toHaveLength(0);
  });

  it('inventoryRepo and mealLogRepo derive stock remaining, nutrients, hydration and servings', () => {
    const chickenId = saveIngredient(
      handle.db,
      {
        name: 'Chicken breast',
        category: 'protein',
        isFruit: false,
        isVegetable: false,
        servingG: null,
        kcal100: 120,
        protein100: 22.5,
        fat100: 2.6,
        carbs100: 0,
        fiber100: 0,
      },
      1000,
    );
    const bananaId = saveIngredient(
      handle.db,
      {
        name: 'Banana',
        category: 'fruit',
        isFruit: true,
        isVegetable: false,
        servingG: 118,
        kcal100: 89,
        protein100: 1.1,
        fat100: 0.3,
        carbs100: 22.8,
        fiber100: 2.6,
      },
      1000,
    );
    const recipeId = saveRecipe(
      handle.db,
      {
        name: 'Roast chicken',
        kind: 'proteinBase',
        expectedYieldFactor: 0.75,
        ingredients: [{ ingredientId: chickenId, rawG: 1000 }],
      },
      1000,
    );

    createBatch(
      handle.db,
      {
        cookedOn: '2026-10-05',
        coversFrom: '2026-10-05',
        coversTo: '2026-10-07',
        items: [{ recipeId, rawTotalG: 1000, cookedTotalG: 750 }],
      },
      1100,
    );

    expect(isRecipeInUse(handle.db, recipeId)).toBe(true);
    expect(() => deleteRecipe(handle.db, recipeId, 1150)).toThrow();

    const initialStock = loadStock(handle.db);
    expect(initialStock).toHaveLength(1);
    const batchItemId = initialStock[0].batchItemId;
    expect(initialStock[0].remainingG).toBe(750);
    // 1000 g raw chicken (225 g protein) spread over 750 g cooked = 0.3 g protein per cooked g
    expect(initialStock[0].nutrientsPerCookedGram.protein).toBeCloseTo(0.3, 5);

    // Log meal 1 using 200 g cooked chicken + 100 g fresh banana
    upsertMeal(
      handle.db,
      {
        date: '2026-10-05',
        slot: 1,
        dayType: 'training',
        components: [
          { batchItemId, grams: 200 },
          { ingredientId: bananaId, grams: 100 },
        ],
      },
      1200,
    );

    expect(isBatchItemConsumed(handle.db, batchItemId)).toBe(true);
    expect(deleteBatchItemIfUnused(handle.db, batchItemId, 1250)).toBe(false);
    expect(loadStock(handle.db)[0].remainingG).toBe(550);
    expect(loadConsumption(handle.db, batchItemId)).toHaveLength(1);

    const meals = loadDay(handle.db, '2026-10-05');
    expect(meals).toHaveLength(1);
    expect(meals[0].components).toHaveLength(2);
    // 200g * 0.3g + 100g * 1.1/100g = 61.1g protein
    expect(meals[0].nutrients.protein).toBeCloseTo(61.1, 4);

    // Deleting the meal restores pantry stock and allows deleting the unused batch item
    expect(deleteMeal(handle.db, '2026-10-05', 1, 1300)).toBe(true);
    expect(loadDay(handle.db, '2026-10-05')).toHaveLength(0);
    expect(loadStock(handle.db)[0].remainingG).toBe(750);
    expect(deleteBatchItemIfUnused(handle.db, batchItemId, 1400)).toBe(true);
    expect(loadStock(handle.db)).toHaveLength(0);

    // Hydration add & undo
    addHydration(handle.db, '2026-10-05', 500, '2026-10-05T09:00:00.000Z', 1500);
    addHydration(handle.db, '2026-10-05', 300, '2026-10-05T11:00:00.000Z', 1600);
    expect(loadHydrationMl(handle.db, '2026-10-05')).toBe(800);
    expect(undoLastHydration(handle.db, '2026-10-05', 1700)).toBe(300);
    expect(loadHydrationMl(handle.db, '2026-10-05')).toBe(500);

    // Servings clamp at 0
    expect(loadServings(handle.db, '2026-10-05')).toEqual({ fruit: 0, veg: 0 });
    adjustServings(handle.db, '2026-10-05', { fruitDelta: 2, vegDelta: -5 }, 1800);
    expect(loadServings(handle.db, '2026-10-05')).toEqual({ fruit: 2, veg: 0 });
  });

  it('replacing an existing recipe soft-deletes old child rows and preserves createdAt', () => {
    const chickenId = saveIngredient(
      handle.db,
      {
        name: 'Chicken breast',
        category: 'protein',
        kcal100: 120,
        protein100: 22.5,
        fat100: 2.6,
        carbs100: 0,
        fiber100: 0,
      },
      1000,
    );
    const riceId = saveIngredient(
      handle.db,
      {
        name: 'White rice',
        category: 'carb',
        kcal100: 365,
        protein100: 7.1,
        fat100: 0.7,
        carbs100: 80,
        fiber100: 1.3,
      },
      1000,
    );

    const recipeId = saveRecipe(
      handle.db,
      {
        name: 'Chicken bowl',
        kind: 'complete',
        ingredients: [{ ingredientId: chickenId, rawG: 500 }],
        steps: [{ technique: 'Sear' }],
      },
      1000,
    );
    const initialCreatedAt = getRecipeDetail(handle.db, recipeId)!.recipe.createdAt;

    saveRecipe(
      handle.db,
      {
        id: recipeId,
        name: 'Chicken rice bowl',
        kind: 'complete',
        ingredients: [{ ingredientId: riceId, rawG: 300 }],
        steps: [{ technique: 'Steam' }, { technique: 'Combine' }],
      },
      2000,
    );

    const updated = getRecipeDetail(handle.db, recipeId)!;
    expect(updated.recipe.createdAt).toBe(initialCreatedAt);
    expect(updated.ingredients.map((l) => l.ingredient.id)).toEqual([riceId]);
    expect(updated.steps.map((s) => s.position)).toEqual([1, 2]);

    const riOutbox = pendingOutbox(handle.db, 100).find(
      (b) => b.entity === 'recipeIngredients',
    );
    expect(riOutbox?.rows.some((r) => r.deletedAt === 2000)).toBe(true);
    expect(riOutbox?.rows.some((r) => r.deletedAt === null)).toBe(true);
  });

  it('persists locale override in SQLite app_settings via createSettingsLocaleStorage', async () => {
    const storage = createSettingsLocaleStorage(handle.db);
    await setLocaleOverride('es', storage);
    expect(getSetting(handle.db, 'app_locale')).toBe('es');
    expect(await initLocaleFromStorage(storage)).toBe('es');

    await setLocaleOverride('en', storage);
    expect(getSetting(handle.db, 'app_locale')).toBe('en');
  });
});
