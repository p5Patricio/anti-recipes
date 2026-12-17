import { describe, expect, it } from 'vitest';
import { parseBackup } from '../../src/backup/backupV3';
import { legacyToV3 } from '../../src/backup/legacyImport';
import { isValidUuidV7 } from '../../src/ids/uuid';
import v1Fixture from '../fixtures/v1.json';
import v2Fixture from '../fixtures/v2.json';

describe('legacyImport', () => {
  const fixedNow = 1_760_100_000_000;

  it('converts v1 fixture preserving ascending old-id order and remapping every FK', () => {
    const v3 = legacyToV3(v1Fixture, fixedNow);

    expect(v3.format).toBe('anti-recipes-backup');
    expect(v3.version).toBe(3);
    expect(v3.exportedAt).toBe(v1Fixture.exportedAt);

    // Ingredients in v1.json are listed with ids [5, 2]; ascending order is [2 (Chicken breast), 5 (White rice)]
    expect(v3.tables.ingredients.map((i) => i.name)).toEqual([
      'Chicken breast',
      'White rice',
    ]);
    expect(
      v3.tables.ingredients[1].id > v3.tables.ingredients[0].id,
    ).toBe(true);

    // Tools in v1.json are listed with ids [3, 1]; ascending order is [1 (Oven), 3 (Pot)]
    expect(v3.tables.tools.map((t) => t.name)).toEqual(['Oven', 'Pot']);
    expect(v3.tables.tools[1].id > v3.tables.tools[0].id).toBe(true);
    expect(v3.tables.tools[0].imagePath).toBeNull();

    // Recipes have imagePath: null, updatedAt = fixedNow, deletedAt = null
    expect(v3.tables.recipes.map((r) => r.name)).toEqual([
      'Roast chicken',
      'Steamed rice',
    ]);
    expect(v3.tables.recipes[1].id > v3.tables.recipes[0].id).toBe(true);
    for (const r of v3.tables.recipes) {
      expect(isValidUuidV7(r.id)).toBe(true);
      expect(r.imagePath).toBeNull();
      expect(r.updatedAt).toBe(fixedNow);
      expect(r.deletedAt).toBeNull();
    }

    // Verify every single FK points to an existing parent id in the converted backup
    const ingredientIds = new Set(v3.tables.ingredients.map((r) => r.id));
    const toolIds = new Set(v3.tables.tools.map((r) => r.id));
    const recipeIds = new Set(v3.tables.recipes.map((r) => r.id));
    const sessionIds = new Set(v3.tables.batchSessions.map((r) => r.id));
    const batchItemIds = new Set(v3.tables.batchItems.map((r) => r.id));
    const mealLogIds = new Set(v3.tables.mealLogs.map((r) => r.id));

    for (const ri of v3.tables.recipeIngredients) {
      expect(recipeIds.has(ri.recipeId)).toBe(true);
      expect(ingredientIds.has(ri.ingredientId)).toBe(true);
    }
    for (const step of v3.tables.recipeSteps) {
      expect(recipeIds.has(step.recipeId)).toBe(true);
      if (step.toolId !== null) {
        expect(toolIds.has(step.toolId)).toBe(true);
      }
    }
    for (const rt of v3.tables.recipeTools) {
      expect(recipeIds.has(rt.recipeId)).toBe(true);
      expect(toolIds.has(rt.toolId)).toBe(true);
    }
    for (const item of v3.tables.batchItems) {
      expect(sessionIds.has(item.batchSessionId)).toBe(true);
      expect(recipeIds.has(item.recipeId)).toBe(true);
    }
    for (const comp of v3.tables.mealComponents) {
      expect(mealLogIds.has(comp.mealLogId)).toBe(true);
      if (comp.batchItemId !== null) {
        expect(batchItemIds.has(comp.batchItemId)).toBe(true);
      }
      if (comp.ingredientId !== null) {
        expect(ingredientIds.has(comp.ingredientId)).toBe(true);
      }
    }

    // Check specific remapping accuracy: Roast chicken uses Chicken breast and Oven
    const roastChicken = v3.tables.recipes.find(
      (r) => r.name === 'Roast chicken',
    )!;
    const chickenIng = v3.tables.ingredients.find(
      (i) => i.name === 'Chicken breast',
    )!;
    const ovenTool = v3.tables.tools.find((t) => t.name === 'Oven')!;
    const roastRi = v3.tables.recipeIngredients.find(
      (ri) => ri.recipeId === roastChicken.id,
    )!;
    expect(roastRi.ingredientId).toBe(chickenIng.id);
    expect(roastRi.rawG).toBe(800);
    expect(
      v3.tables.recipeSteps.find(
        (s) => s.recipeId === roastChicken.id && s.position === 1,
      )!.toolId,
    ).toBe(ovenTool.id);

    // Output itself passes v3 parseBackup validation
    const reparsed = parseBackup(v3);
    expect(reparsed.ok).toBe(true);
  });

  it('converts v2 fixture including day_logs and app_settings', () => {
    const v3 = legacyToV3(v2Fixture, fixedNow, {
      timeZoneOffsetMinutes: () => -180,
    });
    expect(v3.tables.dayLogs).toHaveLength(1);
    expect(v3.tables.dayLogs[0].date).toBe('2026-10-05');
    expect(v3.tables.dayLogs[0].fruitPortions).toBe(2);
    expect(v3.tables.dayLogs[0].vegPortions).toBe(3);

    expect(v3.tables.appSettings).toHaveLength(1);
    expect(v3.tables.appSettings[0].key).toBe('locale_override');
    expect(v3.tables.appSettings[0].value).toBe('en');

    expect(parseBackup(v3).ok).toBe(true);
  });

  it('converts UTC-exported local midnights across timezones for every date column', () => {
    const cases = [
      {
        label: 'UTC+02:00',
        offsetMinutes: 120,
        day5: '2026-10-04T22:00:00.000Z',
        day7: '2026-10-06T22:00:00.000Z',
      },
      {
        label: 'UTC-03:00',
        offsetMinutes: -180,
        day5: '2026-10-05T03:00:00.000Z',
        day7: '2026-10-07T03:00:00.000Z',
      },
      {
        label: 'UTC+00:00',
        offsetMinutes: 0,
        day5: '2026-10-05T00:00:00.000Z',
        day7: '2026-10-07T00:00:00.000Z',
      },
    ];

    for (const tc of cases) {
      const doc = structuredClone(v2Fixture);
      doc.data.batch_sessions[0].cooked_on = tc.day5;
      doc.data.batch_sessions[0].covers_from = tc.day5;
      doc.data.batch_sessions[0].covers_to = tc.day7;
      doc.data.meal_logs[0].date = tc.day5;
      doc.data.hydration_logs[0].date = tc.day5;
      doc.data.day_logs[0].date = tc.day5;

      const v3 = legacyToV3(doc, fixedNow, {
        timeZoneOffsetMinutes: () => tc.offsetMinutes,
      });

      expect(v3.tables.batchSessions[0].cookedOn, tc.label).toBe('2026-10-05');
      expect(v3.tables.batchSessions[0].coversFrom, tc.label).toBe(
        '2026-10-05',
      );
      expect(v3.tables.batchSessions[0].coversTo, tc.label).toBe('2026-10-07');
      expect(v3.tables.mealLogs[0].date, tc.label).toBe('2026-10-05');
      expect(v3.tables.hydrationLogs[0].date, tc.label).toBe('2026-10-05');
      expect(v3.tables.dayLogs[0].date, tc.label).toBe('2026-10-05');
    }
  });

  it('defaults timezone offset to the runtime local offset', () => {
    const localMidnight = new Date(2026, 9, 5, 0, 0, 0, 0);
    const exportedUtc = localMidnight.toISOString();

    const doc = structuredClone(v2Fixture);
    doc.data.batch_sessions[0].cooked_on = exportedUtc;
    doc.data.batch_sessions[0].covers_from = exportedUtc;
    doc.data.batch_sessions[0].covers_to = exportedUtc;
    doc.data.meal_logs[0].date = exportedUtc;
    doc.data.hydration_logs[0].date = exportedUtc;
    doc.data.day_logs[0].date = exportedUtc;

    const v3 = legacyToV3(doc, fixedNow);
    expect(v3.tables.batchSessions[0].cookedOn).toBe('2026-10-05');
    expect(v3.tables.mealLogs[0].date).toBe('2026-10-05');
    expect(v3.tables.hydrationLogs[0].date).toBe('2026-10-05');
    expect(v3.tables.dayLogs[0].date).toBe('2026-10-05');
  });

  it('remaps embedded integer ids in app_settings and copies unknown keys verbatim', () => {
    const doc = structuredClone(v2Fixture);
    doc.data.ingredients.push({
      id: 2,
      name: 'White rice',
      category: 'carb',
      is_fruit: false,
      is_vegetable: false,
      serving_g: null,
      kcal_100: 365,
      protein_100: 7.1,
      fat_100: 0.7,
      carbs_100: 80,
      fiber_100: 1.3,
    });
    doc.data.recipes.push({
      id: 2,
      name: 'Steamed rice',
      kind: 'carbBase',
      expected_yield_factor: 2.5,
      notes: null,
      created_at: '2026-10-01T09:30:00.000Z',
    });

    const planSelection = {
      from: '2026-10-05T00:00:00.000',
      dayCount: 3,
      recipeIds: {
        proteinBase: 1,
        carbBase: 2,
        sauce: 999, // unmapped -> dropped
      },
      sideGramsPerMeal: {
        vegetable: 150,
        sauce: 30,
      },
      fresh: [
        { ingredientId: 1, gramsPerMeal: 80 },
        { ingredientId: 999, gramsPerMeal: 50 }, // unmapped -> dropped
      ],
      leftoverIds: [1, 999], // 1 mapped, 999 dropped
    };

    doc.data.app_settings = [
      { key: 'theme_mode', value: 'system' },
      { key: 'shopping_checked_ids', value: '[1, 2, 999]' },
      { key: 'active_plan_selection', value: JSON.stringify(planSelection) },
    ];

    const v3 = legacyToV3(doc, fixedNow, {
      timeZoneOffsetMinutes: () => -180,
    });

    const chickenId = v3.tables.ingredients.find(
      (i) => i.name === 'Chicken breast',
    )!.id;
    const riceId = v3.tables.ingredients.find(
      (i) => i.name === 'White rice',
    )!.id;
    const chickenRecipeId = v3.tables.recipes.find(
      (r) => r.name === 'Roast chicken',
    )!.id;
    const riceRecipeId = v3.tables.recipes.find(
      (r) => r.name === 'Steamed rice',
    )!.id;
    const batchItemId = v3.tables.batchItems[0].id;

    const settingByKey = new Map(
      v3.tables.appSettings.map((s) => [s.key, s.value]),
    );

    // Unknown key copied verbatim
    expect(settingByKey.get('theme_mode')).toBe('system');

    // shopping_checked_ids remaps mapped ingredient ids and drops unmapped 999
    expect(JSON.parse(settingByKey.get('shopping_checked_ids')!)).toEqual([
      chickenId,
      riceId,
    ]);

    // active_plan_selection remaps recipeIds, fresh.ingredientId, leftoverIds and drops unmapped
    expect(JSON.parse(settingByKey.get('active_plan_selection')!)).toEqual({
      from: '2026-10-05T00:00:00.000',
      dayCount: 3,
      recipeIds: {
        proteinBase: chickenRecipeId,
        carbBase: riceRecipeId,
      },
      sideGramsPerMeal: {
        vegetable: 150,
        sauce: 30,
      },
      fresh: [{ ingredientId: chickenId, gramsPerMeal: 80 }],
      leftoverIds: [batchItemId],
    });
  });

  it('drops unmapped ids in backup_fixtures shopping_checked_ids value "[1, 2]" when only id 1 exists', () => {
    const doc = structuredClone(v2Fixture);
    doc.data.app_settings = [
      { key: 'theme_mode', value: 'system' },
      { key: 'shopping_checked_ids', value: '[1, 2]' },
    ];

    const v3 = legacyToV3(doc, fixedNow, {
      timeZoneOffsetMinutes: () => -180,
    });

    const chickenId = v3.tables.ingredients[0].id;
    const checked = v3.tables.appSettings.find(
      (s) => s.key === 'shopping_checked_ids',
    )!;
    expect(JSON.parse(checked.value)).toEqual([chickenId]);
  });

  it('rejects a legacy backup with a dangling foreign key as invalidRow', () => {
    const broken = structuredClone(v1Fixture);
    broken.data.recipe_ingredients[0].recipe_id = 9999;

    const result = parseBackup(broken, fixedNow);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe('invalidRow');
    expect(result.detail).toContain('recipe_ingredients');
  });
});
