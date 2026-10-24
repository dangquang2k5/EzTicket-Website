"use client";

import { useEffect, useState } from "react";
import { api, downloadAuthenticatedFile } from "@/lib/api";
import type { AdminDashboard, AdminFilters } from "@/types/admin";

export function adminQuery(values: Record<string, string | number | undefined | null>) {
  const query = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  return query.size ? "?" + query.toString() : "";
}

export function useAdminResource<T>(path: string) {
  const [revision, setRevision] = useState(0);
  const key = `${path}#${revision}`;
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({ key: "", data: null, error: null });
  useEffect(() => {
    let current = true;
    api.get<T>(path).then(data => {
      if (current) setState({ key, data, error: null });
    }).catch(error => {
      if (current) setState(previous => ({ key, data: previous.data,
        error: error instanceof Error ? error.message : "Không tải được dữ liệu. Vui lòng thử lại." }));
    });
    return () => { current = false; };
  }, [path, key]);
  return { data: state.data, error: state.key === key ? state.error : null,
    loading: state.key !== key, refresh: () => setRevision(value => value + 1) };
}

export function useAdminDashboard(filters: AdminFilters = {}) {
  return useAdminResource<AdminDashboard>("/admin/dashboard" + adminQuery(filters));
}

export function downloadAttendees(filters: Pick<AdminFilters, "eventId" | "showingId">) {
  return downloadAuthenticatedFile("/admin/attendees/export" + adminQuery(filters), "ezticket-danh-sach-khach.xlsx");
}

export const money = (value: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
export const count = (value: number) => new Intl.NumberFormat("vi-VN").format(value);
export const percent = (value: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(value) + "%";
export const dateTime = (value: string | null | undefined) => value
  ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) : "—";
export function vnToday() { return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }); }
export function daysBefore(date: string, days: number) {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() - days);
  return value.toISOString().slice(0, 10);
}
