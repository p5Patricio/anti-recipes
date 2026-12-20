import {
  ENTITY_NAMES,
  newId,
  parseBackup,
  type EntityRow,
} from '@anti-recipes/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { startTestMongo, type TestMongoContext } from './helpers/mongoMemory';

describe('GET /export', () => {
  const token = 'export-test-token';
  const authHeaders = { authorization: `Bearer ${token}` };
  let mongo: TestMongoContext;
  let app: FastifyInstance;

  beforeAll(async () => {
    mongo = await startTestMongo('anti_recipes_export_test');
    app = buildApp({ db: mongo.db, token });
    await app.ready();
  });

  beforeEach(async () => {
    await mongo.db.dropDatabase();
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.close();
  });

  it('exports a valid BackupV3 JSON with Content-Disposition header and includes tombstones', async () => {
    const liveTool: EntityRow<'tools'> = {
      id: newId(1_760_000_000_000),
      updatedAt: 1_760_000_000_000,
      deletedAt: null,
      name: 'Oven',
      imagePath: null,
    };
    const deletedRecipe: EntityRow<'recipes'> = {
      id: newId(1_760_000_000_001),
      updatedAt: 1_760_000_005_000,
      deletedAt: 1_760_000_005_000,
      name: 'Deleted recipe',
      kind: 'proteinBase',
      expectedYieldFactor: 0.75,
      notes: null,
      imagePath: null,
      createdAt: '2026-10-01T09:00:00.000Z',
    };

    const p1 = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'tools', rows: [liveTool] },
    });
    expect(p1.statusCode).toBe(200);

    const p2 = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'recipes', rows: [deletedRecipe] },
    });
    expect(p2.statusCode).toBe(200);

    const res = await app.inject({
      method: 'GET',
      url: '/export',
      headers: authHeaders,
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="anti-recipes-\d{4}-\d{2}-\d{2}\.json"$/,
    );

    const body = res.json();
    const parsed = parseBackup(body);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    for (const entity of ENTITY_NAMES) {
      expect(Array.isArray(parsed.backup.tables[entity])).toBe(true);
    }

    expect(parsed.backup.tables.tools).toEqual([liveTool]);
    expect(parsed.backup.tables.recipes).toEqual([deletedRecipe]);
    expect(parsed.backup.tables.recipes[0].deletedAt).toBe(1_760_000_005_000);
  });
});
