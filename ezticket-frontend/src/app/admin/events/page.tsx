"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, MapPin, RefreshCw, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminCard, AdminHeading, AdminState, StatusBadge, adminField } from "@/components/admin/admin-ui";
import { count, dateTime, useAdminDashboard } from "@/lib/admin-api";

export default function AdminEventsPage() {
  const report = useAdminDashboard();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const events = (report.data?.eventOptions ?? []).filter(event => (!status || event.status === status)
    && (event.title + " " + event.venue + " " + event.city).toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi")));
  return <div className="space-y-7"><AdminHeading eyebrow="Danh mục sự kiện" title="Những trải nghiệm đang được tạo nên." description="Tổng hợp sự kiện, lịch diễn và sức chứa tại cùng một nơi." action={<Button variant="outline" className="h-11 rounded-xl px-4" onClick={report.refresh} disabled={report.loading}><RefreshCw className="size-4" />Làm mới</Button>} />
    <AdminCard className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"><div className="relative flex-1"><Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" /><input aria-label="Tìm sự kiện quản trị" value={search} onChange={event => setSearch(event.target.value)} placeholder="Tên sự kiện, địa điểm, thành phố…" className={`${adminField} pl-9`} /></div><select aria-label="Trạng thái sự kiện" className={`${adminField} sm:w-48`} value={status} onChange={event => setStatus(event.target.value)}><option value="">Tất cả trạng thái</option><option value="OPEN">Đang mở bán</option><option value="DRAFT">Bản nháp</option><option value="CLOSED">Đã đóng</option><option value="ENDED">Đã kết thúc</option></select><span className="shrink-0 px-2 text-xs text-muted-foreground">{count(events.length)} sự kiện</span></AdminCard>
    {report.loading ? <AdminState loading /> : report.error ? <AdminState error={report.error} refresh={report.refresh} /> : !events.length ? <AdminState empty="Không có sự kiện phù hợp với bộ lọc." /> : <div className="grid gap-5 xl:grid-cols-2">{events.map(event => {
      const capacity = event.showings.filter(showing => showing.status !== "CANCELLED").flatMap(showing => showing.ticketTypes).reduce((sum, tier) => sum + tier.totalQuantity, 0);
      return <AdminCard key={event.id} className="overflow-hidden"><div className="flex gap-4 p-5"><div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-primary/8 text-primary"><CalendarDays className="size-7" /></div><div className="min-w-0 flex-1"><div className="mb-2"><StatusBadge status={event.status} /></div><h2 className="line-clamp-2 text-base font-semibold leading-snug">{event.title}</h2><p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="size-3.5 shrink-0" /><span className="truncate">{event.venue}{event.city ? ` · ${event.city}` : ""}</span></p></div></div><div className="grid grid-cols-3 gap-3 px-5 pb-5"><div className="rounded-xl bg-muted/50 p-3"><p className="text-[10px] text-muted-foreground">Suất diễn</p><p className="mt-1 text-lg font-semibold tabular-nums">{count(event.showings.length)}</p></div><div className="rounded-xl bg-muted/50 p-3"><p className="text-[10px] text-muted-foreground">Sức chứa</p><p className="mt-1 text-lg font-semibold tabular-nums">{count(capacity)}</p></div><div className="rounded-xl bg-muted/50 p-3"><p className="text-[10px] text-muted-foreground">Lịch đầu tiên</p><p className="mt-1 text-xs font-medium leading-relaxed">{event.showings[0] ? dateTime(event.showings[0].startTime) : "Chưa có lịch"}</p></div></div><div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-muted/20 px-5 py-3.5"><Link href={`/admin/attendees?eventId=${event.id}`} className="inline-flex items-center gap-2 text-xs font-semibold text-primary"><Users className="size-3.5" />Khách tham dự</Link>{event.status !== "DRAFT" && <Link href={`/events/${event.slug}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary">Xem trang sự kiện<ArrowUpRight className="size-3.5" /></Link>}</div></AdminCard>;
    })}</div>}
  </div>;
}
