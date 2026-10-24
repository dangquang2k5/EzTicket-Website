import { clearSession, saveSession, sessionToken, type TokenResponse } from "@/lib/session";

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
      const response = await fetch(API_BASE_URL + "/api/auth/refresh", { method: "POST", credentials: "include" });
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

async function fetchWithSession(url: string, init: RequestInit = {}): Promise<Response> {
  if (new URL(url).origin !== new URL(API_BASE_URL).origin) {
    return fetch(url, { ...init, credentials: "omit" });
  }
  const token = sessionToken();
  const suppliedHeaders = new Headers(init.headers);
  const authenticationRoute = new URL(url).pathname.startsWith("/api/auth/");
  const send = (accessToken: string | null) => {
    const headers = new Headers(suppliedHeaders);
    if (accessToken && !authenticationRoute && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${accessToken}`);
    return fetch(url, { ...init, headers, credentials: "include" });
  };
  const response = await send(token);
  if (response.status !== 401 || !token || authenticationRoute || suppliedHeaders.has("Authorization")) return response;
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
): Promise<{ ok: boolean; status: number; data?: T; message?: string }> {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const url = endpoint.startsWith("http") ? endpoint : `${API_BASE_URL}${endpoint}`;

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
      let errorMessage = "Đã xảy ra lỗi khi kết nối tới máy chủ";
      if (typeof responseData === "string") {
        errorMessage = responseData;
      } else if (responseData && typeof responseData === "object" && "message" in responseData && typeof responseData.message === "string") {
        errorMessage = responseData.message;
      }
      return { ok: false, status: res.status, message: errorMessage };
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

const API_BASE = API_BASE_URL + "/api/v1";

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
  constructor(status: number, message: string, errorCode?: string) {
    super(message);
    this.status = status;
    this.errorCode = errorCode;
  }
}

export function getToken(): string | null {
  return sessionToken();
}

export function getRole(): string | null {
  if (typeof window === "undefined") return null;
  try { return JSON.parse(window.localStorage.getItem("ezticket_user") ?? "null")?.role ?? null; } catch { return null; }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithSession(`${API_BASE}${path}`, {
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
    throw new ApiError(
      res.status,
      body?.message ?? `Yêu cầu thất bại (${res.status})`,
      body?.errorCode,
    );
  }
  return (body?.data ?? body) as T;
}

export const api = {
  get: <T,>(path: string) => request<T>(path, { method: "GET" }),
  post: <T,>(path: string, payload?: unknown) =>
    request<T>(path, { method: "POST", body: JSON.stringify(payload ?? {}) }),
};

export async function downloadTicketPdf(code: string): Promise<void> {
  const res = await fetchWithSession(`${API_BASE}/tickets/${encodeURIComponent(code)}/pdf`, {
    credentials: "include",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiEnvelope<unknown> | null;
    throw new ApiError(res.status, body?.message ?? "Tải vé thất bại", body?.errorCode);
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${code}.pdf`;
  a.click();
  window.URL.revokeObjectURL(url);
}

/** Binary downloads use the same single-flight refresh and origin policy as API requests. */
export async function downloadAuthenticatedFile(path: string, filename: string): Promise<void> {
  const response = await fetchWithSession(`${API_BASE}${path}`, { cache: "no-store" });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiEnvelope<unknown> | null;
    throw new ApiError(response.status, body?.message ?? "Không thể tải tệp. Vui lòng thử lại.", body?.errorCode);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- Ticket types (camelCase JSON per Context Pack 3.5) ----
export interface TicketItem {
  code: string;
  eventTitle: string;
  eventTime: string;
  venue: string;
  ticketType: string;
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
