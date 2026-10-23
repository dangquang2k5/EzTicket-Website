export const TOKEN_KEY = "ezticket_token";
export const USER_KEY = "ezticket_user";
export const SESSION_EVENT = "ezticket-session";

export interface TokenResponse { accessToken: string; email: string; role: string; expiresIn?: number }

export function sessionToken(): string | null {
  return typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY);
}

export function saveSession(data: TokenResponse): void {
  let previous: { email?: string; fullName?: string; phone?: string } | null = null;
  try { previous = JSON.parse(localStorage.getItem(USER_KEY) ?? "null"); } catch { /* Replace invalid storage. */ }
  localStorage.setItem(TOKEN_KEY, data.accessToken);
  localStorage.setItem(USER_KEY, JSON.stringify({
    ...(previous?.email === data.email ? previous : {}),
    email: data.email, role: data.role,
    fullName: previous?.email === data.email && previous.fullName ? previous.fullName : data.email.split("@")[0],
  }));
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function clearSession(expectedToken?: string): void {
  if (typeof window === "undefined" || (expectedToken !== undefined && sessionToken() !== expectedToken)) return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function tokenExpiresAt(token: string): number | null {
  try {
    const encoded = token.split(".")[1]?.replace(/-/g, "+").replace(/_/g, "/");
    if (!encoded) return null;
    const payload = JSON.parse(atob(encoded));
    return typeof payload.exp === "number" && Number.isFinite(payload.exp) ? payload.exp * 1000 : null;
  } catch { return null; }
}
