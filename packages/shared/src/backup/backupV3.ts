import {
  ENTITY_NAMES,
  ENTITY_SCHEMAS,
  isoTimestampSchema,
  type EntityName,
  type EntityRow,
} from '../schema/entities';
import {
  LegacyImportError,
  legacyToV3,
  type LegacyImportOptions,
} from './legacyImport';

export const BACKUP_FORMAT = 'anti-recipes-backup' as const;
export const BACKUP_VERSION = 3 as const;

export type BackupTables = {
  [E in EntityName]: EntityRow<E>[];
};

export interface BackupV3 {
  readonly format: typeof BACKUP_FORMAT;
  readonly version: typeof BACKUP_VERSION;
  readonly exportedAt: string;
  readonly tables: BackupTables;
}

export type ParseBackupError =
  | 'notJson'
  | 'wrongFormat'
  | 'unsupportedVersion'
  | 'invalidRow';

export type ParseBackupResult =
  | { readonly ok: true; readonly backup: BackupV3 }
  | { readonly ok: false; readonly error: ParseBackupError; readonly detail?: string };

export function serializeBackup(backup: BackupV3): string {
  return JSON.stringify(backup, null, 2);
}

/**
 * Parses and validates a backup JSON string or decoded object.
 *
 * Accepts backup format v3 directly, and v1/v2 (legacy Flutter backups) by
 * converting them via [legacyToV3]. Rejects invalid JSON, wrong formats,
 * unsupported versions, unknown tables, and schema-violating rows without
 * throwing.
 */
export function parseBackup(
  json: unknown,
  now: number = Date.now(),
  options?: LegacyImportOptions,
): ParseBackupResult {
  let root: unknown = json;
  if (typeof json === 'string') {
    try {
      root = JSON.parse(json);
    } catch (err) {
      return {
        ok: false,
        error: 'notJson',
        detail: err instanceof Error ? err.message : 'Invalid JSON',
      };
    }
  }

  if (root === null || typeof root !== 'object' || Array.isArray(root)) {
    return {
      ok: false,
      error: 'notJson',
      detail: 'Expected a JSON object',
    };
  }

  const record = root as Record<string, unknown>;
  if (record.format !== BACKUP_FORMAT) {
    return {
      ok: false,
      error: 'wrongFormat',
      detail: `Expected format "${BACKUP_FORMAT}", got ${JSON.stringify(record.format)}`,
    };
  }

  const version = record.version;
  if (
    typeof version !== 'number' ||
    !Number.isInteger(version) ||
    version < 1 ||
    version > BACKUP_VERSION
  ) {
    return {
      ok: false,
      error: 'unsupportedVersion',
      detail: `Unsupported backup version ${String(version)}`,
    };
  }

  if (version === 1 || version === 2) {
    try {
      const backup = legacyToV3(record, now, options);
      return { ok: true, backup };
    } catch (err) {
      if (err instanceof LegacyImportError) {
        return {
          ok: false,
          error: err.code,
          detail: err.message,
        };
      }
      return {
        ok: false,
        error: 'invalidRow',
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  }

  const exportedAtRes = isoTimestampSchema.safeParse(record.exportedAt);
  if (!exportedAtRes.success) {
    return {
      ok: false,
      error: 'invalidRow',
      detail: 'exportedAt: Expected a valid ISO 8601 timestamp string',
    };
  }

  const rawTables = record.tables;
  if (
    rawTables === null ||
    typeof rawTables !== 'object' ||
    Array.isArray(rawTables)
  ) {
    return {
      ok: false,
      error: 'invalidRow',
      detail: 'tables: Expected an object mapping entity names to row arrays',
    };
  }

  const tablesObj = rawTables as Record<string, unknown>;
  const known = new Set<string>(ENTITY_NAMES);
  for (const key of Object.keys(tablesObj)) {
    if (!known.has(key)) {
      return {
        ok: false,
        error: 'invalidRow',
        detail: `Unknown table "${key}"`,
      };
    }
  }

  const parsedTables: Partial<BackupTables> = {};
  for (const entity of ENTITY_NAMES) {
    const rawRows = tablesObj[entity];
    if (!Array.isArray(rawRows)) {
      return {
        ok: false,
        error: 'invalidRow',
        detail: `${entity}: Expected an array of rows`,
      };
    }
    const schema = ENTITY_SCHEMAS[entity];
    const validated: EntityRow[] = [];
    for (let i = 0; i < rawRows.length; i += 1) {
      const res = schema.safeParse(rawRows[i]);
      if (!res.success) {
        const issue = res.error.issues[0];
        const path = issue?.path.join('.') ?? '';
        const msg = issue?.message ?? 'invalid row';
        return {
          ok: false,
          error: 'invalidRow',
          detail: `${entity}[${i}]${path ? `.${path}` : ''}: ${msg}`,
        };
      }
      validated.push(res.data);
    }
    (parsedTables as Record<string, EntityRow[]>)[entity] = validated;
  }

  return {
    ok: true,
    backup: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: exportedAtRes.data,
      tables: parsedTables as BackupTables,
    },
  };
}
