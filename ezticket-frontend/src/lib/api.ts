const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

export interface ApiResponse<T = unknown> {
  data?: T;
  error?: string;
  status: number;
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; status: number; data?: T; message?: string }> {
  const token = typeof window !== "undefined" ? localStorage.getItem("ezticket_token") : null;

  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const url = endpoint.startsWith("http") ? endpoint : `${API_BASE_URL}${endpoint}`;

  try {
    const res = await fetch(url, {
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

const API_BASE =
  (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080") + "/api/v1";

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
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("ezticket_token");
}

export function getRole(): string | null {
  if (typeof window === "undefined") return null;
  try { return JSON.parse(window.localStorage.getItem("ezticket_user") ?? "null")?.role ?? null; } catch { return null; }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
  const token = getToken();
  const res = await fetch(`${API_BASE}/tickets/${encodeURIComponent(code)}/pdf`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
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

// ---- Ticket types (camelCase JSON per Context Pack 3.5) ----
export interface TicketItem {
  code: string;
  eventTitle: string;
  eventTime: string;
  venue: string;
  ticketType: string;
  status: string;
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
