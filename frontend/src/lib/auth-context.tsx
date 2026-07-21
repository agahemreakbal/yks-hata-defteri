import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, loadToken, saveToken } from './api';

type User = { id: string; email: string; streak: number; last_completed_date: string | null };

type Ctx = {
  user: User | null;
  loading: boolean;
  login: (e: string, p: string) => Promise<void>;
  register: (e: string, p: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthCtx = createContext<Ctx | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const token = await loadToken();
      if (!token) { setUser(null); return; }
      const u = await api.me();
      setUser(u);
    } catch {
      await saveToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const login = async (email: string, password: string) => {
    const r = await api.login(email, password);
    await saveToken(r.access_token);
    const u = await api.me();
    setUser(u);
  };

  const register = async (email: string, password: string) => {
    const r = await api.register(email, password);
    await saveToken(r.access_token);
    const u = await api.me();
    setUser(u);
  };

  const logout = async () => {
    await saveToken(null);
    setUser(null);
  };

  return <AuthCtx.Provider value={{ user, loading, login, register, logout, refresh }}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('useAuth must be inside AuthProvider');
  return c;
}
