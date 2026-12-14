import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { api, setAuthToken } from '../api/client';
import type { AuthResponse, UserSummary } from '../types/lifeflow';

interface AuthContextValue {
  user: UserSummary | null;
  token: string | null;
  login: (email: string, password: string) => Promise<UserSummary>;
  registerDonor: (payload: Record<string, unknown>) => Promise<UserSummary>;
  registerHospital: (payload: Record<string, unknown>) => Promise<UserSummary>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const applyAuth = useCallback((data: AuthResponse) => {
    setAuthToken(data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.post<AuthResponse>('/auth/login', { email, password });
      return applyAuth(res.data);
    },
    [applyAuth]
  );

  const registerDonor = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await api.post<AuthResponse>('/auth/register/donor', payload);
      return applyAuth(res.data);
    },
    [applyAuth]
  );

  const registerHospital = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await api.post<AuthResponse>('/auth/register/hospital', payload);
      return applyAuth(res.data);
    },
    [applyAuth]
  );

  const refreshUser = useCallback(async () => {
    if (!token) return;
    const res = await api.get<UserSummary>('/auth/me');
    setUser(res.data);
  }, [token]);

  const logout = useCallback(async () => {
    try {
      if (token) {
        await api.post('/auth/logout');
      }
    } catch {
      // Clear local session regardless
    } finally {
      setAuthToken(null);
      setToken(null);
      setUser(null);
    }
  }, [token]);

  return (
    <AuthContext.Provider value={{ user, token, login, registerDonor, registerHospital, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
