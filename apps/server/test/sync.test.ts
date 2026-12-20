import { newId, type EntityRow } from '@anti-recipes/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { startTestMongo, type TestMongoContext } from './helpers/mongoMemory';

describe('POST /sync/push', () => {
  const token = 'sync-test-token';
  const authHeaders = { authorization: `Bearer ${token}` };
  let mongo: TestMongoContext;
  let app: FastifyInstance;

  beforeAll(async () => {
    mongo = await startTestMongo('anti_recipes_sync_test');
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

  function makeTool(
    overrides: Partial<EntityRow<'tools'>> = {},
  ): EntityRow<'tools'> {
    return {
      id: newId(1_760_000_000_000),
      updatedAt: 1_760_000_000_000,
      deletedAt: null,
      name: 'Oven',
      imagePath: null,
      ...overrides,
    };
  }

  function makeRecipe(
    overrides: Partial<EntityRow<'recipes'>> = {},
  ): EntityRow<'recipes'> {
    return {
      id: newId(1_760_000_000_000),
      updatedAt: 1_760_000_000_000,
      deletedAt: null,
      name: 'Roast chicken',
      kind: 'proteinBase',
      expectedYieldFactor: 0.75,
      notes: 'Costs $5 per batch',
      imagePath: null,
      createdAt: '2026-10-01T09:00:00.000Z',
      ...overrides,
    };
  }

  it('is idempotent when pushing the same batch twice and leaves one document per id', async () => {
    const rows = [makeTool({ name: 'Oven' }), makeTool({ name: 'Skillet' })];

    const first = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'tools', rows },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ accepted: 2 });

    const second = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'tools', rows },
    });
    expect(second.statusCode).toBe(200);
    expect(second.json()).toEqual({ accepted: 2 });

    const docs = await mongo.db.collection('tools').find({}).toArray();
    expect(docs).toHaveLength(2);
    expect(docs.map((d) => d._id).sort()).toEqual(rows.map((r) => r.id).sort());
  });

  it('does not overwrite a newer document with an older updatedAt, and accepts newer updates', async () => {
    const id = newId(1_760_000_000_000);
    const newer = makeTool({ id, name: 'Cast iron pan', updatedAt: 2000 });
    const older = makeTool({ id, name: 'Old pan', updatedAt: 1000 });
    const newest = makeTool({ id, name: 'Dutch oven', updatedAt: 3000 });

    const r1 = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'tools', rows: [newer] },
    });
    expect(r1.statusCode).toBe(200);

    const r2 = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'tools', rows: [older] },
    });
    expect(r2.statusCode).toBe(200);

    let stored = await mongo.db.collection('tools').findOne({ _id: id as never });
    expect(stored?.name).toBe('Cast iron pan');
    expect(stored?.updatedAt).toBe(2000);

    const r3 = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'tools', rows: [newest] },
    });
    expect(r3.statusCode).toBe(200);

    stored = await mongo.db.collection('tools').findOne({ _id: id as never });
    expect(stored?.name).toBe('Dutch oven');
    expect(stored?.updatedAt).toBe(3000);
  });

  it('applies a tombstone push and keeps deletedAt without letting older live rows resurrect it', async () => {
    const id = newId(1_760_000_000_000);
    const live = makeRecipe({ id, updatedAt: 1000, deletedAt: null });
    const tombstone = makeRecipe({ id, updatedAt: 2000, deletedAt: 2000 });

    await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'recipes', rows: [live] },
    });

    const delRes = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'recipes', rows: [tombstone] },
    });
    expect(delRes.statusCode).toBe(200);

    // Replaying the older live row must not resurrect the tombstone
    const replayRes = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'recipes', rows: [live] },
    });
    expect(replayRes.statusCode).toBe(200);

    const stored = await mongo.db
      .collection('recipes')
      .findOne({ _id: id as never });
    expect(stored?.deletedAt).toBe(2000);
    expect(stored?.notes).toBe('Costs $5 per batch');
  });

  it('rejects a batch with one invalid row returning 400 { error: "invalidRow", index } and writes zero documents', async () => {
    const valid0 = makeTool({ name: 'Oven' });
    const invalid1 = { ...makeTool({ name: '' }), name: '' }; // name min(1) fails
    const valid2 = makeTool({ name: 'Blender' });

    const res = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'tools', rows: [valid0, invalid1, valid2] },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual(
      expect.objectContaining({ error: 'invalidRow', index: 1 }),
    );

    const count = await mongo.db.collection('tools').countDocuments();
    expect(count).toBe(0);
  });

  it('rejects batches exceeding 500 rows with 400 and writes nothing', async () => {
    const rows = Array.from({ length: 501 }, (_, i) =>
      makeTool({ name: `Tool ${i}` }),
    );

    const res = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: authHeaders,
      payload: { entity: 'tools', rows },
    });

    expect(res.statusCode).toBe(400);
    const count = await mongo.db.collection('tools').countDocuments();
    expect(count).toBe(0);
  });
});
