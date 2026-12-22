import {
  ingredientMacrosSchema,
  recipeDraftSchema,
  type EntityName,
  type EntityRow,
  type IngredientMacros,
  type IngredientMacrosRequest,
  type RecipeDraft,
  type RecipeFromIngredientsRequest,
} from '@anti-recipes/shared';
import { normalizeBaseUrl, type CloudConfig } from './config';

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export type CloudConnectionError = 'unreachable' | 'unauthorized' | 'server';

export type CloudConnectionResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: CloudConnectionError };

export type PushBatchResult =
  | { readonly ok: true; readonly accepted: number }
  | {
      readonly ok: false;
      readonly error: CloudConnectionError;
      readonly detail?: string;
    };

export type AiErrorCode =
  | 'unreachable'
  | 'unauthorized'
  | 'aiBadOutput'
  | 'aiNotConfigured'
  | 'server';

export type AiResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: AiErrorCode };

export interface CloudApi {
  readonly baseUrl: string;
  readonly isConfigured: boolean;
  health(): Promise<boolean>;
  checkConnection(): Promise<CloudConnectionResult>;
  pushBatch<E extends EntityName>(
    entity: E,
    rows: readonly EntityRow<E>[],
  ): Promise<PushBatchResult>;
  recipeFromIngredients(
    req: RecipeFromIngredientsRequest,
  ): Promise<AiResult<RecipeDraft>>;
  ingredientMacros(
    req: IngredientMacrosRequest,
  ): Promise<AiResult<IngredientMacros>>;
}

export interface CreateCloudApiOptions {
  readonly fetch?: FetchLike;
  readonly healthTimeoutMs?: number;
  readonly requestTimeoutMs?: number;
  readonly aiTimeoutMs?: number;
}

export const DEFAULT_HEALTH_TIMEOUT_MS = 3_000;
export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
/** Gemini answers can take over a minute, so AI calls get a longer budget. */
export const DEFAULT_AI_TIMEOUT_MS = 120_000;

async function fetchWithTimeout(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function createCloudApi(
  config: CloudConfig,
  options: CreateCloudApiOptions = {},
): CloudApi {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const token = config.token.trim();
  const isConfigured = baseUrl.length > 0 && token.length > 0;
  const fetchImpl: FetchLike =
    options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const healthTimeoutMs = options.healthTimeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS;
  const requestTimeoutMs =
    options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const aiTimeoutMs = options.aiTimeoutMs ?? DEFAULT_AI_TIMEOUT_MS;

  const authHeaders = (withJsonBody = false): Record<string, string> => {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (withJsonBody) {
      headers['Content-Type'] = 'application/json';
    }
    return headers;
  };

  async function checkConnection(): Promise<CloudConnectionResult> {
    if (!baseUrl) {
      return { ok: false, error: 'unreachable' };
    }
    if (!token) {
      return { ok: false, error: 'unauthorized' };
    }
    try {
      const res = await fetchWithTimeout(
        fetchImpl,
        `${baseUrl}/health`,
        { method: 'GET', headers: authHeaders(false) },
        healthTimeoutMs,
      );
      if (res.status === 401) {
        return { ok: false, error: 'unauthorized' };
      }
      if (!res.ok) {
        return { ok: false, error: 'server' };
      }
      const body = (await res.json()) as { ok?: unknown };
      return body?.ok === true ? { ok: true } : { ok: false, error: 'server' };
    } catch {
      return { ok: false, error: 'unreachable' };
    }
  }

  async function health(): Promise<boolean> {
    const result = await checkConnection();
    return result.ok;
  }

  async function pushBatch<E extends EntityName>(
    entity: E,
    rows: readonly EntityRow<E>[],
  ): Promise<PushBatchResult> {
    if (!baseUrl) {
      return { ok: false, error: 'unreachable' };
    }
    if (!token) {
      return { ok: false, error: 'unauthorized' };
    }
    try {
      const res = await fetchWithTimeout(
        fetchImpl,
        `${baseUrl}/sync/push`,
        {
          method: 'POST',
          headers: authHeaders(true),
          body: JSON.stringify({ entity, rows }),
        },
        requestTimeoutMs,
      );
      if (res.status === 401) {
        return { ok: false, error: 'unauthorized' };
      }
      if (!res.ok) {
        return { ok: false, error: 'server' };
      }
      const body = (await res.json()) as { accepted?: unknown };
      const accepted =
        typeof body?.accepted === 'number' ? body.accepted : rows.length;
      return { ok: true, accepted };
    } catch {
      return { ok: false, error: 'unreachable' };
    }
  }

  async function postAi<T>(
    path: string,
    payload: unknown,
    parse: (raw: unknown) => { success: true; data: T } | { success: false },
  ): Promise<AiResult<T>> {
    if (!baseUrl) {
      return { ok: false, error: 'unreachable' };
    }
    if (!token) {
      return { ok: false, error: 'unauthorized' };
    }
    try {
      const res = await fetchWithTimeout(
        fetchImpl,
        `${baseUrl}${path}`,
        {
          method: 'POST',
          headers: authHeaders(true),
          body: JSON.stringify(payload),
        },
        aiTimeoutMs,
      );
      if (res.status === 401) {
        return { ok: false, error: 'unauthorized' };
      }
      if (res.status === 502) {
        return { ok: false, error: 'aiBadOutput' };
      }
      if (res.status === 503) {
        return { ok: false, error: 'aiNotConfigured' };
      }
      if (!res.ok) {
        return { ok: false, error: 'server' };
      }
      const raw: unknown = await res.json();
      const parsed = parse(raw);
      if (!parsed.success) {
        return { ok: false, error: 'aiBadOutput' };
      }
      return { ok: true, data: parsed.data };
    } catch {
      return { ok: false, error: 'unreachable' };
    }
  }

  return {
    baseUrl,
    isConfigured,
    health,
    checkConnection,
    pushBatch,
    recipeFromIngredients: (req) =>
      postAi('/ai/recipe-from-ingredients', req, (raw) =>
        recipeDraftSchema.safeParse(raw),
      ),
    ingredientMacros: (req) =>
      postAi('/ai/ingredient-macros', req, (raw) =>
        ingredientMacrosSchema.safeParse(raw),
      ),
  };
}
