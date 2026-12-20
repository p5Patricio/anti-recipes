import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  ENTITY_NAMES,
  serializeBackup,
  type BackupV3,
  type EntityName,
  type ParseBackupError,
} from '@anti-recipes/shared';
import type { TFunction } from 'i18next';
import { exportBackup, type AppDb } from '../db';

export type BackupRowCounts = Record<EntityName, number>;

export type ExportBackupFileResult =
  | {
      readonly exported: true;
      readonly uri: string;
      readonly fileName: string;
      readonly totalRows: number;
      readonly counts: BackupRowCounts;
      readonly shared: boolean;
    }
  | {
      readonly exported: false;
      readonly reason: 'failed';
      readonly error: string;
    };

export type PickBackupJsonResult =
  | { readonly canceled: true }
  | { readonly canceled: false; readonly content: string; readonly name: string }
  | { readonly canceled: false; readonly error: 'unreadable' };

/** Formats a local backup filename matching the Flutter naming scheme. */
export function backupFileName(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return (
    `anti-recipes-backup-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}` +
    `-${two(now.getHours())}${two(now.getMinutes())}.json`
  );
}

/** Counts rows per entity table in a BackupV3 document. */
export function countBackupRows(backup: BackupV3): {
  readonly total: number;
  readonly counts: BackupRowCounts;
} {
  const counts = {} as BackupRowCounts;
  let total = 0;
  for (const entity of ENTITY_NAMES) {
    const n = backup.tables[entity].length;
    counts[entity] = n;
    total += n;
  }
  return { total, counts };
}

const ENTITY_LABEL_KEYS: Record<EntityName, string> = {
  userProfiles: 'backupTableUserProfiles',
  dayTypeTargets: 'backupTableDayTypeTargetRows',
  weekSchedule: 'backupTableWeekScheduleEntries',
  ingredients: 'backupTableIngredients',
  tools: 'backupTableTools',
  recipes: 'backupTableRecipes',
  recipeIngredients: 'backupTableRecipeIngredients',
  recipeSteps: 'backupTableRecipeSteps',
  recipeTools: 'backupTableRecipeTools',
  batchSessions: 'backupTableBatchSessions',
  batchItems: 'backupTableBatchItems',
  mealLogs: 'backupTableMealLogs',
  mealComponents: 'backupTableMealComponents',
  hydrationLogs: 'backupTableHydrationLogs',
  dayLogs: 'backupTableDayLogs',
  appSettings: 'backupTableAppSettings',
};

/** Localized label for an entity name (e.g. `recipes` -> "Recipes"). */
export function backupEntityLabel(t: TFunction, entity: EntityName): string {
  return t(ENTITY_LABEL_KEYS[entity]);
}

/** Formats non-empty table counts as `"Recipes: 3, Meals: 5"` or `"no data"`. */
export function describeBackupCounts(
  t: TFunction,
  counts: Partial<Record<EntityName, number>>,
): string {
  const parts: string[] = [];
  for (const entity of ENTITY_NAMES) {
    const count = counts[entity] ?? 0;
    if (count > 0) {
      parts.push(
        t('backupCountEntry', {
          label: backupEntityLabel(t, entity),
          count,
        }),
      );
    }
  }
  return parts.length === 0 ? t('backupNoData') : parts.join(', ');
}

/** Maps a `parseBackup` error code + detail to a clear localized user message. */
export function formatParseBackupError(
  t: TFunction,
  error: ParseBackupError,
  detail?: string,
): string {
  switch (error) {
    case 'notJson':
      return t('backupErrorNotValidJson');
    case 'wrongFormat':
      return t('backupErrorNotABackup');
    case 'unsupportedVersion':
      return t('backupErrorUnsupportedVersion', { detail: detail ?? '' }).trim();
    case 'invalidRow':
      return t('backupErrorInvalidRowDetail', { detail: detail ?? '' }).trim();
  }
}

/**
 * Exports the whole local SQLite database as a BackupV3 JSON file under
 * `<documentDirectory>/backups/` and opens the system share sheet when available.
 */
export async function exportBackupToFile(
  db: AppDb,
  dialogTitle: string,
  now: Date = new Date(),
): Promise<ExportBackupFileResult> {
  try {
    const backup = exportBackup(db, now);
    const { total, counts } = countBackupRows(backup);
    const fileName = backupFileName(now);

    const backupsDir = new Directory(Paths.document, 'backups');
    if (!backupsDir.exists) {
      backupsDir.create({ intermediates: true, idempotent: true });
    }

    const file = new File(backupsDir, fileName);
    await file.write(serializeBackup(backup));

    let shared = false;
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle,
      });
      shared = true;
    }

    return {
      exported: true,
      uri: file.uri,
      fileName,
      totalRows: total,
      counts,
      shared,
    };
  } catch (err) {
    return {
      exported: false,
      reason: 'failed',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Picks a JSON backup file via expo-document-picker and reads its text content. */
export async function pickBackupJson(): Promise<PickBackupJsonResult> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (picked.canceled || !picked.assets || picked.assets.length === 0) {
    return { canceled: true };
  }

  const asset = picked.assets[0];
  if (!asset?.uri) {
    return { canceled: false, error: 'unreadable' };
  }

  try {
    const file = new File(asset.uri);
    const content = await file.text();
    return { canceled: false, content, name: asset.name };
  } catch {
    return { canceled: false, error: 'unreadable' };
  }
}
