"use client";

import React, { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { apiClient, refreshAccessToken } from "@/lib/api";
import { clearSession, saveSession, tokenExpiresAt, SESSION_EVENT, TOKEN_KEY, USER_KEY } from "@/lib/session";

export interface UserSession {
  email: string;
  fullName: string;
  role: string;
  phone?: string;
  address?: string;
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
  useEffect(() => {
    if (!token) return;
    const expiresAt = tokenExpiresAt(token);
    if (expiresAt === null) return;
    const timer = window.setTimeout(() => { void refreshAccessToken(); },
      Math.min(2147483647, Math.max(0, expiresAt - Date.now() - 30000)));
    const onFocus = () => { if (expiresAt - Date.now() < 30000) void refreshAccessToken(); };
    window.addEventListener("focus", onFocus);
    return () => { clearTimeout(timer); window.removeEventListener("focus", onFocus); };
  }, [token]);
  const user = useMemo<UserSession | null>(() => {
    if (!token || token.startsWith("mock-") || !storedUser) return null;
    try { return JSON.parse(storedUser) as UserSession; } catch { return null; }
  }, [token, storedUser]);

  const login = async (email: string, password: string): Promise<AuthResult> => {
    setPending(true);
    try {
      const res = await apiClient<{
        accessToken: string;
        email: string;
        role: string;
        fullName?: string;
        phone?: string;
        address?: string;
      }>("/api/auth/login", {
        method: "POST", body: JSON.stringify({ email, password }),
      });
      if (res.ok && res.data) {
        saveSession(res.data);
        return { success: true, role: res.data.role };
      }
      // Offline demo fallback when backend is unreachable (status === 0)
      if (res.status === 0) {
        const normalized = email.trim().toLowerCase();
        const isAdminAccount =
          (normalized === "admin@ezticket.local" || normalized === "admin@ezticket.vn") &&
          (password === "Admin12345" || password === "admin123");
        const isUserAccount =
          (normalized === "user@ezticket.local" || normalized === "user@ezticket.vn") &&
          (password === "User12345" || password === "123456");

        if (isAdminAccount || isUserAccount) {
          const role = isAdminAccount ? "ROLE_ADMIN" : "ROLE_USER";
          const exp = Math.floor(Date.now() / 1000) + 86400 * 7;
          const payload = btoa(JSON.stringify({ sub: normalized, role, exp }));
          const offlineToken = `eyJhbGciOiJIUzI1NiJ9.${payload}.offline`;
          saveSession({
            accessToken: offlineToken,
            email: normalized,
            role,
            fullName: isAdminAccount ? "EzTicket Admin" : "Khách hàng EzTicket",
            phone: "0901234567",
            address: "Hà Nội, Việt Nam",
          });
          return { success: true, role };
        }
      }
      return { success: false, message: res.message || "Đăng nhập thất bại" };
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
    clearSession();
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
