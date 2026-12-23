import type { Db } from 'mongodb';
import { describe, expect, it } from 'vitest';
import type { GeminiClient } from '../src/ai/geminiClient';
import { buildApp } from '../src/app';

const stubDb = {} as Db;
const token = 'ai-test-token';
const authHeaders = { authorization: `Bearer ${token}` };

function makeFakeGemini(response: unknown): GeminiClient {
  return {
    async generateJson() {
      return response;
    },
  };
}

describe('AI endpoints', () => {
  describe('POST /ai/recipe-from-ingredients', () => {
    const validRequest = {
      locale: 'en' as const,
      ingredients: [
        { id: '0199b8d0-0000-7000-8000-000000000010', name: 'Chicken breast' },
        { id: '0199b8d0-0000-7000-8000-000000000011', name: 'White rice' },
      ],
    };

    const validDraft = {
      name: 'Roast chicken and rice',
      kind: 'proteinBase',
      servings: 4,
      ingredients: [
        {
          ingredientId: '0199b8d0-0000-7000-8000-000000000010',
          rawGrams: 800,
        },
        {
          ingredientId: '0199b8d0-0000-7000-8000-000000000011',
          rawGrams: 400,
        },
      ],
      expectedYieldFactor: 1.4,
      steps: [
        { technique: 'Season chicken and roast', tempC: 200, minutes: 30 },
        { technique: 'Boil rice', tempC: null, minutes: 18 },
      ],
      toolNames: ['Oven', 'Pot'],
    };

    it('passes through a valid recipe draft with 200', async () => {
      const app = buildApp({
        db: stubDb,
        token,
        gemini: makeFakeGemini(validDraft),
      });

      const res = await app.inject({
        method: 'POST',
        url: '/ai/recipe-from-ingredients',
        headers: authHeaders,
        payload: validRequest,
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual(validDraft);
      await app.close();
    });

    it('passes the existing tool names into the prompt', async () => {
      const prompts: string[] = [];
      const app = buildApp({
        db: stubDb,
        token,
        gemini: {
          async generateJson(prompt: string) {
            prompts.push(prompt);
            return validDraft;
          },
        },
      });

      const res = await app.inject({
        method: 'POST',
        url: '/ai/recipe-from-ingredients',
        headers: authHeaders,
        payload: { ...validRequest, toolNames: ['Chef knife'] },
      });

      expect(res.statusCode).toBe(200);
      expect(prompts[0]).toContain('- "Chef knife"');
      await app.close();
    });

    it('returns 502 badModelOutput when model returns negative grams', async () => {
      const badDraft = {
        ...validDraft,
        ingredients: [
          {
            ingredientId: '0199b8d0-0000-7000-8000-000000000010',
            rawGrams: -100,
          },
        ],
      };
      const app = buildApp({
        db: stubDb,
        token,
        gemini: makeFakeGemini(badDraft),
      });

      const res = await app.inject({
        method: 'POST',
        url: '/ai/recipe-from-ingredients',
        headers: authHeaders,
        payload: validRequest,
      });

      expect(res.statusCode).toBe(502);
      expect(res.json()).toEqual({ error: 'badModelOutput' });
      await app.close();
    });

    it('returns 502 badModelOutput when model references an ingredient id not in the request', async () => {
      const badDraft = {
        ...validDraft,
        ingredients: [
          {
            ingredientId: '0199b8d0-0000-7000-8000-000000000099',
            rawGrams: 200,
          },
        ],
      };
      const app = buildApp({
        db: stubDb,
        token,
        gemini: makeFakeGemini(badDraft),
      });

      const res = await app.inject({
        method: 'POST',
        url: '/ai/recipe-from-ingredients',
        headers: authHeaders,
        payload: validRequest,
      });

      expect(res.statusCode).toBe(502);
      expect(res.json()).toEqual({ error: 'badModelOutput' });
      await app.close();
    });

    it('returns 502 badModelOutput when model output is missing required fields or throws', async () => {
      const appMissing = buildApp({
        db: stubDb,
        token,
        gemini: makeFakeGemini({ name: 'Incomplete' }),
      });
      const resMissing = await appMissing.inject({
        method: 'POST',
        url: '/ai/recipe-from-ingredients',
        headers: authHeaders,
        payload: validRequest,
      });
      expect(resMissing.statusCode).toBe(502);
      expect(resMissing.json()).toEqual({ error: 'badModelOutput' });
      await appMissing.close();

      const appThrowing = buildApp({
        db: stubDb,
        token,
        gemini: {
          async generateJson() {
            throw new Error('Malformed JSON from upstream');
          },
        },
      });
      const resThrowing = await appThrowing.inject({
        method: 'POST',
        url: '/ai/recipe-from-ingredients',
        headers: authHeaders,
        payload: validRequest,
      });
      expect(resThrowing.statusCode).toBe(502);
      expect(resThrowing.json()).toEqual({ error: 'badModelOutput' });
      await appThrowing.close();
    });

    it('returns 503 aiNotConfigured when Gemini client is not configured', async () => {
      const app = buildApp({ db: stubDb, token, gemini: null });

      const res = await app.inject({
        method: 'POST',
        url: '/ai/recipe-from-ingredients',
        headers: authHeaders,
        payload: validRequest,
      });

      expect(res.statusCode).toBe(503);
      expect(res.json()).toEqual({ error: 'aiNotConfigured' });
      await app.close();
    });

    it('returns 401 unauthorized without valid token', async () => {
      const app = buildApp({
        db: stubDb,
        token,
        gemini: makeFakeGemini(validDraft),
      });

      const res = await app.inject({
        method: 'POST',
        url: '/ai/recipe-from-ingredients',
        payload: validRequest,
      });

      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthorized' });
      await app.close();
    });

    it('returns 502 badModelOutput when servings is not an integer >= 1', async () => {
      for (const badServings of [0, -1, 0.5, 2.5]) {
        const app = buildApp({
          db: stubDb,
          token,
          gemini: makeFakeGemini({ ...validDraft, servings: badServings }),
        });

        const res = await app.inject({
          method: 'POST',
          url: '/ai/recipe-from-ingredients',
          headers: authHeaders,
          payload: validRequest,
        });

        expect(res.statusCode).toBe(502);
        expect(res.json()).toEqual({ error: 'badModelOutput' });
        await app.close();
      }
    });
  });

  describe('POST /ai/ingredient-macros', () => {
    const validRequest = { locale: 'es' as const, name: 'Pechuga de pollo' };
    const validMacros = { kcal: 120, protein: 22.5, fat: 2.6, fiber: 0 };

    it('passes through valid ingredient macros with 200', async () => {
      const app = buildApp({
        db: stubDb,
        token,
        gemini: makeFakeGemini(validMacros),
      });

      const res = await app.inject({
        method: 'POST',
        url: '/ai/ingredient-macros',
        headers: authHeaders,
        payload: validRequest,
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual(validMacros);
      await app.close();
    });

    it('returns 502 badModelOutput when protein is 120 (> 100)', async () => {
      const app = buildApp({
        db: stubDb,
        token,
        gemini: makeFakeGemini({ kcal: 480, protein: 120, fat: 0, fiber: 0 }),
      });

      const res = await app.inject({
        method: 'POST',
        url: '/ai/ingredient-macros',
        headers: authHeaders,
        payload: validRequest,
      });

      expect(res.statusCode).toBe(502);
      expect(res.json()).toEqual({ error: 'badModelOutput' });
      await app.close();
    });

    it('returns 502 badModelOutput when protein + fat + fiber exceeds 100 or kcal > 900 or negative', async () => {
      const badPayloads = [
        { kcal: 500, protein: 50, fat: 40, fiber: 20 },
        { kcal: 950, protein: 0, fat: 100, fiber: 0 },
        { kcal: -10, protein: 10, fat: 5, fiber: 2 },
        { kcal: 100, protein: 10, fat: 5 }, // missing fiber
      ];

      for (const payload of badPayloads) {
        const app = buildApp({
          db: stubDb,
          token,
          gemini: makeFakeGemini(payload),
        });

        const res = await app.inject({
          method: 'POST',
          url: '/ai/ingredient-macros',
          headers: authHeaders,
          payload: validRequest,
        });

        expect(res.statusCode).toBe(502);
        expect(res.json()).toEqual({ error: 'badModelOutput' });
        await app.close();
      }
    });

    it('returns 503 aiNotConfigured when Gemini client is not configured', async () => {
      const app = buildApp({ db: stubDb, token, gemini: null });

      const res = await app.inject({
        method: 'POST',
        url: '/ai/ingredient-macros',
        headers: authHeaders,
        payload: validRequest,
      });

      expect(res.statusCode).toBe(503);
      expect(res.json()).toEqual({ error: 'aiNotConfigured' });
      await app.close();
    });
  });
});
