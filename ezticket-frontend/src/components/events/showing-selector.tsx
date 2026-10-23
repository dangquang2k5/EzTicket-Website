"use client";

import { useId } from "react";
import type { Showing } from "@/types/events";

export function showingTime(showing: Pick<Showing, "startTime" | "endTime">): string {
  const start = new Date(showing.startTime).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric",
  });
  const end = showing.endTime ? new Date(showing.endTime).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric",
  }) : "";
  return start + (end ? " – " + end : "");
}

const labels = { OPEN: "Đang mở bán", SOLD_OUT: "Tạm hết vé", CLOSED: "Đã đóng bán", CANCELLED: "Đã hủy" };
export function ShowingSelector({ showings, selectedId, onChange, disabled = false }: {
  showings: Showing[]; selectedId?: number; onChange: (id: number) => void; disabled?: boolean;
}) {
  const id = useId();
  const selected = showings.find(s => s.id === selectedId);
  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-2" data-testid="showing-selector">
      <label htmlFor={id} className="block text-sm font-semibold">
        {showings.length > 1 ? "Chọn suất diễn" : "Suất diễn"}
        <span className="ml-2 text-xs font-normal text-muted-foreground">({showings.length} suất)</span>
      </label>
      {showings.length > 1 ? <select id={id} aria-label="Chọn suất diễn" value={selectedId ?? ""}
        disabled={disabled} onChange={e => onChange(Number(e.target.value))}
        className="w-full rounded-lg border bg-background px-3 py-3 text-sm disabled:opacity-60">
        {showings.map(s => <option key={s.id} value={s.id}>{showingTime(s)} · {labels[s.status]}</option>)}
      </select> : selected ? <p className="text-sm">{showingTime(selected)} · {labels[selected.status]}</p>
        : <p className="text-sm text-muted-foreground">Chưa có lịch diễn.</p>}
      <p className="text-xs text-muted-foreground">Giờ Việt Nam (GMT+7). Mỗi đơn đặt vé dành cho một suất diễn.</p>
    </div>
  );
}
