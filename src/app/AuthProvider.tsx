import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { repository } from '../data';
import type { AuthUser } from '../domain/models';

type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const next = await repository.getCurrentUser();
      if (!mounted.current) return;
      setUser(next);
      setStatus(next ? 'authenticated' : 'anonymous');
    } catch {
      if (!mounted.current) return;
      setUser(null);
      setStatus('anonymous');
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;

    // Resolve the initial session asynchronously so state updates happen in a
    // promise callback rather than synchronously while the effect commits.
    async function hydrateSession() {
      try {
        const next = await repository.getCurrentUser();
        if (cancelled || !mounted.current) return;
        setUser(next);
        setStatus(next ? 'authenticated' : 'anonymous');
      } catch {
        if (cancelled || !mounted.current) return;
        setUser(null);
        setStatus('anonymous');
      }
    }

    void hydrateSession();
    const unsubscribe = repository.onAuthStateChange(() => {
      void refresh();
    });
    return () => {
      cancelled = true;
      mounted.current = false;
      unsubscribe();
    };
  }, [refresh]);

  const signOut = useCallback(async () => {
    await repository.signOut();
    if (mounted.current) {
      setUser(null);
      setStatus('anonymous');
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, refresh, signOut }),
    [user, status, refresh, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
