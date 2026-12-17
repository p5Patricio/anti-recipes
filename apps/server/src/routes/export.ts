import type { FastifyInstance } from 'fastify';
import type { Db } from 'mongodb';
import { exportAllEntities } from '../db/mongo';

export function registerExportRoutes(app: FastifyInstance, db: Db): void {
  app.get('/export', async (_request, reply) => {
    const now = new Date();
    const datePart = now.toISOString().slice(0, 10);
    const backup = await exportAllEntities(db, now);

    reply.header(
      'Content-Disposition',
      `attachment; filename="anti-recipes-${datePart}.json"`,
    );
    return reply.code(200).send(backup);
  });
}
