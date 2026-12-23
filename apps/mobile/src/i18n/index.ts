import * as Localization from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import en from './en.json';
import es from './es.json';

export const APP_LOCALE_SETTING_KEY = 'app_locale' as const;

export const SUPPORTED_LOCALES = ['en', 'es'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export type LocaleOverride = 'system' | SupportedLocale;

export interface LocaleStorage {
  get(key: string): string | null | Promise<string | null>;
  set(key: string, value: string): void | Promise<void>;
}

let activeStorage: LocaleStorage | null = null;
let currentOverride: LocaleOverride = 'system';

/** Registers the persistent storage backing locale overrides (e.g. SQLite appSettings). */
export function configureLocaleStorage(storage: LocaleStorage | null): void {
  activeStorage = storage;
}

/** Resolves the device's preferred supported language ('es' or 'en'). */
export function resolveDeviceLocale(): SupportedLocale {
  try {
    const locales = Localization.getLocales();
    const first = locales?.[0];
    const code = first?.languageCode?.toLowerCase();
    if (code === 'es') return 'es';
  } catch {
    // Fallback to English if localization is unavailable in the runtime.
  }
  return 'en';
}

/** Maps a user override ('system' | 'en' | 'es') to an active translation language. */
export function resolveEffectiveLocale(override: LocaleOverride): SupportedLocale {
  if (override === 'en' || override === 'es') {
    return override;
  }
  return resolveDeviceLocale();
}

export function isLocaleOverride(value: unknown): value is LocaleOverride {
  return value === 'system' || value === 'en' || value === 'es';
}

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      es: { translation: es },
    },
    lng: resolveDeviceLocale(),
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });
}

export function getLocaleOverride(): LocaleOverride {
  return currentOverride;
}

/** Reads the persisted locale override from storage under `app_locale`. */
export async function loadLocaleOverride(
  storage: LocaleStorage | null = activeStorage,
): Promise<LocaleOverride> {
  if (!storage) return currentOverride;
  const stored = await storage.get(APP_LOCALE_SETTING_KEY);
  return isLocaleOverride(stored) ? stored : 'system';
}

/** Persists the override (when storage is available) and updates i18next immediately. */
export async function setLocaleOverride(
  override: LocaleOverride,
  storage: LocaleStorage | null = activeStorage,
): Promise<SupportedLocale> {
  currentOverride = override;
  if (storage) {
    await storage.set(APP_LOCALE_SETTING_KEY, override);
  }
  const effective = resolveEffectiveLocale(override);
  if (i18n.language !== effective) {
    await i18n.changeLanguage(effective);
  }
  return effective;
}

/** Loads any persisted override from storage and activates its language. */
export async function initLocaleFromStorage(
  storage: LocaleStorage | null = activeStorage,
): Promise<SupportedLocale> {
  const override = await loadLocaleOverride(storage);
  currentOverride = override;
  const effective = resolveEffectiveLocale(override);
  if (i18n.language !== effective) {
    await i18n.changeLanguage(effective);
  }
  return effective;
}

/** Hook returning the active i18next translation function. */
export function useT() {
  const { t } = useTranslation();
  return t;
}

/**
 * Active language code for date formatting. Read it through this hook: the
 * React Compiler treats the global `i18n.language` as non-reactive.
 */
export function useLocale(): string {
  const { i18n: active } = useTranslation();
  return active.language || 'en';
}

export { i18n };
