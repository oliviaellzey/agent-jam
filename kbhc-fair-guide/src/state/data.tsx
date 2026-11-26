import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Company, Directory } from '../lib/types.ts';
import { useAuth } from './auth.tsx';
import { load, save } from './storage.ts';

interface DataState {
  status: 'loading' | 'ready' | 'error';
  directory: Directory | null;
  byId: Map<string, Company>;
  error: string;
  offline: boolean;
  reload(): void;
}

const Ctx = createContext<DataState | null>(null);

/**
 * Loads the directory after sign-in. The last copy is kept on the device so the
 * guide (and map) still opens on weak venue wifi.
 */
export function DataProvider({ children }: { children: ReactNode }) {
  const { backend, session } = useAuth();
  const cacheKey = `kbhc.directory.${session?.userId}`;
  const [directory, setDirectory] = useState<Directory | null>(() => load<Directory | null>(cacheKey, null));
  const [status, setStatus] = useState<DataState['status']>(directory ? 'ready' : 'loading');
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!backend || !session) return;
    let alive = true;
    backend
      .loadDirectory()
      .then((d) => {
        if (!alive) return;
        setDirectory(d);
        setStatus('ready');
        setOffline(false);
        save(cacheKey, d);
      })
      .catch((e: Error) => {
        if (!alive) return;
        if (load(cacheKey, null)) setOffline(true);
        else {
          setError(e.message);
          setStatus('error');
        }
      });
    return () => {
      alive = false;
    };
  }, [backend, session, cacheKey, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const byId = useMemo(() => new Map((directory?.companies ?? []).map((c) => [c.id, c])), [directory]);
  const value = useMemo(() => ({ status, directory, byId, error, offline, reload }), [status, directory, byId, error, offline, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useData outside DataProvider');
  return v;
}
