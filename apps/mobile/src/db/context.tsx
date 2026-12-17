import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { IsoDateString } from '@anti-recipes/shared';
import { getDb, type AppDb } from './client';
import { localTodayIso } from '../lib/format';

type Listener = () => void;

const listeners = new Set<Listener>();
let globalVersion = 0;

/** Broadcasts that the local SQLite database was mutated so subscribed views refresh. */
export function notifyDbChange(): void {
  globalVersion += 1;
  for (const listener of Array.from(listeners)) {
    listener();
  }
}

/** Subscribes to DB mutation notifications; returns an unsubscribe callback. */
export function subscribeDbChanges(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Reactive counter that increments whenever `notifyDbChange()` is called. */
export function useDbVersion(): number {
  const [version, setVersion] = useState(globalVersion);
  useEffect(() => {
    setVersion(globalVersion);
    return subscribeDbChanges(() => setVersion(globalVersion));
  }, []);
  return version;
}

const DatabaseContext = createContext<AppDb | null>(null);
const TodayContext = createContext<IsoDateString | null>(null);

export interface DatabaseProviderProps {
  /** Override database (used by tests with in-memory better-sqlite3). */
  readonly db?: AppDb;
  /** Override today's date (used by deterministic UI tests). */
  readonly today?: IsoDateString;
  readonly children: React.ReactNode;
}

export function DatabaseProvider({
  db,
  today,
  children,
}: DatabaseProviderProps) {
  const resolvedDb = useMemo(() => db ?? getDb(), [db]);
  return (
    <DatabaseContext.Provider value={resolvedDb}>
      <TodayContext.Provider value={today ?? null}>
        {children}
      </TodayContext.Provider>
    </DatabaseContext.Provider>
  );
}

export function useDb(): AppDb {
  const db = useContext(DatabaseContext);
  if (!db) {
    return getDb();
  }
  return db;
}

export function useToday(): IsoDateString {
  const override = useContext(TodayContext);
  return override ?? localTodayIso();
}
