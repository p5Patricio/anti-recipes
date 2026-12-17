import { describe, expect, it } from 'vitest';
import {
  parseBackup,
  serializeBackup,
} from '../../src/backup/backupV3';
import { ENTITY_NAMES } from '../../src/schema/entities';
import v1Fixture from '../fixtures/v1.json';
import v2Fixture from '../fixtures/v2.json';
import v3Fixture from '../fixtures/v3.json';

describe('backupV3 codec', () => {
  it('round-trips a v3 fixture identically', () => {
    const raw = JSON.stringify(v3Fixture);
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.backup).toEqual(v3Fixture);

    const reserialized = serializeBackup(parsed.backup);
    const reparsed = parseBackup(reserialized);
    expect(reparsed.ok).toBe(true);
    if (!reparsed.ok) return;
    expect(reparsed.backup).toEqual(v3Fixture);
  });

  it('lists all 16 entities in foreign-key dependency order', () => {
    expect(ENTITY_NAMES).toEqual([
      'userProfiles',
      'dayTypeTargets',
      'weekSchedule',
      'ingredients',
      'tools',
      'recipes',
      'recipeIngredients',
      'recipeSteps',
      'recipeTools',
      'batchSessions',
      'batchItems',
      'mealLogs',
      'mealComponents',
      'hydrationLogs',
      'dayLogs',
      'appSettings',
    ]);
  });

  it('returns notJson for truncated text and non-object JSON', () => {
    expect(parseBackup('{"format": "anti-recipes-backup"')).toEqual(
      expect.objectContaining({ ok: false, error: 'notJson' }),
    );
    expect(parseBackup('')).toEqual(
      expect.objectContaining({ ok: false, error: 'notJson' }),
    );
    expect(parseBackup('[]')).toEqual(
      expect.objectContaining({ ok: false, error: 'notJson' }),
    );
    expect(parseBackup(null)).toEqual(
      expect.objectContaining({ ok: false, error: 'notJson' }),
    );
  });

  it('returns wrongFormat when format is not anti-recipes-backup', () => {
    expect(parseBackup({ format: 'x' })).toEqual(
      expect.objectContaining({ ok: false, error: 'wrongFormat' }),
    );
    expect(parseBackup(JSON.stringify({ format: 'other', version: 3 }))).toEqual(
      expect.objectContaining({ ok: false, error: 'wrongFormat' }),
    );
  });

  it('returns unsupportedVersion for versions outside 1..3', () => {
    expect(
      parseBackup({ format: 'anti-recipes-backup', version: 4 }),
    ).toEqual(
      expect.objectContaining({ ok: false, error: 'unsupportedVersion' }),
    );
    expect(
      parseBackup({ format: 'anti-recipes-backup', version: 0 }),
    ).toEqual(
      expect.objectContaining({ ok: false, error: 'unsupportedVersion' }),
    );
  });

  it('returns invalidRow naming the table when a recipe has kcal: "abc"', () => {
    const broken = structuredClone(v3Fixture) as Record<string, unknown>;
    const tables = broken.tables as Record<string, Record<string, unknown>[]>;
    tables.recipes[0] = { ...tables.recipes[0], kcal: 'abc' };

    const result = parseBackup(broken);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe('invalidRow');
    expect(result.detail).toContain('recipes');
  });

  it('returns invalidRow naming ingredients when kcal100 is not a number', () => {
    const broken = structuredClone(v3Fixture) as Record<string, unknown>;
    const tables = broken.tables as Record<string, Record<string, unknown>[]>;
    tables.ingredients[0] = { ...tables.ingredients[0], kcal100: 'abc' };

    const result = parseBackup(broken);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe('invalidRow');
    expect(result.detail).toContain('ingredients');
  });

  it('rejects a mealComponent with both batchItemId and ingredientId set', () => {
    const broken = structuredClone(v3Fixture) as Record<string, unknown>;
    const tables = broken.tables as Record<string, Record<string, unknown>[]>;
    tables.mealComponents[0] = {
      ...tables.mealComponents[0],
      ingredientId: '0199b8d0-0000-7000-8000-000000000010',
    };

    const result = parseBackup(broken);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe('invalidRow');
    expect(result.detail).toContain('mealComponents');
  });

  it('accepts v1 and v2 backups via parseBackup and converts them to v3', () => {
    const fromV1 = parseBackup(v1Fixture, 1_760_000_000_000);
    expect(fromV1.ok).toBe(true);
    if (fromV1.ok) {
      expect(fromV1.backup.version).toBe(3);
      expect(fromV1.backup.tables.dayLogs).toEqual([]);
      expect(fromV1.backup.tables.appSettings).toEqual([]);
    }

    const fromV2 = parseBackup(v2Fixture, 1_760_000_000_000);
    expect(fromV2.ok).toBe(true);
    if (fromV2.ok) {
      expect(fromV2.backup.version).toBe(3);
      expect(fromV2.backup.tables.dayLogs).toHaveLength(1);
      expect(fromV2.backup.tables.appSettings).toHaveLength(1);
    }
  });
});
