import { clearSession, saveSession, sessionToken, type TokenResponse } from "@/lib/session";

export function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return window.location.origin;
    }
  }
  return "http://localhost:8080";
}

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080").replace(/\/+$/, "");

let refreshInFlight: { token: string; promise: Promise<string | null> } | null = null;

/** One refresh per tab at a time; a late response must not restore a logged-out session. */
export function refreshAccessToken(): Promise<string | null> {
  const previous = sessionToken();
  if (!previous) return Promise.resolve(null);
  if (refreshInFlight?.token === previous) return refreshInFlight.promise;
  const job = { token: previous, promise: Promise.resolve<string | null>(null) };
  job.promise = (async () => {
    try {
      const response = await fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" });
      if (sessionToken() !== previous) return sessionToken();
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) clearSession(previous);
        return null;
      }
      const data = await response.json() as TokenResponse;
      if (sessionToken() !== previous) return sessionToken();
      if (!data.accessToken || !data.email || !data.role) { clearSession(previous); return null; }
      saveSession(data);
      return data.accessToken;
    } catch { return null; } // A temporary network outage does not delete the session.
    finally { if (refreshInFlight === job) refreshInFlight = null; }
  })();
  refreshInFlight = job;
  return job.promise;
}

const PUBLIC_AUTH_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/refresh",
  "/api/auth/logout",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
]);

async function fetchWithSession(url: string, init: RequestInit = {}): Promise<Response> {
  const currentBase = getApiBaseUrl();
  if (new URL(url).origin !== new URL(currentBase).origin && new URL(url).origin !== new URL(API_BASE_URL).origin) {
    return fetch(url, { ...init, credentials: "omit" });
  }
  const token = sessionToken();
  const suppliedHeaders = new Headers(init.headers);
  const { pathname, search } = new URL(url);
  // Login, refresh and logout must use the same cookie host and /api/auth/refresh path.
  if (PUBLIC_AUTH_PATHS.has(pathname)) {
    return fetch(pathname + search, { ...init, headers: suppliedHeaders, credentials: "same-origin" });
  }
  const send = (accessToken: string | null) => {
    const headers = new Headers(suppliedHeaders);
    if (accessToken && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${accessToken}`);
    return fetch(url, { ...init, headers, credentials: "include" });
  };
  const response = await send(token);
  if (response.status !== 401 || !token || suppliedHeaders.has("Authorization")) return response;
  const nextToken = sessionToken() !== token ? sessionToken() : await refreshAccessToken();
  if (!nextToken) return response;
  const retried = await send(nextToken);
  if (retried.status === 401) clearSession(nextToken);
  return retried;
}

export interface ApiResponse<T = unknown> {
  data?: T;
  error?: string;
  status: number;
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; status: number; data?: T; message?: string; errorCode?: string; errors?: Record<string, string> }> {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const baseUrl = getApiBaseUrl();
  const url = endpoint.startsWith("http") ? endpoint : `${baseUrl}${endpoint}`;

  try {
    const res = await fetchWithSession(url, {
      ...options,
      headers,
      credentials: "include",
    });

    const contentType = res.headers.get("content-type");
    let responseData: unknown;
    if (contentType && contentType.includes("application/json")) {
      responseData = await res.json();
    } else {
      responseData = await res.text();
    }

    if (!res.ok) {
      const parsed = extractDetailedError(responseData, "Đã xảy ra lỗi khi kết nối tới máy chủ");
      return {
        ok: false,
        status: res.status,
        message: parsed.message,
        errorCode: parsed.errorCode,
        errors: parsed.errors,
      };
    }

    return { ok: true, status: res.status, data: responseData as T };
  } catch (error: unknown) {
    return {
      ok: false,
      status: 0,
      message: error instanceof Error ? error.message : "Không thể kết nối đến máy chủ Backend",
    };
  }
}

// Shared API client for SCRUM-29 screens.
// Token: Authorization Bearer (access token). Refresh token travels via HttpOnly cookie.

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  errorCode?: string;
  errors?: Record<string, string>;
  timestamp?: string;
  path?: string;
}

export class ApiError extends Error {
  status: number;
  errorCode?: string;
  errors?: Record<string, string>;
  constructor(status: number, message: string, errorCode?: string, errors?: Record<string, string>) {
    super(message);
    this.status = status;
    this.errorCode = errorCode;
    this.errors = errors;
  }
}

function extractDetailedError(
  payload: unknown,
  fallback: string,
): { message: string; errorCode?: string; errors?: Record<string, string> } {
  if (typeof payload === "string" && payload.trim()) {
    return { message: payload.trim() };
  }
  if (!payload || typeof payload !== "object") {
    return { message: fallback };
  }
  const obj = payload as {
    message?: unknown;
    errorCode?: unknown;
    errors?: unknown;
  };
  const errorCode = typeof obj.errorCode === "string" ? obj.errorCode : undefined;
  let errorsMap: Record<string, string> | undefined;
  const fieldMessages: string[] = [];

  if (obj.errors && typeof obj.errors === "object" && !Array.isArray(obj.errors)) {
    const rawErrors = obj.errors as Record<string, unknown>;
    const cleaned: Record<string, string> = {};
    for (const [key, val] of Object.entries(rawErrors)) {
      if (typeof val === "string" && val.trim()) {
        cleaned[key] = val.trim();
        if (key !== "reason" && val.trim() !== errorCode) {
          fieldMessages.push(val.trim());
        }
      }
    }
    if (Object.keys(cleaned).length > 0) {
      errorsMap = cleaned;
    }
  }

  if (fieldMessages.length > 0 && (errorCode === "VALIDATION_ERROR" || !obj.message || obj.message === "Dữ liệu không hợp lệ")) {
    return { message: fieldMessages.join("; "), errorCode, errors: errorsMap };
  }

  const baseMessage =
    typeof obj.message === "string" && obj.message.trim() ? obj.message.trim() : fallback;
  return { message: baseMessage, errorCode, errors: errorsMap };
}

export function getToken(): string | null {
  return sessionToken();
}

export function getRole(): string | null {
  if (typeof window === "undefined") return null;
  try { return JSON.parse(window.localStorage.getItem("ezticket_user") ?? "null")?.role ?? null; } catch { return null; }
}

export function unwrapEnvelope<T>(raw: unknown): T | undefined {
  if (raw && typeof raw === "object" && "data" in raw && ("success" in raw || "message" in raw)) {
    return (raw as { data?: T }).data;
  }
  return raw as T | undefined;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const res = await fetchWithSession(`${baseUrl}/api${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    credentials: "include",
  });
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!res.ok) {
    const parsed = extractDetailedError(body, `Yêu cầu thất bại (${res.status})`);
    throw new ApiError(res.status, parsed.message, parsed.errorCode, parsed.errors);
  }
  return (body?.data ?? body) as T;
}

