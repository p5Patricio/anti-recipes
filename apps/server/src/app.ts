import { createHash, timingSafeEqual } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Db } from 'mongodb';
import type { GeminiClient } from './ai/geminiClient';
import { registerAiRoutes } from './routes/ai';
import { registerExportRoutes } from './routes/export';
import { registerHealthRoute } from './routes/health';
import { registerSyncRoutes } from './routes/sync';

export type { GeminiClient } from './ai/geminiClient';

export interface AppDeps {
  readonly db: Db;
  readonly token: string;
  readonly gemini?: GeminiClient | null;
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function isAuthorized(
  headerValue: string | undefined,
  expectedToken: string,
): boolean {
  if (!headerValue || !expectedToken) return false;
  const prefix = 'Bearer ';
  if (!headerValue.startsWith(prefix)) return false;

  const provided = headerValue.slice(prefix.length);
  return timingSafeEqual(sha256(provided), sha256(expectedToken));
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const app = Fastify({ logger: false });

  app.addHook('onRequest', async (request, reply) => {
    const authHeader = request.headers.authorization;
    if (!isAuthorized(authHeader, deps.token)) {
      return reply.code(401).send({ error: 'unauthorized' });
    }
  });

  registerHealthRoute(app);
  registerSyncRoutes(app, deps.db);
  registerExportRoutes(app, deps.db);
  registerAiRoutes(app, deps.gemini ?? null);

  return app;
}
