import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { MeResponse } from '@life-tracker/contracts';
import {
  apiGetMe,
  apiLogin,
  apiLogout,
  apiLogoutAll,
  apiSignup,
  clearSessionTokens,
  getStoredRefreshToken,
  refreshAccessTokenSingleFlight,
} from '../lib/api';

type AuthStatus = 'booting' | 'unauthenticated' | 'authenticated';

interface AuthContextValue {
  status: AuthStatus;
  me: MeResponse | null;
  login: (username: string, password: string) => Promise<void>;
  signup: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshMe: () => Promise<MeResponse>;
  setMe: (next: MeResponse) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('booting');
  const [me, setMe] = useState<MeResponse | null>(null);

  useEffect(() => {
    let active = true;
    async function restore() {
      if (!getStoredRefreshToken()) {
        if (active) setStatus('unauthenticated');
        return;
      }
      try {
        const renewed = await refreshAccessTokenSingleFlight();
        if (!renewed) {
          if (active) setStatus('unauthenticated');
          return;
        }
        const profile = await apiGetMe();
        if (active) {
          setMe(profile);
          setStatus('authenticated');
        }
      } catch {
        clearSessionTokens();
        if (active) setStatus('unauthenticated');
      }
    }
    void restore();
    return () => {
      active = false;
    };
  }, []);

  const refreshMe = useCallback(async (): Promise<MeResponse> => {
    const profile = await apiGetMe();
    setMe(profile);
    return profile;
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    await apiLogin(username, password);
    const profile = await apiGetMe();
    setMe(profile);
    setStatus('authenticated');
  }, []);

  const signup = useCallback(async (username: string, password: string) => {
    await apiSignup(username, password);
    const profile = await apiGetMe();
    setMe(profile);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    await apiLogout();
    setMe(null);
    setStatus('unauthenticated');
  }, []);

  const logoutAll = useCallback(async () => {
    await apiLogoutAll();
    setMe(null);
    setStatus('unauthenticated');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      me,
      login,
      signup,
      logout,
      logoutAll,
      refreshMe,
      setMe,
    }),
    [status, me, login, signup, logout, logoutAll, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
