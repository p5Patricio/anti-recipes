import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { startTestMongo, type TestMongoContext } from './helpers/mongoMemory';

describe('server config validation', () => {
  it('throws when API_TOKEN is missing or empty', () => {
    expect(() =>
      loadConfig({ MONGODB_URI: 'mongodb://localhost:27017/test' }),
    ).toThrow(/API_TOKEN/);

    expect(() =>
      loadConfig({
        MONGODB_URI: 'mongodb://localhost:27017/test',
        API_TOKEN: '',
      }),
    ).toThrow(/API_TOKEN/);

    expect(() =>
      loadConfig({
        MONGODB_URI: 'mongodb://localhost:27017/test',
        API_TOKEN: '   ',
      }),
    ).toThrow(/API_TOKEN/);
  });
});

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

    const aiMacrosRes = await app.inject({
      method: 'POST',
      url: '/ai/ingredient-macros',
      payload: { locale: 'en', name: 'Chicken breast' },
    });
    expect(aiMacrosRes.statusCode).toBe(401);
    expect(aiMacrosRes.json()).toEqual({ error: 'unauthorized' });
  });

  it('rejects requests with wrong, shorter, longer or malformed Bearer tokens with 401', async () => {
    const wrongTokens = [
      'wrong-token',
      'a',
      `${token}-extra-suffix-that-makes-it-longer`,
    ];
    for (const candidate of wrongTokens) {
      const res = await app.inject({
        method: 'GET',
        url: '/health',
        headers: { authorization: `Bearer ${candidate}` },
      });
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthorized' });
    }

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
