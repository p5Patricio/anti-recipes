import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface ServerConfig {
  readonly mongodbUri: string;
  readonly apiToken: string;
  readonly geminiApiKey: string | null;
  readonly geminiModel: string;
  readonly port: number;
  readonly host: string;
}

export const DEFAULT_PORT = 8787;
export const DEFAULT_HOST = '0.0.0.0';
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

const DEFAULT_ENV_PATH = fileURLToPath(new URL('../.env', import.meta.url));

/**
 * Loads key-value pairs from a local `.env` file using Node's built-in
 * `process.loadEnvFile` if the file exists. Existing environment variables are
 * not overwritten by Node's loader.
 */
export function loadLocalEnv(envPath: string = DEFAULT_ENV_PATH): void {
  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
}

export function loadConfig(
  env: NodeJS.ProcessEnv = process.env,
): ServerConfig {
  const mongodbUri = env.MONGODB_URI?.trim() ?? '';
  if (!mongodbUri) {
    throw new Error('Missing required environment variable: MONGODB_URI');
  }

  const apiToken = env.API_TOKEN?.trim() ?? '';
  if (!apiToken) {
    throw new Error('Missing required environment variable: API_TOKEN');
  }

  const rawPort = env.PORT?.trim();
  let port = DEFAULT_PORT;
  if (rawPort) {
    const parsed = Number(rawPort);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
      throw new Error(`Invalid PORT value: "${rawPort}"`);
    }
    port = parsed;
  }

  const geminiApiKey = env.GEMINI_API_KEY?.trim() || null;
  const geminiModel = env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const host = env.HOST?.trim() || DEFAULT_HOST;

  return {
    mongodbUri,
    apiToken,
    geminiApiKey,
    geminiModel,
    port,
    host,
  };
}
