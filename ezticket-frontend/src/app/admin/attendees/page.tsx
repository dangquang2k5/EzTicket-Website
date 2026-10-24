"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminCard, AdminHeading, AdminState, CatalogFilters, ExportButton, Pagination, StatusBadge, adminTable } from "@/components/admin/admin-ui";
import { adminQuery, count, dateTime, useAdminDashboard, useAdminResource } from "@/lib/admin-api";
import type { AdminAttendee, AdminFilters, AdminPage } from "@/types/admin";

function AttendeesClient() {
  const params = useSearchParams();
  const router = useRouter();
  const [filters, setFilters] = useState<AdminFilters>(() => ({ eventId: Number(params.get("eventId")) || undefined, showingId: Number(params.get("showingId")) || undefined }));
  const [page, setPage] = useState(0);
  const catalog = useAdminDashboard();
  const report = useAdminResource<AdminPage<AdminAttendee>>("/admin/attendees" + adminQuery({ ...filters, page, size: 20 }));
  const updateFilters = (value: AdminFilters) => { setFilters(value); setPage(0); router.replace("/admin/attendees" + adminQuery(value)); };
  return <div className="space-y-7"><AdminHeading eyebrow="Đồng hành cùng khán giả" title="Danh sách khách tham dự." description="Tra cứu vé đã phát hành và xuất toàn bộ danh sách theo sự kiện hoặc suất diễn." action={<ExportButton filters={filters} />} />
    <AdminCard className="p-4 sm:p-5"><div className="grid gap-4 md:grid-cols-[1fr_1fr_auto]"><CatalogFilters events={catalog.data?.eventOptions ?? []} filters={filters} onChange={updateFilters} /><Button aria-label="Làm mới danh sách khách" variant="outline" className="h-11 self-end rounded-xl px-4" disabled={report.loading} onClick={report.refresh}><RefreshCw className="size-4" />Làm mới</Button></div><p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">Mỗi dòng tương ứng một vé đã phát hành của đơn đã thanh toán. Tệp Excel chứa toàn bộ kết quả của bộ lọc, không chỉ trang hiện tại.</p>{catalog.error && <p role="alert" className="mt-2 text-xs text-destructive">Không tải được bộ lọc sự kiện. <button onClick={catalog.refresh} className="underline underline-offset-2">Thử lại</button></p>}</AdminCard>
    {report.loading ? <AdminState loading /> : report.error ? <AdminState error={report.error} refresh={report.refresh} /> : report.data && <AdminCard><div className="flex items-center gap-3 border-b border-border px-5 py-4"><span className="flex size-9 items-center justify-center rounded-xl bg-primary/8 text-primary"><Users className="size-4" /></span><div><h2 className="text-sm font-semibold">Khách tham dự</h2><p className="mt-0.5 text-xs text-muted-foreground">{count(report.data.totalElements)} vé trong danh sách</p></div></div><div className="overflow-x-auto"><table className={`${adminTable} min-w-[1050px]`}><thead className="bg-muted/35"><tr><th>Người giữ vé</th><th>Sự kiện / Suất diễn</th><th>Hạng vé</th><th>Mã vé / Đơn hàng</th><th>Trạng thái</th><th>Check-in lúc</th></tr></thead><tbody>{report.data.content.map(ticket => <tr key={ticket.ticketCode}><td><p className="font-medium">{ticket.holderName || ticket.buyerName}</p><p className="mt-1 text-xs text-muted-foreground">{ticket.buyerEmail}</p>{ticket.buyerPhone && <p className="mt-0.5 text-xs text-muted-foreground">{ticket.buyerPhone}</p>}</td><td><p className="max-w-64 truncate text-xs font-medium">{ticket.eventTitle}</p><p className="mt-1.5 text-[11px] text-muted-foreground">{dateTime(ticket.showingStartTime)}</p></td><td className="text-xs">{ticket.ticketTypeName}</td><td><p className="max-w-44 truncate font-mono text-[11px]" title={ticket.ticketCode}>{ticket.ticketCode}</p><p className="mt-1 text-[11px] text-muted-foreground">{ticket.orderCode}</p></td><td><StatusBadge status={ticket.status} /></td><td className="text-xs">{dateTime(ticket.checkedInAt)}</td></tr>)}</tbody></table></div>{!report.data.content.length && <p className="px-6 py-12 text-center text-sm text-muted-foreground">Chưa có vé đã phát hành trong phạm vi đang chọn.</p>}<Pagination page={page} totalPages={report.data.totalPages} totalElements={report.data.totalElements} onChange={setPage} /></AdminCard>}
  </div>;
}
export default function AdminAttendeesPage() { return <Suspense fallback={<AdminState loading />}><AttendeesClient /></Suspense>; }
