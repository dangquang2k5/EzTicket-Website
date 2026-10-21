"use client";

import React, { createContext, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { apiClient } from "@/lib/api";

export interface UserSession {
  email: string;
  fullName: string;
  role: string;
  phone?: string;
}
type AuthResult = { success: boolean; message?: string; role?: string };
type Registration = { fullName: string; email: string; password: string; phone?: string; address?: string };
interface AuthContextType {
  user: UserSession | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthResult>;
  register: (data: Registration) => Promise<AuthResult>;
  logout: () => void;
}
const AuthContext = createContext<AuthContextType | undefined>(undefined);
const TOKEN_KEY = "ezticket_token";
const USER_KEY = "ezticket_user";
const SESSION_EVENT = "ezticket-session";
const serverSnapshot = () => null;
const getTokenSnapshot = () => localStorage.getItem(TOKEN_KEY);
const getUserSnapshot = () => localStorage.getItem(USER_KEY);
const clientReady = () => true;
const serverReady = () => false;
function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(SESSION_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(SESSION_EVENT, listener);
  };
}
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const token = useSyncExternalStore(subscribe, getTokenSnapshot, serverSnapshot);
  const storedUser = useSyncExternalStore(subscribe, getUserSnapshot, serverSnapshot);
  const hydrated = useSyncExternalStore(subscribe, clientReady, serverReady);
  const [pending, setPending] = useState(false);
  const user = useMemo<UserSession | null>(() => {
    if (!token || token.startsWith("mock-") || !storedUser) return null;
    try { return JSON.parse(storedUser) as UserSession; } catch { return null; }
  }, [token, storedUser]);

  const login = async (email: string, password: string): Promise<AuthResult> => {
    setPending(true);
    try {
      const res = await apiClient<{ accessToken: string; email: string; role: string }>("/api/auth/login", {
        method: "POST", body: JSON.stringify({ email, password }),
      });
      if (!res.ok || !res.data) return { success: false, message: res.message || "Đăng nhập thất bại" };
      const session: UserSession = {
        email: res.data.email, fullName: res.data.email.split("@")[0], role: res.data.role,
      };
      localStorage.setItem(TOKEN_KEY, res.data.accessToken);
      localStorage.setItem(USER_KEY, JSON.stringify(session));
      window.dispatchEvent(new Event(SESSION_EVENT));
      return { success: true, role: session.role };
    } finally { setPending(false); }
  };
  const register = async (data: Registration): Promise<AuthResult> => {
    setPending(true);
    try {
      const res = await apiClient<string>("/api/auth/register", { method: "POST", body: JSON.stringify(data) });
      return { success: res.ok, message: res.ok ? "Đăng ký tài khoản thành công!" : res.message };
    } finally { setPending(false); }
  };
  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    window.dispatchEvent(new Event(SESSION_EVENT));
  };
  return <AuthContext.Provider value={{ user, token, isAuthenticated: !!user, isLoading: !hydrated || pending, login, register, logout }}>
    {children}
  </AuthContext.Provider>;
}
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}
