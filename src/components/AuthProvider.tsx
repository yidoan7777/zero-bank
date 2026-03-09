"use client";

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";

type User = {
  id: number;
  email: string;
  full_name: string;
  account_number: string;
  balance: number;
  mfa_enabled?: number;
  last_login_at?: string | null;
  role?: string;
};

type AuthContextType = {
  user: User | null;
  setUser: (user: User | null) => void;
  logout: () => Promise<void>;
  refreshBalance: () => Promise<void>;
  loading: boolean;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const setUser = useCallback((u: User | null) => {
    setUserState(u);
    if (u) sessionStorage.setItem("bank_user", JSON.stringify(u));
    else sessionStorage.removeItem("bank_user");
  }, []);

  useEffect(() => {
    fetch("/api/user", { credentials: "include" })
      .then((res) => {
        if (res.status === 401) {
          setUserState(null);
          sessionStorage.removeItem("bank_user");
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.id) setUserState(data);
      })
      .catch(() => setUserState(null))
      .finally(() => setLoading(false));
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch {}
    setUserState(null);
    sessionStorage.removeItem("bank_user");
    window.location.href = "/login";
  }, []);

  const refreshBalance = useCallback(async () => {
    const res = await fetch("/api/user", { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      setUserState((prev) => (prev ? { ...prev, balance: data.balance } : null));
      if (data?.id) sessionStorage.setItem("bank_user", JSON.stringify({ ...data, balance: data.balance }));
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, setUser, logout, refreshBalance, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
