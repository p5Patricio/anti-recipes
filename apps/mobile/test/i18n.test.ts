import { describe, expect, it } from '@jest/globals';
import { statusColor, colors } from '../src/theme/colors';
import en from '../src/i18n/en.json';
import es from '../src/i18n/es.json';
import {
  APP_LOCALE_SETTING_KEY,
  i18n,
  loadLocaleOverride,
  setLocaleOverride,
  type LocaleStorage,
} from '../src/i18n';

function createMemoryStorage(initial: Record<string, string> = {}): LocaleStorage {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    get: (key) => store.get(key) ?? null,
    set: (key, value) => {
      store.set(key, value);
    },
  };
}

describe('i18n translation bundles', () => {
  it('en.json and es.json have identical key sets', () => {
    const enKeys = Object.keys(en).sort();
    const esKeys = Object.keys(es).sort();
    expect(enKeys.length).toBeGreaterThan(400);
    expect(esKeys).toEqual(enKeys);
  });

  it('uses i18next {{placeholder}} syntax with no leftover single braces', () => {
    for (const [lang, bundle] of [
      ['en', en],
      ['es', es],
    ] as const) {
      for (const [key, value] of Object.entries(bundle)) {
        const withoutInterpolations = value.replace(/\{\{[a-zA-Z0-9_]+\}\}/g, '');
        expect({ lang, key, leftover: /[{}]/.test(withoutInterpolations) }).toEqual({
          lang,
          key,
          leftover: false,
        });
      }
    }
  });

  it('supports pluralization and context in English and Spanish', async () => {
    await setLocaleOverride('en');
    expect(i18n.t('plannerPortions', { count: 1, grams: 150 })).toBe(
      '1 portion of 150 g cooked',
    );
    expect(i18n.t('plannerPortions', { count: 3, grams: 150 })).toBe(
      '3 portions of 150 g cooked',
    );
    expect(i18n.t('mealLogCaloriesStatus', { context: 'within' })).toBe(
      'Calories · On target',
    );

    await setLocaleOverride('es');
    expect(i18n.t('plannerPortions', { count: 1, grams: 150 })).toBe(
      '1 porción de 150 g cocidos',
    );
    expect(i18n.t('plannerPortions', { count: 3, grams: 150 })).toBe(
      '3 porciones de 150 g cocidos',
    );
    expect(i18n.t('mealLogCaloriesStatus', { context: 'within' })).toBe(
      'Calorías · En el objetivo',
    );
  });

  it('persists locale override under app_locale and restores it', async () => {
    const storage = createMemoryStorage();
    await setLocaleOverride('es', storage);
    expect(storage.get(APP_LOCALE_SETTING_KEY)).toBe('es');
    expect(i18n.language).toBe('es');

    await setLocaleOverride('en', storage);
    expect(storage.get(APP_LOCALE_SETTING_KEY)).toBe('en');
    expect(i18n.language).toBe('en');

    await setLocaleOverride('system', storage);
    expect(storage.get(APP_LOCALE_SETTING_KEY)).toBe('system');
    expect(await loadLocaleOverride(storage)).toBe('system');
  });
});

describe('theme tokens and statusColor', () => {
  it('matches exact Global Constraints palette tokens', () => {
    expect(colors.ink).toBe('#0B0B0C');
    expect(colors.surface).toBe('#161517');
    expect(colors.surfaceRaised).toBe('#211F21');
    expect(colors.outline).toBe('#3A3638');
    expect(colors.cream).toBe('#F2E6CF');
    expect(colors.creamMuted).toBe('#B9AE9A');
    expect(colors.inkRed).toBe('#BF2D28');
    expect(colors.inkRedLight).toBe('#E8645B');
    expect(colors.blossom).toBe('#F2A0B0');
    expect(colors.kraft).toBe('#C9A27A');
    expect(colors.error).toBe('#FF7F73');
  });

  it('maps target statuses to blossom, kraft and inkRedLight', () => {
    expect(statusColor('within')).toBe(colors.blossom);
    expect(statusColor('below')).toBe(colors.kraft);
    expect(statusColor('above')).toBe(colors.inkRedLight);
  });
});
