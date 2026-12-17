/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { createTestDb, type TestDbHandle } from './helpers';
import {
  SEED_INGREDIENT_NAMES,
  SEED_TOOL_NAMES,
  seedDatabase,
  syncSeedNames,
} from '../../src/db/seed';
import { listIngredients, listTools, saveIngredient, addTool } from '../../src/db/repos/recipesRepo';
import { loadPlan, loadSchedule } from '../../src/db/repos/targetsRepo';
import { pendingOutbox } from '../../src/db/outbox';

describe('seed and seed name synchronization', () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  it('seeds 10 starter ingredients, 6 starter tools, default plan and schedule idempotently', () => {
    seedDatabase(handle.db, 1000);
    expect(listIngredients(handle.db)).toHaveLength(10);
    expect(listTools(handle.db)).toHaveLength(6);
    expect(loadPlan(handle.db)).not.toBeNull();
    expect(loadSchedule(handle.db)).not.toBeNull();

    // Calling again does not duplicate rows
    seedDatabase(handle.db, 2000);
    expect(listIngredients(handle.db)).toHaveLength(10);
    expect(listTools(handle.db)).toHaveLength(6);

    // Every seeded write went through the outbox
    const pending = pendingOutbox(handle.db, 100);
    const totalPending = pending.reduce((sum, b) => sum + b.rows.length, 0);
    // 1 profile + 2 dayTypeTargets + 7 weekSchedule + 10 ingredients + 6 tools = 26
    expect(totalPending).toBe(26);
  });

  it('switches seed names between en and es only when rows still hold the other language seed name', () => {
    seedDatabase(handle.db, 1000);

    // User edits Chicken breast -> My organic chicken
    const chicken = listIngredients(handle.db).find((i) => i.name === 'Chicken breast')!;
    saveIngredient(handle.db, { ...chicken, name: 'My organic chicken' }, 1500);

    // User already created a tool named "Horno" manually before switching to Spanish
    addTool(handle.db, 'Horno', null, 1600);

    syncSeedNames(handle.db, 'es', 2000);

    const ingNamesEs = listIngredients(handle.db).map((i) => i.name);
    expect(ingNamesEs).toContain('My organic chicken');
    expect(ingNamesEs).not.toContain('Pechuga de pollo');
    expect(ingNamesEs).toContain(SEED_INGREDIENT_NAMES['White rice']);
    expect(ingNamesEs).toContain(SEED_INGREDIENT_NAMES['Egg']);

    const toolNamesEs = listTools(handle.db).map((t) => t.name);
    // Collision avoided: "Oven" stayed "Oven" because "Horno" already existed
    expect(toolNamesEs).toContain('Oven');
    expect(toolNamesEs).toContain('Horno');
    expect(toolNamesEs).toContain(SEED_TOOL_NAMES['Air fryer']);

    // Idempotent second call in Spanish
    const changed = syncSeedNames(handle.db, 'es', 2500);
    expect(changed).toBe(0);

    // Switch back to English
    syncSeedNames(handle.db, 'en', 3000);
    const ingNamesEn = listIngredients(handle.db).map((i) => i.name);
    expect(ingNamesEn).toContain('My organic chicken');
    expect(ingNamesEn).toContain('White rice');
    expect(ingNamesEn).toContain('Egg');
    expect(listTools(handle.db).map((t) => t.name)).toContain('Air fryer');
  });
});
