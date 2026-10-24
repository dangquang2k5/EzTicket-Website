"use client";

import Link from "next/link";
import { ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import type { EventView } from "@/types/events";

export function eventDate(event: EventView): Date | null {
  const value = event.showings.find(showing => showing.salesOpen)?.startTime ?? event.startTime;
  if (!value) return null;
  const date = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}+07:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function eventDateLabel(event: EventView): string {
  const date = eventDate(event);
  return date ? new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric",
  }).format(date) : "Đang cập nhật lịch";
}

export function eventPriceLabel(event: EventView): string {
  if (!event.ticketTypes.length) return "Chưa công bố giá";
  return event.minPrice === 0 ? "Miễn phí" : `${event.minPrice.toLocaleString("vi-VN")} ₫`;
}

export function EventCard({ event }: { event: EventView }) {
  const date = eventDate(event);
  const day = date ? new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit" }).format(date) : "—";
  const month = date ? new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", month: "2-digit" }).format(date) : "—";
  return (
    <article className="group min-w-0 overflow-hidden rounded-2xl border border-border bg-card transition duration-300 hover:-translate-y-1 hover:border-primary/35 hover:shadow-lg hover:shadow-primary/5">
      <Link href={`/events/${event.slug}`} className="flex h-full flex-col outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary" aria-label={`Xem sự kiện ${event.title}`}>
        <div className="relative aspect-[16/10] overflow-hidden bg-muted">
          <img src={event.bannerUrl || "/event-placeholder.svg"} alt="" width={640} height={400} loading="lazy"
            onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = "/event-placeholder.svg"; }}
            className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
          <div className="absolute left-4 top-4 rounded-lg bg-white px-3 py-2 text-center leading-none text-[#172d29] shadow-sm">
            <span className="block text-xl font-extrabold">{day}</span><span className="mt-1 block text-[10px] font-bold uppercase tracking-wider">Tháng {month}</span>
          </div>
          <span className={`absolute bottom-3 right-3 rounded-full px-2.5 py-1 text-[11px] font-semibold ${event.salesOpen ? "bg-[#e6f5ee] text-[#086448]" : "bg-white/95 text-[#465650]"}`}>
            {event.salesOpen ? "Đang mở bán" : event.status === "ENDED" ? "Đã kết thúc" : event.status === "SOLD_OUT" ? "Hết vé" : "Tạm ngừng bán"}
          </span>
        </div>
        <div className="flex flex-1 flex-col p-5">
          <span className="mb-2 text-[11px] font-bold uppercase tracking-wider text-primary">{event.category.name}</span>
          <h3 className="line-clamp-2 min-h-12 text-base font-bold leading-6 tracking-tight transition-colors group-hover:text-primary">{event.title}</h3>
          <div className="mt-4 space-y-2 text-xs text-muted-foreground">
            <p className="flex items-center gap-2"><CalendarDays className="size-3.5 shrink-0" /><span>{eventDateLabel(event)}{event.showings.length > 1 ? ` · ${event.showings.length} suất diễn` : ""}</span></p>
            <p className="flex items-center gap-2"><MapPin className="size-3.5 shrink-0" /><span className="truncate">{[event.venue, event.city].filter(Boolean).join(" · ") || "Địa điểm sẽ được công bố"}</span></p>
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
            <div><span className="block text-[10px] text-muted-foreground">{event.minPrice > 0 && event.ticketTypes.length ? "Giá vé từ" : "Giá vé"}</span><span className="mt-0.5 block text-base font-bold text-primary">{eventPriceLabel(event)}</span></div>
            <span className="flex size-9 items-center justify-center rounded-full border border-border text-foreground transition group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground"><ArrowUpRight className="size-4" /></span>
          </div>
        </div>
      </Link>
    </article>
  );
}

export function EventCardSkeleton() {
  return <div aria-hidden="true" className="overflow-hidden rounded-2xl border border-border bg-card"><div className="aspect-[16/10] animate-pulse bg-muted" /><div className="space-y-3 p-5"><div className="h-3 w-20 animate-pulse rounded bg-muted" /><div className="h-5 w-4/5 animate-pulse rounded bg-muted" /><div className="h-3 w-3/5 animate-pulse rounded bg-muted" /><div className="h-9 animate-pulse rounded bg-muted" /></div></div>;
}
