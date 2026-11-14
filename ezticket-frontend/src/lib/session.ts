export const TOKEN_KEY = "ezticket_token";
export const USER_KEY = "ezticket_user";
export const SESSION_EVENT = "ezticket-session";

export interface TokenResponse {
  accessToken: string;
  email: string;
  role: string;
  fullName?: string;
  phone?: string;
  address?: string;
  expiresIn?: number;
}

export function sessionToken(): string | null {
  return typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY);
}

export function saveSession(data: TokenResponse): void {
  let previous: { email?: string; fullName?: string; phone?: string; address?: string } | null = null;
  try { previous = JSON.parse(localStorage.getItem(USER_KEY) ?? "null"); } catch { /* Replace invalid storage. */ }
  const sameUser = previous?.email === data.email;
  localStorage.setItem(TOKEN_KEY, data.accessToken);
  localStorage.setItem(USER_KEY, JSON.stringify({
    ...(sameUser ? previous : {}),
    email: data.email,
    role: data.role,
    fullName: data.fullName || (sameUser && previous?.fullName ? previous.fullName : data.email.split("@")[0]),
    phone: data.phone ?? (sameUser ? previous?.phone : undefined),
    address: data.address ?? (sameUser ? previous?.address : undefined),
  }));
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function updateUserSession(patch: { fullName?: string; phone?: string; address?: string }): void {
  if (typeof window === "undefined") return;
  try {
    const current = JSON.parse(localStorage.getItem(USER_KEY) ?? "null");
    if (!current) return;
    localStorage.setItem(USER_KEY, JSON.stringify({ ...current, ...patch }));
    window.dispatchEvent(new Event(SESSION_EVENT));
  } catch { /* Ignore invalid storage. */ }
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
