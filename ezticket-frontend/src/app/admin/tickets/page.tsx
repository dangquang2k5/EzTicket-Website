"use client";

import { useState } from "react";
import { RefreshCw, Search, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminCard, AdminHeading, AdminState, CatalogFilters, Pagination, StatusBadge, adminField, adminTable } from "@/components/admin/admin-ui";
import { count, dateTime, money, useAdminDashboard } from "@/lib/admin-api";
import type { AdminFilters } from "@/types/admin";

export default function AdminTicketsPage() {
  const report = useAdminDashboard();
  const [filters, setFilters] = useState<AdminFilters>({});
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const rows = (report.data?.eventOptions ?? []).filter(event => !filters.eventId || event.id === filters.eventId)
    .flatMap(event => event.showings.filter(showing => !filters.showingId || showing.id === filters.showingId)
      .flatMap(showing => showing.ticketTypes.map(tier => ({ event, showing, tier }))))
    .filter(row => (row.tier.name + " " + row.event.title).toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi")));
  const activeRows = rows.filter(row => row.showing.status !== "CANCELLED");
  const total = activeRows.reduce((sum, row) => sum + row.tier.totalQuantity, 0);
  const sold = activeRows.reduce((sum, row) => sum + row.tier.soldQuantity, 0);
  const available = activeRows.reduce((sum, row) => sum + row.tier.availableQuantity, 0);
  const size = 25;
  return <div className="space-y-7"><AdminHeading eyebrow="Kho vé theo suất diễn" title="Nắm rõ từng hạng vé." description="Theo dõi giá bán, số vé đang giữ và tồn kho của từng suất diễn. Số tổng hợp không bao gồm suất đã hủy." action={<Button variant="outline" className="h-11 rounded-xl px-4" onClick={report.refresh} disabled={report.loading}><RefreshCw className="size-4" />Làm mới tồn kho</Button>} />
    <AdminCard className="grid gap-4 p-4 md:grid-cols-3"><CatalogFilters events={report.data?.eventOptions ?? []} filters={filters} onChange={value => { setFilters(value); setPage(0); }} /><label className="space-y-1.5 text-xs font-medium text-muted-foreground">Hạng vé<div className="relative"><Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" /><input aria-label="Tìm hạng vé" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} className={`${adminField} pl-9`} placeholder="Tên hạng vé hoặc sự kiện…" /></div></label></AdminCard>
    {report.loading ? <AdminState loading /> : report.error ? <AdminState error={report.error} refresh={report.refresh} /> : <>
      <div className="grid gap-4 sm:grid-cols-3">{[{ label: "Tổng sức chứa", value: total }, { label: "Vé đã bán", value: sold }, { label: "Vé còn khả dụng", value: available }].map(item => <AdminCard key={item.label} className="flex items-center gap-4 p-5"><span className="flex size-10 items-center justify-center rounded-xl bg-primary/8 text-primary"><Ticket className="size-5" /></span><div><p className="text-xs text-muted-foreground">{item.label}</p><p className="mt-1 text-2xl font-bold tabular-nums">{count(item.value)}</p></div></AdminCard>)}</div>
      <AdminCard><div className="overflow-x-auto"><table className={`${adminTable} min-w-[900px]`}><thead className="bg-muted/35"><tr><th>Hạng vé / Sự kiện</th><th>Suất diễn</th><th>Giá bán</th><th>Tổng</th><th>Đã bán</th><th>Đang giữ</th><th>Khả dụng</th><th>Trạng thái</th></tr></thead><tbody>{rows.slice(page * size, (page + 1) * size).map(({ event, showing, tier }) => <tr key={tier.id}><td><p className="font-semibold">{tier.name}</p><p className="mt-1 max-w-56 truncate text-xs text-muted-foreground">{event.title}</p></td><td className="text-xs">{dateTime(showing.startTime)}{showing.status === "CANCELLED" && <p className="mt-1 text-destructive">Suất đã hủy</p>}</td><td className="font-medium tabular-nums">{money(tier.price)}</td><td className="tabular-nums">{count(tier.totalQuantity)}</td><td className="tabular-nums">{count(tier.soldQuantity)}</td><td className="tabular-nums text-amber-700 dark:text-amber-400">{count(tier.heldQuantity)}</td><td className="font-semibold tabular-nums text-primary">{count(tier.availableQuantity)}</td><td><StatusBadge status={tier.status} /></td></tr>)}</tbody></table></div>{!rows.length && <p className="py-12 text-center text-sm text-muted-foreground">Không tìm thấy hạng vé phù hợp.</p>}<Pagination page={page} totalPages={Math.ceil(rows.length / size)} totalElements={rows.length} onChange={setPage} /></AdminCard>
    </>}
  </div>;
}
