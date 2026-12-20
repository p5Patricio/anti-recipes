import {
  ingredientMacrosRequestSchema,
  ingredientMacrosSchema,
  recipeDraftSchema,
  recipeFromIngredientsRequestSchema,
} from '@anti-recipes/shared';
import type { FastifyInstance } from 'fastify';
import type { GeminiClient } from '../ai/geminiClient';
import {
  buildIngredientMacrosPrompt,
  buildRecipeFromIngredientsPrompt,
  INGREDIENT_MACROS_JSON_SCHEMA,
  RECIPE_DRAFT_JSON_SCHEMA,
} from '../ai/prompts';

export function registerAiRoutes(
  app: FastifyInstance,
  gemini: GeminiClient | null,
): void {
  app.post('/ai/recipe-from-ingredients', async (request, reply) => {
    if (!gemini) {
      return reply.code(503).send({ error: 'aiNotConfigured' });
    }

    const reqParsed = recipeFromIngredientsRequestSchema.safeParse(
      request.body,
    );
    if (!reqParsed.success) {
      return reply.code(400).send({
        error: 'invalidRequest',
        detail: reqParsed.error.issues[0]?.message ?? 'Invalid request body',
      });
    }

    const input = reqParsed.data;
    const allowedIds = new Set(input.ingredients.map((i) => i.id));
    const prompt = buildRecipeFromIngredientsPrompt(input);

    let rawOutput: unknown;
    try {
      rawOutput = await gemini.generateJson(prompt, RECIPE_DRAFT_JSON_SCHEMA);
    } catch {
      return reply.code(502).send({ error: 'badModelOutput' });
    }

    const outParsed = recipeDraftSchema.safeParse(rawOutput);
    if (!outParsed.success) {
      return reply.code(502).send({ error: 'badModelOutput' });
    }

    const hasUnknownIngredient = outParsed.data.ingredients.some(
      (item) => !allowedIds.has(item.ingredientId),
    );
    if (hasUnknownIngredient) {
      return reply.code(502).send({ error: 'badModelOutput' });
    }

    return reply.code(200).send(outParsed.data);
  });

  app.post('/ai/ingredient-macros', async (request, reply) => {
    if (!gemini) {
      return reply.code(503).send({ error: 'aiNotConfigured' });
    }

    const reqParsed = ingredientMacrosRequestSchema.safeParse(request.body);
    if (!reqParsed.success) {
      return reply.code(400).send({
        error: 'invalidRequest',
        detail: reqParsed.error.issues[0]?.message ?? 'Invalid request body',
      });
    }

    const prompt = buildIngredientMacrosPrompt(reqParsed.data);

    let rawOutput: unknown;
    try {
      rawOutput = await gemini.generateJson(
        prompt,
        INGREDIENT_MACROS_JSON_SCHEMA,
      );
    } catch {
      return reply.code(502).send({ error: 'badModelOutput' });
    }

    const outParsed = ingredientMacrosSchema.safeParse(rawOutput);
    if (!outParsed.success) {
      return reply.code(502).send({ error: 'badModelOutput' });
    }

    return reply.code(200).send(outParsed.data);
  });
}
