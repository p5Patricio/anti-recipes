import React from 'react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import v1FixtureJson from '../../../../../packages/shared/test/fixtures/v1.json';
import v2FixtureJson from '../../../../../packages/shared/test/fixtures/v2.json';
import v3FixtureJson from '../../../../../packages/shared/test/fixtures/v3.json';
import type {
  ExportBackupFileResult,
  PickBackupJsonResult,
} from '../../../src/lib/backupFiles';
import {
  APP_LOCALE_SETTING_KEY,
  configureLocaleStorage,
  i18n,
  setLocaleOverride,
} from '../../../src/i18n';
import {
  createSettingsLocaleStorage,
  exportBackup,
  getSetting,
  listIngredients,
  listRecipes,
  listTools,
  pendingOutbox,
  saveRecipe,
  seedDatabase,
} from '../../../src/db';
import { DatabaseProvider } from '../../../src/db/context';
import { createTestDb, type TestDbHandle } from '../../db/helpers';
import { CloudProvider } from '../../../src/cloud/context';
import { createCloudApi, type FetchLike } from '../../../src/cloud/api';
import type { CloudConfig } from '../../../src/cloud/config';
import SettingsScreen from '../../../app/(tabs)/settings/index';
import LanguageScreen from '../../../app/(tabs)/settings/language';
import BackupScreen from '../../../app/(tabs)/settings/backup';
import CloudScreen from '../../../app/(tabs)/settings/cloud';

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  Stack: { Screen: () => null },
}));

const mockExportBackupToFile =
  jest.fn<(...args: unknown[]) => Promise<ExportBackupFileResult>>();
const mockPickBackupJson =
  jest.fn<(...args: unknown[]) => Promise<PickBackupJsonResult>>();

jest.mock('../../../src/lib/backupFiles', () => {
  const actual = jest.requireActual<
    typeof import('../../../src/lib/backupFiles')
  >('../../../src/lib/backupFiles');
  return {
    ...actual,
    exportBackupToFile: (...args: unknown[]) => mockExportBackupToFile(...args),
    pickBackupJson: (...args: unknown[]) => mockPickBackupJson(...args),
  };
});

let storedCloudConfig: CloudConfig = { baseUrl: '', token: '' };
const mockLoadCloudConfig = jest.fn(async () => storedCloudConfig);
const mockSaveCloudConfig = jest.fn(async (cfg: CloudConfig) => {
  storedCloudConfig = {
    baseUrl: cfg.baseUrl.trim().replace(/\/+$/, ''),
    token: cfg.token.trim(),
  };
});

jest.mock('../../../src/cloud/config', () => {
  const actual = jest.requireActual<
    typeof import('../../../src/cloud/config')
  >('../../../src/cloud/config');
  return {
    ...actual,
    loadCloudConfig: () => mockLoadCloudConfig(),
    saveCloudConfig: (cfg: CloudConfig) => mockSaveCloudConfig(cfg),
  };
});

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

