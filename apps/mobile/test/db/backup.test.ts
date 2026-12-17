/** @jest-environment node */
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { ENTITY_NAMES, parseBackup, type BackupV3 } from '@anti-recipes/shared';
import v3FixtureJson from '../../../../packages/shared/test/fixtures/v3.json';
import { createTestDb, type TestDbHandle } from './helpers';
import { exportBackup, importBackup } from '../../src/db/backup';
import { softDelete, write } from '../../src/db/outbox';
import { seedDatabase } from '../../src/db/seed';

function loadV3Fixture(): BackupV3 {
  const parsed = parseBackup(v3FixtureJson);
  if (!parsed.ok) {
    throw new Error(`Failed to parse v3 fixture: ${parsed.error} ${parsed.detail ?? ''}`);
  }
  return parsed.backup;
}

describe('backup export and merge import', () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  it('imports a v3 fixture and exports equal tables including tombstones', () => {
    const fixture = loadV3Fixture();
    const { applied } = importBackup(handle.db, fixture);
    const totalRows = ENTITY_NAMES.reduce(
      (sum, entity) => sum + fixture.tables[entity].length,
      0,
    );
    expect(applied).toBe(totalRows);

    const exported = exportBackup(handle.db, new Date(fixture.exportedAt));
    expect(exported.format).toBe(fixture.format);
    expect(exported.version).toBe(fixture.version);
    for (const entity of ENTITY_NAMES) {
      expect(exported.tables[entity]).toEqual(fixture.tables[entity]);
    }
  });

  it('import never overwrites a newer local row or resurrects a newer local tombstone', () => {
    const fixture = loadV3Fixture();
    importBackup(handle.db, fixture);

    const chickenRecipe = fixture.tables.recipes[0];
    // Local edit is newer than the fixture row
    write(
      handle.db,
      'recipes',
      { ...chickenRecipe, name: 'Herb roast chicken' },
      { updatedAt: chickenRecipe.updatedAt + 10_000 },
    );

    const ovenTool = fixture.tables.tools[0];
    // Local soft delete is newer than the fixture row
    softDelete(handle.db, 'tools', ovenTool.id, {
      updatedAt: ovenTool.updatedAt + 10_000,
    });

    // Re-importing the older fixture must keep the newer edit and newer tombstone
    const result = importBackup(handle.db, fixture);
    expect(result.applied).toBe(0);

    const exported = exportBackup(handle.db);
    const exportedRecipe = exported.tables.recipes.find((r) => r.id === chickenRecipe.id);
    expect(exportedRecipe?.name).toBe('Herb roast chicken');
    expect(exportedRecipe?.updatedAt).toBe(chickenRecipe.updatedAt + 10_000);

    const exportedTool = exported.tables.tools.find((t) => t.id === ovenTool.id);
    expect(exportedTool?.deletedAt).toBe(ovenTool.updatedAt + 10_000);
  });

  it('import applies a newer incoming tombstone over an older local live row', () => {
    const fixture = loadV3Fixture();
    importBackup(handle.db, fixture);

    const ovenTool = fixture.tables.tools[0];
    const tombstoneBackup: BackupV3 = {
      ...fixture,
      tables: {
        ...fixture.tables,
        tools: [
          {
            ...ovenTool,
            updatedAt: ovenTool.updatedAt + 5_000,
            deletedAt: ovenTool.updatedAt + 5_000,
          },
        ],
      },
    };

    const result = importBackup(handle.db, tombstoneBackup);
    expect(result.applied).toBe(1);

    const exported = exportBackup(handle.db);
    const exportedTool = exported.tables.tools.find((t) => t.id === ovenTool.id);
    expect(exportedTool?.deletedAt).toBe(ovenTool.updatedAt + 5_000);
  });

  it('import rejects an invalid row and leaves the database untouched', () => {
    const fixture = loadV3Fixture();
    importBackup(handle.db, fixture);
    const before = exportBackup(handle.db, new Date(fixture.exportedAt));

    const broken: BackupV3 = {
      ...fixture,
      tables: {
        ...fixture.tables,
        ingredients: [
          {
            ...fixture.tables.ingredients[0],
            kcal100: -10,
            updatedAt: fixture.tables.ingredients[0].updatedAt + 1000,
          },
        ],
      },
    };

    expect(() => importBackup(handle.db, broken)).toThrow(/Invalid row in ingredients/);
    const after = exportBackup(handle.db, new Date(fixture.exportedAt));
    expect(after).toEqual(before);
  });

  it('import merges cleanly into a seeded database when incoming rows are newer', () => {
    seedDatabase(handle.db, 1000);
    const fixture = loadV3Fixture();
    const { applied } = importBackup(handle.db, fixture);
    expect(applied).toBeGreaterThan(0);

    const exported = exportBackup(handle.db);
    const activeChickens = exported.tables.ingredients.filter(
      (i) => i.name === 'Chicken breast' && i.deletedAt === null,
    );
    expect(activeChickens).toHaveLength(1);
    expect(activeChickens[0].id).toBe(fixture.tables.ingredients[0].id);
  });
});
