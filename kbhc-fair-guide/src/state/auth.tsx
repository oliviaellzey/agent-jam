import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getBackend } from '../backend/index.ts';
import type { Backend, Result, SessionInfo } from '../backend/types.ts';

interface AuthState {
  status: 'loading' | 'signedOut' | 'signedIn' | 'error';
  session: SessionInfo | null;
  backend: Backend | null;
  error: string;
  sendCode(email: string): Promise<Result>;
  verifyCode(email: string, code: string): Promise<Result>;
  signOut(): Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    let unsub = () => {};
    getBackend()
      .then(async (b) => {
        setBackend(b);
        unsub = b.onSessionChange((s) => {
          setSession(s);
          setStatus(s ? 'signedIn' : 'signedOut');
        });
        const s = await b.getSession();
        setSession(s);
        setStatus(s ? 'signedIn' : 'signedOut');
      })
      .catch((e: Error) => {
        setError(e.message);
        setStatus('error');
      });
    return () => unsub();
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      status,
      session,
      backend,
      error,
      sendCode: (email) => backend!.sendCode(email),
      verifyCode: (email, code) => backend!.verifyCode(email, code),
      async signOut() {
        if (session) clearUserCaches(session.userId);
        await backend?.signOut();
      },
    }),
    [status, session, backend, error],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function clearUserCaches(userId: string) {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('kbhc.') && k.endsWith(userId)) localStorage.removeItem(k);
    sessionStorage.clear();
  } catch {
    /* storage unavailable */
  }
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
