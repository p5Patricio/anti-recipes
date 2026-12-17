import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { startTestMongo, type TestMongoContext } from './helpers/mongoMemory';

describe('server auth and health', () => {
  const token = 'test-secret-token-123';
  let mongo: TestMongoContext;
  let app: FastifyInstance;

  beforeAll(async () => {
    mongo = await startTestMongo('anti_recipes_auth_test');
    app = buildApp({ db: mongo.db, token });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.close();
  });

  it('rejects requests without an Authorization header with 401', async () => {
    const healthRes = await app.inject({ method: 'GET', url: '/health' });
    expect(healthRes.statusCode).toBe(401);
    expect(healthRes.json()).toEqual({ error: 'unauthorized' });

    const pushRes = await app.inject({
      method: 'POST',
      url: '/sync/push',
      payload: { entity: 'tools', rows: [] },
    });
    expect(pushRes.statusCode).toBe(401);
    expect(pushRes.json()).toEqual({ error: 'unauthorized' });

    const exportRes = await app.inject({ method: 'GET', url: '/export' });
    expect(exportRes.statusCode).toBe(401);
    expect(exportRes.json()).toEqual({ error: 'unauthorized' });
  });

  it('rejects requests with a wrong or malformed Bearer token with 401', async () => {
    const wrongRes = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { authorization: 'Bearer wrong-token' },
    });
    expect(wrongRes.statusCode).toBe(401);
    expect(wrongRes.json()).toEqual({ error: 'unauthorized' });

    const badSchemeRes = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { authorization: `Basic ${token}` },
    });
    expect(badSchemeRes.statusCode).toBe(401);
    expect(badSchemeRes.json()).toEqual({ error: 'unauthorized' });
  });

  it('returns 200 { ok: true, version } on GET /health with a valid token', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      ok: true,
      version: expect.any(String),
    });
  });
});
