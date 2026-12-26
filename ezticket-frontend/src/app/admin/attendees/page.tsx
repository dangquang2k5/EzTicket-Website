"use client";

import { useEffect, useState } from "react";
import { apiClient, downloadAttendees, unwrapEnvelope } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type EventOption = { id: number; title: string; showings: { id: number; startTime: string }[] };
type Attendee = {
  id: number; ticketCode: string; holderName: string; buyerName: string;
  eventTitle: string; showingStartTime: string; ticketTypeName: string; checkedInAt: string | null;
};
type Results = { content: Attendee[]; totalPages: number; totalElements: number };

const dateTime = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
});
const initial = { eventId: "", showingId: "", from: "", to: "" };

export default function AttendeesPage() {
  const [events, setEvents] = useState<EventOption[]>([]);
  const [filters, setFilters] = useState(initial);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Results>();
  const [error, setError] = useState("");
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
  const event = events.find(item => String(item.id) === filters.eventId);

  useEffect(() => {
    let live = true;
    apiClient("/api/admin/reports/dashboard").then(res => {
      if (!live) return;
      const options = unwrapEnvelope<{ eventOptions: EventOption[] }>(res.data)?.eventOptions;
      if (res.ok && Array.isArray(options)) setEvents(options);
      else toast.error("Không tải được bộ lọc sự kiện");
    });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(query);
    params.set("page", String(page));
    params.set("size", "20");
    apiClient("/api/admin/attendees?" + params, { signal: controller.signal }).then(res => {
      if (controller.signal.aborted) return;
      const data = unwrapEnvelope<Results>(res.data);
      if (res.ok && Array.isArray(data?.content)) setResult(data);
      else setError(res.message || "Không tải được danh sách khách tham dự");
    });
    return () => controller.abort();
  }, [query, page]);

  function change(next: typeof filters, index = 0) {
    if (index === page && Object.keys(initial).every(k => next[k as keyof typeof initial] === filters[k as keyof typeof initial])) return;
    setError("");
    setResult(undefined);
    setFilters(next);
    setPage(index);
  }

  async function exportAll() {
    setBusy(true);
    try {
      await downloadAttendees(query);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Xuất Excel thất bại");
    } finally {
      setBusy(false);
    }
  }

  const field = "mt-1 w-full rounded-lg border bg-background p-2 text-sm";
  return (
    <main className="space-y-6 p-4 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Khách tham dự</h1>
          <p className="text-sm text-muted-foreground">Mỗi dòng là một vé. Excel gồm tất cả các trang theo bộ lọc đang chọn.</p>
        </div>
        <Button disabled={busy || !result?.totalElements} onClick={exportAll}>
          {busy ? "Đang xuất…" : "Xuất Excel"}
        </Button>
      </header>
      <section className="grid gap-4 rounded-xl border bg-card p-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
        <label className="min-w-0">Sự kiện
          <select className={field} value={filters.eventId} onChange={e => change({ ...filters, eventId: e.target.value, showingId: "" })}>
            <option value="">Tất cả sự kiện</option>
            {events.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
        <label>Suất diễn
          <select className={field} disabled={!event} value={filters.showingId} onChange={e => change({ ...filters, showingId: e.target.value })}>
            <option value="">Tất cả suất diễn</option>
            {event?.showings.map(s => <option key={s.id} value={s.id}>{dateTime.format(new Date(s.startTime))} · #{s.id}</option>)}
          </select>
        </label>
        <label>Thanh toán từ ngày<input type="date" className={field} value={filters.from} onChange={e => change({ ...filters, from: e.target.value })} /></label>
        <label>Đến hết ngày<input type="date" className={field} value={filters.to} onChange={e => change({ ...filters, to: e.target.value })} /></label>
        <Button variant="outline" onClick={() => change(initial)}>Xóa bộ lọc</Button>
      </section>
      {error ? <p role="alert" className="text-destructive">{error}</p> : !result ? <p>Đang tải…</p> : (
        <section className="rounded-xl border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="bg-muted"><tr>{["Mã vé", "Người tham dự", "Sự kiện", "Suất diễn", "Hạng vé", "Check-in"].map(h => <th className="p-4" key={h}>{h}</th>)}</tr></thead>
              <tbody>{result.content.map(row => (
                <tr key={row.id} className="border-t [&>td]:p-4">
                  <td>{row.ticketCode}</td><td>{row.holderName || row.buyerName}</td><td>{row.eventTitle}</td>
                  <td>{dateTime.format(new Date(row.showingStartTime))}</td><td>{row.ticketTypeName}</td>
                  <td>{row.checkedInAt ? dateTime.format(new Date(row.checkedInAt)) : "Chưa check-in"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t p-4 text-sm">
            <span>{result.totalElements} vé · Trang {page + 1}/{Math.max(1, result.totalPages)}</span>
            <div className="flex gap-2">
              <Button variant="outline" disabled={!page} onClick={() => change(filters, page - 1)}>Trước</Button>
              <Button variant="outline" disabled={page + 1 >= result.totalPages} onClick={() => change(filters, page + 1)}>Sau</Button>
            </div>
          </footer>
        </section>
      )}
    </main>
  );
}
