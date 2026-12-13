"use client";

import { useId } from "react";
import type { Showing } from "@/types/events";
import { normalizeVietnamIso } from "@/lib/utils";
import { CalendarClock } from "lucide-react";

export function showingTime(showing: Pick<Showing, "startTime" | "endTime">): string {
  const start = new Date(normalizeVietnamIso(showing.startTime)).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const end = showing.endTime
    ? new Date(normalizeVietnamIso(showing.endTime)).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "";
  return start + (end ? " – " + end : "");
}

const labels = {
  OPEN: "Đang mở bán",
  SOLD_OUT: "Tạm hết vé",
  CLOSED: "Đã đóng bán",
  CANCELLED: "Đã hủy",
};

export function ShowingSelector({
  showings,
  selectedId,
  onChange,
  disabled = false,
}: {
  showings: Showing[];
  selectedId?: number;
  onChange: (id: number) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const selected = showings.find((s) => s.id === selectedId);

  return (
    <div
      className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-2.5 shadow-xs"
      data-testid="showing-selector"
    >
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="flex items-center gap-2 text-sm font-bold text-foreground">
          <CalendarClock className="h-4 w-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
          <span>{showings.length > 1 ? "Chọn suất diễn" : "Lịch suất diễn"}</span>
          <span className="text-xs font-medium text-muted-foreground">
            ({showings.length} suất)
          </span>
        </label>
        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300">
          GMT+7
        </span>
      </div>

      {showings.length > 1 ? (
        <select
          id={id}
          aria-label="Chọn suất diễn"
          value={selectedId ?? ""}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-base sm:text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] disabled:opacity-60 disabled:cursor-not-allowed transition-all"
        >
          {showings.map((s) => (
            <option key={s.id} value={s.id}>
              {showingTime(s)} · {labels[s.status]}
            </option>
          ))}
        </select>
      ) : selected ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F7F5F0]/80 dark:bg-[#0B1615]/70 border border-border px-3.5 py-2.5 text-xs sm:text-sm font-semibold">
          <span>{showingTime(selected)}</span>
          <span className="text-xs font-bold text-[#0F766E] dark:text-teal-400">
            {labels[selected.status]}
          </span>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Chưa có lịch diễn.</p>
      )}

      <p className="text-[11px] text-muted-foreground">
        Giờ Việt Nam (GMT+7). Mỗi đơn đặt vé áp dụng cho một suất diễn cụ thể.
      </p>
    </div>
  );
}