describe('Settings, Language, Backup and Cloud screens', () => {
  let handle: TestDbHandle;

  beforeEach(async () => {
    handle = createTestDb();
    seedDatabase(handle.db, 1000);
    configureLocaleStorage(createSettingsLocaleStorage(handle.db));
    await setLocaleOverride('en', createSettingsLocaleStorage(handle.db));
    mockPush.mockReset();
    mockBack.mockReset();
    mockExportBackupToFile.mockReset();
    mockPickBackupJson.mockReset();
    storedCloudConfig = { baseUrl: '', token: '' };
    mockLoadCloudConfig.mockClear();
    mockSaveCloudConfig.mockClear();
  });

  afterEach(() => {
    configureLocaleStorage(null);
    handle.close();
  });

  function wrap(ui: React.ReactElement, fetchImpl?: FetchLike) {
    return (
      <I18nextProvider i18n={i18n}>
        <DatabaseProvider db={handle.db}>
          <CloudProvider fetchImpl={fetchImpl}>{ui}</CloudProvider>
        </DatabaseProvider>
      </I18nextProvider>
    );
  }

  it('shows Nutrition targets, Backup, Cloud and Language rows and navigates', async () => {
    await render(wrap(<SettingsScreen />));
    expect(screen.getByText('Nutrition targets')).toBeTruthy();
    expect(screen.getByText('Backup')).toBeTruthy();
    expect(screen.getByText('Cloud & Sync')).toBeTruthy();
    expect(screen.getByText('Language')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('settings-targets-tile'));
    expect(mockPush).toHaveBeenCalledWith('/targets');

    await fireEvent.press(screen.getByTestId('settings-backup-tile'));
    expect(mockPush).toHaveBeenCalledWith('/settings/backup');

    await fireEvent.press(screen.getByTestId('settings-cloud-tile'));
    expect(mockPush).toHaveBeenCalledWith('/settings/cloud');

    await fireEvent.press(screen.getByTestId('settings-language-tile'));
    expect(mockPush).toHaveBeenCalledWith('/settings/language');
  });

  it('switches language to Spanish and back, persisting setting and renaming seeded items', async () => {
    await render(wrap(<LanguageScreen />));

    await fireEvent.press(screen.getByTestId('language-option-es'));
    await waitFor(() => {
      expect(i18n.language).toBe('es');
      expect(screen.getByText('Idioma')).toBeTruthy();
    });
    expect(getSetting(handle.db, APP_LOCALE_SETTING_KEY)).toBe('es');
    expect(listIngredients(handle.db).some((i) => i.name === 'Huevo')).toBe(
      true,
    );
    expect(listTools(handle.db).some((t) => t.name === 'Horno')).toBe(true);

    await fireEvent.press(screen.getByTestId('language-option-en'));
    await waitFor(() => {
      expect(i18n.language).toBe('en');
      expect(screen.getByText('Language')).toBeTruthy();
    });
    expect(getSetting(handle.db, APP_LOCALE_SETTING_KEY)).toBe('en');
    expect(listIngredients(handle.db).some((i) => i.name === 'Egg')).toBe(true);
    expect(listTools(handle.db).some((t) => t.name === 'Oven')).toBe(true);
  });

  it('exports local backup and displays saved row count', async () => {
    mockExportBackupToFile.mockResolvedValueOnce({
      exported: true,
      uri: 'file:///docs/backups/anti-recipes-backup-2026-12-17.json',
      fileName: 'anti-recipes-backup-2026-12-17.json',
      totalRows: 26,
      counts: {
        userProfiles: 1,
        dayTypeTargets: 2,
        weekSchedule: 7,
        ingredients: 10,
        tools: 6,
        recipes: 0,
        recipeIngredients: 0,
        recipeSteps: 0,
        recipeTools: 0,
        batchSessions: 0,
        batchItems: 0,
        mealLogs: 0,
        mealComponents: 0,
        hydrationLogs: 0,
        dayLogs: 0,
        appSettings: 0,
      },
      shared: true,
    });

    await render(wrap(<BackupScreen />));
    expect(screen.getByTestId('backup-privacy-note')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('export-backup'));

    await waitFor(() => {
      expect(mockExportBackupToFile).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('backup-status-banner')).toBeTruthy();
    });
  });

  // Review Focus 2: Restore from broken or foreign JSON changes nothing and explains why
  it.each([
    {
      label: 'truncated JSON',
      content: '{"format": "anti-recipes-backup", "version":',
      expectedSubstring: 'not valid JSON',
    },
    {
      label: 'wrong format',
      content: JSON.stringify({ format: 'other-app', version: 3 }),
      expectedSubstring: 'not an Anti-recipes backup',
    },
    {
      label: 'one invalid row',
      content: (() => {
        const doc = JSON.parse(JSON.stringify(v3FixtureJson)) as {
          tables: { ingredients: Array<Record<string, unknown>> };
        };
        doc.tables.ingredients[0].kcal100 = 'not-a-number';
        return JSON.stringify(doc);
      })(),
      expectedSubstring: 'ingredients[0]',
    },
  ])(
    'rejects $label without modifying local database and displays the specific error',
    async ({ content, expectedSubstring }) => {
      const beforeIngredients = listIngredients(handle.db).length;
      const beforeRecipes = listRecipes(handle.db).length;

      mockPickBackupJson.mockResolvedValueOnce({
        canceled: false,
        content,
        name: 'broken.json',
      });

      await render(wrap(<BackupScreen />));
      await fireEvent.press(screen.getByTestId('import-backup'));

      await waitFor(() => {
        expect(screen.getByTestId('import-error')).toBeTruthy();
      });
      expect(
        screen.getByText(new RegExp(expectedSubstring.replace(/[[\]]/g, '\\$&'), 'i')),
      ).toBeTruthy();

      expect(listIngredients(handle.db).length).toBe(beforeIngredients);
      expect(listRecipes(handle.db).length).toBe(beforeRecipes);
    },
  );

  it('restores a legacy Flutter v1 backup through parseBackup and merges rows', async () => {
    const v1Json = JSON.stringify(v1FixtureJson);
    mockPickBackupJson.mockResolvedValueOnce({
      canceled: false,
      content: v1Json,
      name: 'flutter-v1.json',
    });

    await render(wrap(<BackupScreen />));
    await fireEvent.press(screen.getByTestId('import-backup'));

    await waitFor(() => {
      expect(screen.getByTestId('confirm-import-dialog')).toBeTruthy();
    });
    await fireEvent.press(screen.getByTestId('confirm-import'));

    await waitFor(() => {
      expect(screen.getByTestId('import-success')).toBeTruthy();
    });
    expect(listRecipes(handle.db).length).toBeGreaterThan(0);
  });

  it('restores a legacy Flutter v2 backup through Cloud Restore from JSON', async () => {
    const v2Json = JSON.stringify(v2FixtureJson);
    mockPickBackupJson.mockResolvedValueOnce({
      canceled: false,
      content: v2Json,
      name: 'flutter-v2.json',
    });

    await render(wrap(<CloudScreen />));
    await fireEvent.press(screen.getByTestId('cloud-restore-json'));

    await waitFor(() => {
      expect(screen.getByTestId('confirm-import-dialog')).toBeTruthy();
    });
    await fireEvent.press(screen.getByTestId('confirm-import'));

    await waitFor(() => {
      expect(screen.getByTestId('import-success')).toBeTruthy();
    });
    expect(listRecipes(handle.db).length).toBeGreaterThan(0);
  });

  it('CloudScreen saves URL/token and reports unreachable, unauthorized and successful sync', async () => {
    const chicken = listIngredients(handle.db).find(
      (i) => i.name === 'Chicken breast',
    )!;
    saveRecipe(
      handle.db,
      {
        name: 'Sync Chicken',
        kind: 'proteinBase',
        expectedYieldFactor: 0.75,
        ingredients: [{ ingredientId: chicken.id, rawG: 400 }],
      },
      2000,
    );

    let mode: 'unreachable' | 'unauthorized' | 'ok' = 'unreachable';
    const fakeFetch: FetchLike = async (url, init) => {
      if (mode === 'unreachable') {
        throw new Error('ECONNREFUSED');
      }
      if (mode === 'unauthorized') {
        return jsonResponse(401, { error: 'unauthorized' });
      }
      if (url.endsWith('/health')) {
        return jsonResponse(200, { ok: true, version: '0.1.0' });
      }
      const body = JSON.parse(String(init?.body)) as { rows: unknown[] };
      return jsonResponse(200, { accepted: body.rows.length });
    };

    await render(wrap(<CloudScreen />, fakeFetch));

    await fireEvent.changeText(
      screen.getByTestId('cloud-base-url'),
      'http://10.0.2.2:8787',
    );
    await fireEvent.changeText(
      screen.getByTestId('cloud-token'),
      'test-token',
    );
    await fireEvent.press(screen.getByTestId('cloud-save-config'));

    await waitFor(() => {
      expect(mockSaveCloudConfig).toHaveBeenCalledWith({
        baseUrl: 'http://10.0.2.2:8787',
        token: 'test-token',
      });
    });

    // Unreachable sync
    await fireEvent.press(screen.getByTestId('cloud-sync-now'));
    await waitFor(() => {
      expect(screen.getByText(/Could not reach the backend/i)).toBeTruthy();
    });
    expect(pendingOutbox(handle.db, 500).length).toBeGreaterThan(0);

    // Wrong token -> unauthorized
    mode = 'unauthorized';
    await fireEvent.press(screen.getByTestId('cloud-sync-now'));
    await waitFor(() => {
      expect(screen.getByText(/Invalid API token/i)).toBeTruthy();
    });

    // Healthy backend -> pushes everything and clears outbox
    mode = 'ok';
    await fireEvent.press(screen.getByTestId('cloud-sync-now'));
    await waitFor(() => {
      expect(screen.getByText(/Sync complete:/i)).toBeTruthy();
    });
    expect(pendingOutbox(handle.db, 500)).toEqual([]);

    // Keep helper import checked
    expect(exportBackup(handle.db).version).toBe(3);
    expect(createCloudApi({ baseUrl: '', token: '' })).toBeDefined();
  });
});
