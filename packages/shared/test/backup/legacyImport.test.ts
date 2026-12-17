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
    const v3 = legacyToV3(v2Fixture, fixedNow);
    expect(v3.tables.dayLogs).toHaveLength(1);
    expect(v3.tables.dayLogs[0].date).toBe('2026-10-05');
    expect(v3.tables.dayLogs[0].fruitPortions).toBe(2);
    expect(v3.tables.dayLogs[0].vegPortions).toBe(3);

    expect(v3.tables.appSettings).toHaveLength(1);
    expect(v3.tables.appSettings[0].key).toBe('locale_override');
    expect(v3.tables.appSettings[0].value).toBe('en');

    expect(parseBackup(v3).ok).toBe(true);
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
