/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { newId } from '@anti-recipes/shared';
import { createTestDb, type TestDbHandle } from './helpers';
import { clearOutbox, pendingOutbox, softDelete, write } from '../../src/db/outbox';
import { listTools } from '../../src/db/repos/recipesRepo';

describe('outbox and single write path', () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  it('a write creates one outbox entry and two writes to the same row keep one entry', () => {
    const id = newId(1000);
    write(
      handle.db,
      'tools',
      { id, name: 'Skillet', imagePath: null, deletedAt: null },
      { updatedAt: 1000 },
    );

    const firstPending = pendingOutbox(handle.db, 50);
    expect(firstPending).toHaveLength(1);
    expect(firstPending[0].entity).toBe('tools');
    expect(firstPending[0].rows).toHaveLength(1);
    expect(firstPending[0].rows[0]).toMatchObject({
      id,
      name: 'Skillet',
      updatedAt: 1000,
      deletedAt: null,
    });

    write(
      handle.db,
      'tools',
      { id, name: 'Cast iron skillet', imagePath: 'images/skillet.jpg', deletedAt: null },
      { updatedAt: 2000 },
    );

    const secondPending = pendingOutbox(handle.db, 50);
    expect(secondPending).toHaveLength(1);
    expect(secondPending[0].rows).toHaveLength(1);
    expect(secondPending[0].rows[0]).toMatchObject({
      id,
      name: 'Cast iron skillet',
      imagePath: 'images/skillet.jpg',
      updatedAt: 2000,
    });
  });

  it('softDelete hides the row from reads and leaves a tombstone outbox entry', () => {
    const id = newId(1000);
    write(
      handle.db,
      'tools',
      { id, name: 'Wok', imagePath: null, deletedAt: null },
      { updatedAt: 1000 },
    );
    expect(listTools(handle.db)).toHaveLength(1);

    const deleted = softDelete(handle.db, 'tools', id, { updatedAt: 3000 });
    expect(deleted).toBe(true);
    expect(listTools(handle.db)).toHaveLength(0);

    const pending = pendingOutbox(handle.db, 50);
    expect(pending).toHaveLength(1);
    expect(pending[0].rows).toHaveLength(1);
    expect(pending[0].rows[0]).toMatchObject({
      id,
      updatedAt: 3000,
      deletedAt: 3000,
    });
  });

  it('pendingOutbox orders by ENTITY_NAMES, respects limit, and clearOutbox guards newer writes', () => {
    const toolId = newId(1000);
    const ingId = newId(1001);
    const recipeId = newId(1002);

    write(handle.db, 'tools', { id: toolId, name: 'Pan', imagePath: null, deletedAt: null }, { updatedAt: 1000 });
    write(
      handle.db,
      'ingredients',
      {
        id: ingId,
        name: 'Rice',
        category: 'carb',
        isFruit: false,
        isVegetable: false,
        servingG: null,
        kcal100: 365,
        protein100: 7.1,
        fat100: 0.7,
        carbs100: 80,
        fiber100: 1.3,
        deletedAt: null,
      },
      { updatedAt: 1001 },
    );
    write(
      handle.db,
      'recipes',
      {
        id: recipeId,
        name: 'Steamed rice',
        kind: 'carbBase',
        expectedYieldFactor: 2.5,
        notes: null,
        imagePath: null,
        createdAt: '2026-10-05T10:00:00.000Z',
        deletedAt: null,
      },
      { updatedAt: 1002 },
    );

    // Limit 2 should return ingredients then tools (ENTITY_NAMES order), leaving recipes
    const batch1 = pendingOutbox(handle.db, 2);
    expect(batch1.map((b) => b.entity)).toEqual(['ingredients', 'tools']);

    // Simulate a newer local write to toolId before clearing the old snapshot
    write(handle.db, 'tools', { id: toolId, name: 'Big pan', imagePath: null, deletedAt: null }, { updatedAt: 5000 });

    clearOutbox(handle.db, [
      { entity: 'ingredients', id: ingId, updatedAt: 1001 },
      { entity: 'tools', id: toolId, updatedAt: 1000 },
    ]);

    const remaining = pendingOutbox(handle.db, 50);
    expect(remaining.map((b) => b.entity)).toEqual(['tools', 'recipes']);
    expect(remaining[0].rows[0].updatedAt).toBe(5000);
  });
});