export const api = {
  get: <T,>(path: string) => request<T>(path, { method: "GET" }),
  post: <T,>(path: string, payload?: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(payload ?? {}) }),
};

export async function downloadTicketPdf(code: string): Promise<void> {
  return downloadFile(`/api/tickets/${encodeURIComponent(code)}/pdf`, `${code}.pdf`, "Tải vé thất bại");
}

export function downloadAttendees(filters: string) {
  return downloadFile("/api/admin/attendees/export?" + filters, "ezticket-attendees.xlsx", "Xuất Excel thất bại");
}

async function downloadFile(path: string, filename: string, fallback: string) {
  const res = await fetchWithSession(getApiBaseUrl() + path, {
    credentials: "include",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiEnvelope<unknown> | null;
    const parsed = extractDetailedError(body, fallback);
    throw new ApiError(res.status, parsed.message, parsed.errorCode, parsed.errors);
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.URL.revokeObjectURL(url);
}

// ---- Ticket types (camelCase JSON per Context Pack 3.5) ----
export interface TicketItem {
  code: string;
  eventTitle: string;
  eventTime: string;
  venue: string;
  ticketType: string;
  holderName?: string;
  categoryName?: string;
  status: string;
  showingId: number;
}

export interface TicketDetail extends TicketItem {
  holderName: string;
  buyerEmail: string;
  qrContent: string;
  qrSignature: string;
  checkedInAt: string | null;
}

export interface VerifyResult {
  valid: boolean;
  code: string;
  buyer: string;
  ticketType: string;
  status: string;
  message: string;
}

export interface CheckInResult {
  code: string;
  status: string;
  checkInAt: string;
  gate: string | null;
}
