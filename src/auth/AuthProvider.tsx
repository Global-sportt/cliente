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
import { useQueryClient } from '@tanstack/react-query';
import {
  login as apiLogin,
  logout as apiLogout,
  logoutAll as apiLogoutAll,
  fetchMe,
  restoreSession,
  setSessionListener,
} from '../api/client';
import { clearPermissionsCache } from '../api/permissionsCache';
import type { AuthSession, PublicUser } from '../api/types';
import { AuthLayout } from '../components/AuthLayout';
import { PREVIEW_USER, routesPreviewOpen } from './routePreview';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'restore-error';

interface AuthContextValue {
  status: AuthStatus;
  user: PublicUser | null;
  login: (email: string, password: string) => Promise<AuthSession>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshUser: () => Promise<PublicUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const currentUserId = useRef<string | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    const removeListener = setSessionListener((session) => {
      if (!session || (currentUserId.current && currentUserId.current !== session.user.id)) {
        clearPermissionsCache();
        queryClient.clear();
      }
      currentUserId.current = session?.user.id ?? null;
      setUser(session?.user ?? null);
      setStatus(session ? 'authenticated' : 'anonymous');
    });

    let cancelled = false;
    void (async () => {
      try {
        const session = await restoreSession();
        if (cancelled || (!session && currentUserId.current)) return;
        if (!session && routesPreviewOpen()) {
          setUser(PREVIEW_USER);
          setStatus('authenticated');
          return;
        }
        setUser(session?.user ?? null);
        setStatus(session ? 'authenticated' : 'anonymous');
      } catch {
        if (!cancelled) {
          setStatus((current) => current === 'loading' ? 'restore-error' : current);
        }
      }
    })();

    return () => {
      cancelled = true;
      removeListener();
    };
  }, [queryClient, restoreAttempt]);

  const login = useCallback(async (email: string, password: string) => {
    const session = await apiLogin(email, password);
    clearPermissionsCache();
    queryClient.clear();
    setUser(session.user);
    setStatus('authenticated');
    return session;
  }, [queryClient]);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } finally {
      setUser(null);
      setStatus('anonymous');
      clearPermissionsCache();
      queryClient.clear();
    }
  }, [queryClient]);

  const logoutAll = useCallback(async () => {
    try {
      await apiLogoutAll();
    } finally {
      setUser(null);
      setStatus('anonymous');
      clearPermissionsCache();
      queryClient.clear();
    }
  }, [queryClient]);

  const refreshUser = useCallback(async () => {
    const me = await fetchMe();
    setUser(me);
    return me;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, login, logout, logoutAll, refreshUser }),
    [status, user, login, logout, logoutAll, refreshUser],
  );

  if (status === 'restore-error') {
    return (
      <AuthLayout>
        <div className="card-heading" role="alert">
          <h2>No pudimos restaurar tu sesión</h2>
          <p>Comprueba tu conexión e intenta de nuevo.</p>
        </div>
        <div className="stack">
          <button
            className="button button-primary"
            type="button"
            onClick={() => {
              setStatus('loading');
              setRestoreAttempt((attempt) => attempt + 1);
            }}
          >
            Reintentar
          </button>
        </div>
      </AuthLayout>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return context;
}
