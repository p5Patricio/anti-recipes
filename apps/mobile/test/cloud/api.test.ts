import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  createCloudApi,
  DEFAULT_AI_TIMEOUT_MS,
  DEFAULT_REQUEST_TIMEOUT_MS,
} from '@/cloud/api';

const config = { baseUrl: 'http://10.0.2.2:8787', token: 'token' };

/** A fetch that answers after `delayMs`, or rejects when aborted first. */
function slowFetch(delayMs: number, body: unknown) {
  return jest.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        const timer = setTimeout(
          () =>
            resolve({
              ok: true,
              status: 200,
              json: async () => body,
            } as Response),
          delayMs,
        );
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(new Error('aborted'));
        });
      }),
  );
}

describe('createCloudApi timeouts', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('gives AI requests longer than the sync timeout to answer', async () => {
    expect(DEFAULT_AI_TIMEOUT_MS).toBeGreaterThan(DEFAULT_REQUEST_TIMEOUT_MS);
    const macros = { kcal: 114, protein: 22.5, fat: 2.6, fiber: 0 };
    const api = createCloudApi(config, { fetch: slowFetch(60_000, macros) });

    const pending = api.ingredientMacros({ locale: 'es', name: 'pollo' });
    await jest.advanceTimersByTimeAsync(60_000);

    await expect(pending).resolves.toEqual({ ok: true, data: macros });
  });

  it('reports an AI request as unreachable once the AI timeout passes', async () => {
    const api = createCloudApi(config, {
      fetch: slowFetch(DEFAULT_AI_TIMEOUT_MS + 5_000, {}),
    });

    const pending = api.ingredientMacros({ locale: 'es', name: 'pollo' });
    await jest.advanceTimersByTimeAsync(DEFAULT_AI_TIMEOUT_MS);

    await expect(pending).resolves.toEqual({ ok: false, error: 'unreachable' });
  });

  it('keeps the sync push timeout at the request timeout', async () => {
    const api = createCloudApi(config, {
      fetch: slowFetch(DEFAULT_REQUEST_TIMEOUT_MS + 5_000, { accepted: 0 }),
    });

    const pending = api.pushBatch('recipes', []);
    await jest.advanceTimersByTimeAsync(DEFAULT_REQUEST_TIMEOUT_MS);

    await expect(pending).resolves.toEqual({ ok: false, error: 'unreachable' });
  });
});
