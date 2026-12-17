import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { createCloudApi, type CloudApi, type FetchLike } from './api';
import { loadCloudConfig, type CloudConfig } from './config';

interface CloudContextValue {
  readonly overrideApi?: CloudApi;
  readonly fetchImpl?: FetchLike;
}

const CloudContext = createContext<CloudContextValue>({});

export interface CloudProviderProps {
  /** Override CloudApi directly (useful for deterministic AI/sync UI tests). */
  readonly api?: CloudApi;
  /** Override fetch implementation for CloudApi created from config. */
  readonly fetchImpl?: FetchLike;
  readonly children: React.ReactNode;
}

export function CloudProvider({ api, fetchImpl, children }: CloudProviderProps) {
  const value = useMemo(
    () => ({ overrideApi: api, fetchImpl }),
    [api, fetchImpl],
  );
  return (
    <CloudContext.Provider value={value}>{children}</CloudContext.Provider>
  );
}

/** Creates a CloudApi using any fetch override provided by CloudProvider. */
export function useCloudApiFactory(): (config: CloudConfig) => CloudApi {
  const { overrideApi, fetchImpl } = useContext(CloudContext);
  return useCallback(
    (config: CloudConfig) =>
      overrideApi ?? createCloudApi(config, { fetch: fetchImpl }),
    [overrideApi, fetchImpl],
  );
}

export interface CloudHealthState {
  readonly checking: boolean;
  readonly available: boolean;
  readonly api: CloudApi | null;
  readonly refresh: () => Promise<void>;
}

/**
 * Loads the saved cloud config (or uses a test-injected CloudApi) and checks
 * `GET /health` so AI buttons enable only when the backend is reachable.
 */
export function useCloudHealth(): CloudHealthState {
  const { overrideApi, fetchImpl } = useContext(CloudContext);
  const [checking, setChecking] = useState(true);
  const [available, setAvailable] = useState(false);
  const [api, setApi] = useState<CloudApi | null>(overrideApi ?? null);

  const check = useCallback(async () => {
    setChecking(true);
    const resolvedApi =
      overrideApi ??
      createCloudApi(await loadCloudConfig(), { fetch: fetchImpl });
    setApi(resolvedApi);
    if (!resolvedApi.isConfigured) {
      setAvailable(false);
      setChecking(false);
      return;
    }
    const ok = await resolvedApi.health();
    setAvailable(ok);
    setChecking(false);
  }, [overrideApi, fetchImpl]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const resolvedApi =
        overrideApi ??
        createCloudApi(await loadCloudConfig(), { fetch: fetchImpl });
      if (cancelled) return;
      setApi(resolvedApi);
      if (!resolvedApi.isConfigured) {
        setAvailable(false);
        setChecking(false);
        return;
      }
      const ok = await resolvedApi.health();
      if (cancelled) return;
      setAvailable(ok);
      setChecking(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [overrideApi, fetchImpl]);

  return { checking, available, api, refresh: check };
}
