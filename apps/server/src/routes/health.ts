import type { FastifyInstance } from 'fastify';

export const SERVER_VERSION = '0.1.0';

export function registerHealthRoute(app: FastifyInstance): void {
  app.get('/health', async () => {
    return {
      ok: true,
      version: SERVER_VERSION,
    };
  });
}
