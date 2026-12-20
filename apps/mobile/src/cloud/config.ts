import * as SecureStore from 'expo-secure-store';

export const CLOUD_BASE_URL_KEY = 'anti_recipes_cloud_url';
export const CLOUD_TOKEN_KEY = 'anti_recipes_cloud_token';

export interface CloudConfig {
  readonly baseUrl: string;
  readonly token: string;
}

export interface SecureStoreAdapter {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

const defaultStore: SecureStoreAdapter = {
  getItemAsync: (key) => SecureStore.getItemAsync(key),
  setItemAsync: (key, value) => SecureStore.setItemAsync(key, value),
  deleteItemAsync: (key) => SecureStore.deleteItemAsync(key),
};

/** Trims whitespace and removes trailing slashes from a backend base URL. */
export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

/** Loads the cloud backend URL and API token from SecureStore. */
export async function loadCloudConfig(
  store: SecureStoreAdapter = defaultStore,
): Promise<CloudConfig> {
  try {
    const [rawUrl, rawToken] = await Promise.all([
      store.getItemAsync(CLOUD_BASE_URL_KEY),
      store.getItemAsync(CLOUD_TOKEN_KEY),
    ]);
    return {
      baseUrl: normalizeBaseUrl(rawUrl ?? ''),
      token: (rawToken ?? '').trim(),
    };
  } catch {
    return { baseUrl: '', token: '' };
  }
}

/** Saves the normalized cloud backend URL and API token to SecureStore. */
export async function saveCloudConfig(
  config: CloudConfig,
  store: SecureStoreAdapter = defaultStore,
): Promise<void> {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const token = config.token.trim();

  await Promise.all([
    baseUrl.length > 0
      ? store.setItemAsync(CLOUD_BASE_URL_KEY, baseUrl)
      : store.deleteItemAsync(CLOUD_BASE_URL_KEY),
    token.length > 0
      ? store.setItemAsync(CLOUD_TOKEN_KEY, token)
      : store.deleteItemAsync(CLOUD_TOKEN_KEY),
  ]);
}
