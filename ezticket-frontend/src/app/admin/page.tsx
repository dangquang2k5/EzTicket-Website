"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Banknote, CalendarDays, ChevronRight, CircleHelp, RefreshCw, Search, ShoppingBag, Ticket, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminCard, AdminHeading, AdminState, CatalogFilters, ExportButton, StatusBadge, adminField, adminTable } from "@/components/admin/admin-ui";
import { RevenueChart } from "@/components/admin/revenue-chart";
import { count, dateTime, daysBefore, money, percent, useAdminDashboard, vnToday } from "@/lib/admin-api";
import type { AdminFilters } from "@/types/admin";

export default function AdminDashboardPage() {
  const [filters, setFilters] = useState<AdminFilters>(() => ({ from: daysBefore(vnToday(), 29), to: vnToday() }));
  const [period, setPeriod] = useState("30");
  const [customDates, setCustomDates] = useState(() => ({ from: daysBefore(vnToday(), 29), to: vnToday() }));
  const [search, setSearch] = useState("");
  const report = useAdminDashboard(filters);
  const data = report.data;
  const rows = useMemo(() => (data?.events ?? []).filter(row => row.title.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi"))), [data, search]);
  const leaders = [...(data?.events ?? [])].filter(event => event.revenue > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  const maximum = Math.max(...leaders.map(event => event.revenue), 1);
  const changePeriod = (value: string) => {
    setPeriod(value);
    if (value !== "custom") setFilters(previous => ({ ...previous, from: daysBefore(vnToday(), Number(value) - 1), to: vnToday() }));
  };
  return <div className="space-y-7">
    <AdminHeading eyebrow="Tổng quan kinh doanh" title="Mỗi sự kiện, một góc nhìn rõ ràng." description="Theo dõi doanh thu, nắm bắt sức bán và sẵn sàng cho những trải nghiệm tiếp theo." action={<ExportButton filters={filters} />} />
    <AdminCard className="p-4 sm:p-5">
      <div className="grid gap-4 md:grid-cols-[1fr_1fr_180px_auto] md:items-end">
        <CatalogFilters events={data?.eventOptions ?? []} filters={filters} onChange={setFilters} />
        <label className="space-y-1.5 text-xs font-medium text-muted-foreground">Khoảng thanh toán<select aria-label="Khoảng thời gian thống kê" className={adminField} value={period} onChange={event => changePeriod(event.target.value)}><option value="7">7 ngày qua</option><option value="30">30 ngày qua</option><option value="90">90 ngày qua</option><option value="custom">Tùy chọn ngày</option></select></label>
        <Button aria-label="Làm mới thống kê" variant="outline" className="h-11 rounded-xl px-3" onClick={report.refresh} disabled={report.loading}><RefreshCw className={`size-4 ${report.loading ? "animate-spin" : ""}`} /><span className="md:sr-only">Làm mới</span></Button>
      </div>
      {period === "custom" && <form className="mt-4 flex flex-wrap items-end gap-3 border-t border-border pt-4" onSubmit={event => { event.preventDefault(); setFilters(previous => ({ ...previous, ...customDates })); }}>
        <label className="space-y-1.5 text-xs text-muted-foreground">Từ ngày<input aria-label="Từ ngày" type="date" required value={customDates.from} max={customDates.to} onChange={event => setCustomDates(previous => ({ ...previous, from: event.target.value }))} className={adminField} /></label>
        <label className="space-y-1.5 text-xs text-muted-foreground">Đến ngày<input aria-label="Đến ngày" type="date" required value={customDates.to} min={customDates.from} onChange={event => setCustomDates(previous => ({ ...previous, to: event.target.value }))} className={adminField} /></label><Button type="submit" className="h-11 rounded-xl px-5">Áp dụng</Button>
      </form>}
      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground"><CircleHelp className="mt-0.5 size-3 shrink-0" />Doanh thu theo ngày thanh toán. Tỷ lệ lấp đầy là tồn kho hiện tại. Excel gồm toàn bộ khách của sự kiện/suất diễn đang chọn, không giới hạn theo khoảng thanh toán.</p>
    </AdminCard>
    {report.loading ? <AdminState loading /> : report.error ? <AdminState error={report.error} refresh={report.refresh} /> : data && <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[{ label: "Doanh thu đã xác nhận", value: money(data.summary.totalRevenue), hint: "Từ các đơn đã thanh toán", icon: Banknote, color: "text-primary bg-primary/10" },
          { label: "Đơn thanh toán", value: count(data.summary.paidOrders), hint: "Trong khoảng thời gian đã chọn", icon: ShoppingBag, color: "text-blue-600 bg-blue-500/10" },
          { label: "Vé đã phát hành", value: count(data.summary.issuedTickets), hint: `${count(data.summary.checkedInTickets)} vé đã check-in`, icon: Ticket, color: "text-amber-600 bg-amber-500/10" },
          { label: "Tỷ lệ lấp đầy", value: percent(data.summary.occupancyRate), hint: `${count(data.summary.ticketsSold)} / ${count(data.summary.totalCapacity)} vé trong kho`, icon: Users, color: "text-violet-600 bg-violet-500/10" }].map(item => <AdminCard key={item.label} className="p-5"><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-muted-foreground">{item.label}</p><span className={`flex size-9 items-center justify-center rounded-xl ${item.color}`}><item.icon className="size-4" /></span></div><p className="mt-4 break-words text-[26px] font-bold tracking-tight tabular-nums">{item.value}</p><p className="mt-2 text-[11px] text-muted-foreground">{item.hint}</p></AdminCard>)}
      </div>
      {data.summary.reviewRequiredOrders > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/20 bg-amber-500/7 px-4 py-3 text-xs text-amber-800 dark:text-amber-300"><p>{count(data.summary.reviewRequiredOrders)} giao dịch cần đối soát, chưa được tính vào doanh thu đã xác nhận.</p><Link href="/admin/orders" className="inline-flex items-center gap-1 font-semibold">Xem đơn hàng<ChevronRight className="size-3" /></Link></div>}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <AdminCard className="p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-semibold">Nhịp doanh thu</h2><p className="mt-1 text-xs text-muted-foreground">Các giao dịch đã hoàn tất theo từng ngày</p></div><span className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1.5 text-[10px] text-muted-foreground"><CalendarDays className="size-3" />{data.from.split("-").reverse().join("/")} — {data.to.split("-").reverse().join("/")}</span></div><RevenueChart series={data.dailyRevenue} /></AdminCard>
        <AdminCard className="p-5 sm:p-6"><h2 className="text-sm font-semibold">Doanh thu theo sự kiện</h2><p className="mt-1 text-xs text-muted-foreground">Các sự kiện dẫn đầu trong khoảng đã chọn</p><div className="mt-7 space-y-6">{leaders.length ? leaders.map((event, index) => <div key={event.eventId}><div className="mb-2 flex items-start justify-between gap-3"><span className="flex min-w-0 items-start gap-2 text-xs"><span className="mt-0.5 text-[10px] text-muted-foreground">0{index + 1}</span><span className="line-clamp-2 font-medium">{event.title}</span></span><span className="shrink-0 text-xs font-semibold tabular-nums">{money(event.revenue)}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-muted" role="meter" aria-label={`Doanh thu ${event.title}`} aria-valuenow={event.revenue} aria-valuemin={0} aria-valuemax={maximum}><div className="h-full rounded-full bg-primary/75" style={{ width: `${event.revenue / maximum * 100}%` }} /></div></div>) : <p className="py-14 text-center text-xs text-muted-foreground">Chưa có doanh thu trong kỳ.</p>}</div></AdminCard>
      </div>
      <AdminCard>
        <div className="flex flex-col justify-between gap-4 px-5 pb-5 pt-6 sm:flex-row sm:items-center sm:px-6"><div><h2 className="text-sm font-semibold">Hiệu quả từng sự kiện</h2><p className="mt-1 text-xs text-muted-foreground">Doanh thu trong kỳ · Tồn kho và sức bán hiện tại</p></div><div className="relative sm:w-64"><Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" /><input aria-label="Tìm sự kiện thống kê" placeholder="Tìm tên sự kiện…" value={search} onChange={event => setSearch(event.target.value)} className={`${adminField} pl-9`} /></div></div>
        <div className="overflow-x-auto"><table className={`${adminTable} min-w-[760px]`}><thead className="bg-muted/35"><tr><th>Sự kiện</th><th>Doanh thu</th><th>Đơn thanh toán</th><th>Vé đã bán / Sức chứa</th><th>Tỷ lệ lấp đầy</th><th><span className="sr-only">Chi tiết</span></th></tr></thead><tbody>{rows.map(event => <tr key={event.eventId}><td><p className="max-w-72 truncate font-medium">{event.title}</p><div className="mt-1.5 flex items-center gap-2"><StatusBadge status={event.status} /><span className="text-[10px] text-muted-foreground">{event.showingCount} suất diễn</span></div></td><td className="font-semibold tabular-nums">{money(event.revenue)}</td><td className="tabular-nums">{count(event.paidOrders)}</td><td className="tabular-nums">{count(event.ticketsSold)} <span className="text-muted-foreground">/ {count(event.totalCapacity)}</span></td><td><div className="flex w-32 items-center gap-3"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, event.occupancyRate)}%` }} /></div><span className="w-10 text-right text-xs tabular-nums">{percent(event.occupancyRate)}</span></div></td><td><Link href={`/admin/attendees?eventId=${event.eventId}`} aria-label={`Xem khách ${event.title}`} className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-primary/10 hover:text-primary"><ArrowUpRight className="size-4" /></Link></td></tr>)}</tbody></table></div>
        {!rows.length && <p className="px-6 py-10 text-center text-sm text-muted-foreground">Không tìm thấy sự kiện phù hợp.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 text-[11px] text-muted-foreground"><span>{count(rows.length)} sự kiện · Cập nhật {dateTime(data.generatedAt)}</span><Link href="/admin/attendees" className="inline-flex items-center gap-1.5 font-medium text-primary">Danh sách khách tham dự<ArrowDownRight className="size-3.5" /></Link></div>
      </AdminCard>
    </>}
  </div>;
}
