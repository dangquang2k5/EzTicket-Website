"use client";

import { useState, type ReactNode } from "react";
import { AlertCircle, ArrowDownToLine, ChevronLeft, ChevronRight, Inbox, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadAttendees, dateTime } from "@/lib/admin-api";
import type { AdminEventOption, AdminFilters } from "@/types/admin";

export const adminField = "h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-3 focus:ring-primary/10 disabled:opacity-50";
export const adminTable = "w-full text-left text-sm [&_th]:whitespace-nowrap [&_th]:px-5 [&_th]:py-3.5 [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted-foreground [&_td]:px-5 [&_td]:py-4 [&_tbody_tr]:border-t [&_tbody_tr]:border-border/70 [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-muted/35";

export function AdminHeading({ eyebrow = "Không gian quản trị", title, description, action }: {
  eyebrow?: string; title: string; description: string; action?: ReactNode;
}) {
  return <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
    <div><p className="mb-2 text-[11px] font-semibold uppercase tracking-[.18em] text-primary">{eyebrow}</p>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p></div>
    {action && <div className="shrink-0">{action}</div>}
  </div>;
}

export function AdminCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`min-w-0 rounded-2xl border border-border/80 bg-card shadow-[0_3px_18px_-14px_rgba(12,54,40,.25)] ${className}`}>{children}</section>;
}

export function AdminState({ loading, error, empty, refresh }: { loading?: boolean; error?: string | null; empty?: string; refresh?: () => void }) {
  return <div role={error ? "alert" : "status"} className="flex min-h-60 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
    <span className={`flex size-12 items-center justify-center rounded-2xl ${error ? "bg-destructive/10 text-destructive" : "bg-primary/8 text-primary"}`}>
      {loading ? <LoaderCircle className="size-5 animate-spin" /> : error ? <AlertCircle className="size-5" /> : <Inbox className="size-5" />}</span>
    <p className="text-sm font-medium">{loading ? "Đang tải dữ liệu…" : error ?? empty ?? "Chưa có dữ liệu"}</p>
    {error && refresh && <Button variant="outline" className="mt-1 h-10 gap-2 px-4" onClick={refresh}><RefreshCw className="size-4" />Thử lại</Button>}
  </div>;
}

const statuses: Record<string, { label: string; color: string }> = {
  OPEN: { label: "Đang mở bán", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  VALID: { label: "Chưa check-in", color: "bg-blue-500/10 text-blue-700 dark:text-blue-400" },
  USED: { label: "Đã check-in", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  PAID: { label: "Đã thanh toán", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  SUCCEEDED: { label: "Thành công", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  HOLDING: { label: "Đang giữ vé", color: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  PENDING: { label: "Chờ xử lý", color: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  REVIEW_REQUIRED: { label: "Cần đối soát", color: "bg-orange-500/10 text-orange-700 dark:text-orange-400" },
  SOLD_OUT: { label: "Hết vé", color: "bg-violet-500/10 text-violet-700 dark:text-violet-400" },
  DRAFT: { label: "Bản nháp", color: "bg-muted text-muted-foreground" },
  CLOSED: { label: "Đã đóng", color: "bg-muted text-muted-foreground" },
  ENDED: { label: "Đã kết thúc", color: "bg-muted text-muted-foreground" },
  EXPIRED: { label: "Hết hạn", color: "bg-muted text-muted-foreground" },
  CANCELLED: { label: "Đã hủy", color: "bg-rose-500/10 text-rose-700 dark:text-rose-400" },
  FAILED: { label: "Thất bại", color: "bg-rose-500/10 text-rose-700 dark:text-rose-400" },
};
export function StatusBadge({ status }: { status: string | null }) {
  if (!status) return <span className="text-muted-foreground">—</span>;
  const value = statuses[status] ?? { label: status, color: "bg-muted text-muted-foreground" };
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium ${value.color}`}><span className="size-1.5 rounded-full bg-current" />{value.label}</span>;
}

export function CatalogFilters({ events, filters, onChange }: { events: AdminEventOption[]; filters: AdminFilters; onChange: (value: AdminFilters) => void }) {
  const event = events.find(event => event.id === filters.eventId);
  return <>
    <label className="min-w-0 flex-1 space-y-1.5 text-xs font-medium text-muted-foreground">Sự kiện
      <select aria-label="Lọc theo sự kiện" value={filters.eventId ?? ""} className={adminField}
        onChange={e => onChange({ ...filters, eventId: Number(e.target.value) || undefined, showingId: undefined })}>
        <option value="">Tất cả sự kiện</option>{events.map(event => <option key={event.id} value={event.id}>{event.title}</option>)}
      </select></label>
    <label className="min-w-0 flex-1 space-y-1.5 text-xs font-medium text-muted-foreground">Suất diễn
      <select aria-label="Lọc theo suất diễn" value={filters.showingId ?? ""} disabled={!event} className={adminField}
        onChange={e => onChange({ ...filters, showingId: Number(e.target.value) || undefined })}>
        <option value="">Tất cả suất diễn</option>{event?.showings.map(showing => <option key={showing.id} value={showing.id}>{dateTime(showing.startTime)}</option>)}
      </select></label>
  </>;
}

export function ExportButton({ filters, className = "" }: { filters: AdminFilters; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const download = async () => {
    setBusy(true); setError(null);
    try { await downloadAttendees({ eventId: filters.eventId, showingId: filters.showingId }); }
    catch (error) { setError(error instanceof Error ? error.message : "Không tải được danh sách khách."); }
    finally { setBusy(false); }
  };
  return <div className={className}><Button onClick={() => void download()} disabled={busy} className="h-11 gap-2 rounded-xl px-4 text-sm shadow-sm">
    {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowDownToLine className="size-4" />}{busy ? "Đang xuất tệp…" : "Xuất Excel"}</Button>
    {error && <p role="alert" className="mt-2 max-w-xs text-xs text-destructive">{error}</p>}
  </div>;
}

export function Pagination({ page, totalPages, totalElements, onChange }: { page: number; totalPages: number; totalElements: number; onChange: (page: number) => void }) {
  return <div className="flex flex-col gap-3 border-t border-border px-5 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
    <p>{new Intl.NumberFormat("vi-VN").format(totalElements)} kết quả · Trang {page + 1} / {Math.max(1, totalPages)}</p>
    <div className="flex items-center gap-2"><Button aria-label="Trang trước" variant="outline" size="sm" disabled={page <= 0} onClick={() => onChange(page - 1)}><ChevronLeft className="size-4" />Trước</Button>
      <Button aria-label="Trang sau" variant="outline" size="sm" disabled={page + 1 >= totalPages} onClick={() => onChange(page + 1)}>Sau<ChevronRight className="size-4" /></Button></div>
  </div>;
}
