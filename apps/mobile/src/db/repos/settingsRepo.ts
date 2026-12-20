import { and, eq, isNull } from 'drizzle-orm';
import { newId } from '@anti-recipes/shared';
import type { LocaleStorage } from '../../i18n';
import type { AppDb } from '../client';
import { softDelete, write } from '../outbox';
import { appSettings } from '../schema';

/** Returns the setting string for [key], or null if not stored. */
export function getSetting(db: AppDb, key: string): string | null {
  const row = db
    .select()
    .from(appSettings)
    .where(and(eq(appSettings.key, key), isNull(appSettings.deletedAt)))
    .get();
  return row?.value ?? null;
}

/** Sets or updates the setting string for [key] through the single write path. */
export function setSetting(
  db: AppDb,
  key: string,
  value: string,
  now?: number,
): void {
  db.transaction((tx) => {
    const existing = tx
      .select()
      .from(appSettings)
      .where(and(eq(appSettings.key, key), isNull(appSettings.deletedAt)))
      .get();

    const ts = now ?? Date.now();
    write(
      tx,
      'appSettings',
      {
        id: existing?.id ?? newId(ts),
        key,
        value,
        deletedAt: null,
      },
      { updatedAt: ts },
    );
  });
}

/** Soft-deletes the setting stored under [key]. */
export function deleteSetting(db: AppDb, key: string, now?: number): boolean {
  return db.transaction((tx) => {
    const existing = tx
      .select()
      .from(appSettings)
      .where(and(eq(appSettings.key, key), isNull(appSettings.deletedAt)))
      .get();
    if (!existing) return false;
    return softDelete(tx, 'appSettings', existing.id, {
      updatedAt: now ?? Date.now(),
    });
  });
}

/** Loads all active settings as a key-value record. */
export function loadAll(db: AppDb): Record<string, string> {
  const rows = db
    .select()
    .from(appSettings)
    .where(isNull(appSettings.deletedAt))
    .all();
  const out: Record<string, string> = {};
  for (const row of rows) {
    out[row.key] = row.value;
  }
  return out;
}

/** Bridges i18n locale override persistence to SQLite `app_settings`. */
export function createSettingsLocaleStorage(db: AppDb): LocaleStorage {
  return {
    get: (key) => getSetting(db, key),
    set: (key, value) => setSetting(db, key, value),
  };
}
