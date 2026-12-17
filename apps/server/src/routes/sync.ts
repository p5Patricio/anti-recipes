import {
  ENTITY_NAMES,
  ENTITY_SCHEMAS,
  type EntityName,
  type EntityRow,
} from '@anti-recipes/shared';
import type { FastifyInstance } from 'fastify';
import type { Db } from 'mongodb';
import { upsertEntityRows } from '../db/mongo';

export const MAX_SYNC_BATCH_SIZE = 500;

const ENTITY_NAME_SET = new Set<string>(ENTITY_NAMES);

function isEntityName(value: unknown): value is EntityName {
  return typeof value === 'string' && ENTITY_NAME_SET.has(value);
}

export function registerSyncRoutes(app: FastifyInstance, db: Db): void {
  app.post('/sync/push', async (request, reply) => {
    const body = request.body;
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      return reply.code(400).send({
        error: 'invalidRequest',
        detail: 'Expected JSON object body with entity and rows',
      });
    }

    const { entity, rows } = body as Record<string, unknown>;
    if (!isEntityName(entity)) {
      return reply.code(400).send({
        error: 'invalidRequest',
        detail: `Unknown entity: ${String(entity)}`,
      });
    }

    if (!Array.isArray(rows)) {
      return reply.code(400).send({
        error: 'invalidRequest',
        detail: 'Expected "rows" to be an array',
      });
    }

    if (rows.length > MAX_SYNC_BATCH_SIZE) {
      return reply.code(400).send({
        error: 'batchTooLarge',
        max: MAX_SYNC_BATCH_SIZE,
      });
    }

    const schema = ENTITY_SCHEMAS[entity];
    const validated: EntityRow[] = [];
    for (let index = 0; index < rows.length; index += 1) {
      const parsed = schema.safeParse(rows[index]);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const path = issue?.path.join('.') ?? '';
        const msg = issue?.message ?? 'invalid row';
        return reply.code(400).send({
          error: 'invalidRow',
          index,
          detail: path ? `${path}: ${msg}` : msg,
        });
      }
      validated.push(parsed.data);
    }

    const accepted = await upsertEntityRows(
      db,
      entity,
      validated as EntityRow<typeof entity>[],
    );

    return reply.code(200).send({ accepted });
  });
}
