"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import { ApiError, api, downloadTicketPdf, type TicketDetail, type TicketItem } from "@/lib/api";
import { CalendarDays, Download, MapPin, QrCode, Ticket } from "lucide-react";

interface TicketPage { content: TicketItem[]; totalElements: number; totalPages: number }

export default function MyTicketsPage() {
  const auth = useAuth();
  return <div className="min-h-screen flex flex-col">
    <Navbar />
    <main className="page-shell max-w-5xl! flex-1 py-10 sm:py-14 space-y-7">
      <div className="flex items-end justify-between gap-4 border-b pb-7"><div><p className="eyebrow mb-3">Bộ sưu tập trải nghiệm</p>
      <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">Vé của tôi</h1><p className="mt-3 text-sm text-muted-foreground">Mọi lịch hẹn đáng mong chờ, ở cùng một nơi.</p></div><Ticket className="hidden size-12 text-primary/40 sm:block" /></div>
      {auth.isLoading ? <p role="status">Đang kiểm tra phiên đăng nhập…</p>
        : auth.user ? <TicketsList key={auth.user.email} />
          : <p>Vui lòng <Link className="text-primary underline" href="/login?next=%2Fmy-tickets">đăng nhập</Link> để xem vé.</p>}
    </main>
    <Footer />
  </div>;
}

function TicketsList() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const query = `?page=${page}&size=10&sort=id,desc${status ? `&status=${status}` : ""}`;
  const [result, setResult] = useState<{ query: string; data: TicketPage | null; error: string | null }>({
    query: "", data: null, error: null,
  });
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const loading = result.query !== query;
  const data = loading ? null : result.data;

  useEffect(() => {
    let disposed = false;
    api.get<TicketPage>("/tickets/my" + query).then(data => {
      if (!disposed) setResult({ query, data, error: null });
    }).catch(error => {
      if (!disposed) setResult({ query, data: null,
        error: error instanceof Error ? error.message : "Không tải được danh sách vé." });
    });
    return () => { disposed = true; };
  }, [query]);

  const openDetail = async (code: string) => {
    setActionError(null);
    try { setDetail(await api.get<TicketDetail>(`/tickets/${encodeURIComponent(code)}`)); }
    catch (error) { setActionError(error instanceof ApiError ? error.message : "Không tải được chi tiết vé."); }
  };
  const download = async (code: string) => {
    setActionError(null);
    setDownloading(code);
    try { await downloadTicketPdf(code); }
    catch (error) { setActionError(error instanceof ApiError ? error.message : "Tải PDF thất bại."); }
    finally { setDownloading(null); }
  };
  const selectPage = (next: number) => { setPage(next); setDetail(null); setActionError(null); };

  return <>
    <label className="flex flex-wrap items-center gap-3 text-sm font-medium">Lọc trạng thái:
      <select aria-label="Lọc trạng thái vé" className="min-h-11 rounded-xl border bg-card px-4 py-2" value={status}
        onChange={event => { setStatus(event.target.value); selectPage(0); }}>
        <option value="">Tất cả</option>
        <option value="VALID">Còn hiệu lực</option>
        <option value="USED">Đã sử dụng</option>
        <option value="EXPIRED">Đã hết hạn</option>
        <option value="CANCELLED">Đã hủy</option>
      </select>
    </label>
    {loading && <p role="status">Đang tải vé…</p>}
    {(actionError || (!loading && result.error)) && <p role="alert" className="text-destructive">{actionError || result.error}</p>}
    {data && <p className="text-sm text-muted-foreground">{data.totalElements} vé</p>}
    {data?.content.length === 0 && <div className="surface-panel p-10 text-center"><Ticket className="mx-auto mb-4 size-10 text-primary/50" /><p>Chưa có vé nào.</p><Link href="/events" className="mt-4 inline-block text-sm font-semibold text-primary">Khám phá sự kiện tiếp theo →</Link></div>}
    <ul className="grid gap-4">
      {data?.content.map(ticket => <li key={ticket.code} className="surface-panel grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-6">
        <div className="space-y-3"><div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{ticket.ticketType}</span><span className="text-xs text-muted-foreground">{ticket.status}</span></div>
        <strong className="block text-lg font-semibold tracking-tight">{ticket.eventTitle}</strong>
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays className="size-4 shrink-0" />{new Date(ticket.eventTime).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</p>
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><MapPin className="size-4 shrink-0" />{ticket.venue}</p></div>
        <div className="flex flex-wrap gap-2 border-t border-dashed pt-4 sm:flex-col sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          <Button variant="outline" onClick={() => void openDetail(ticket.code)}><QrCode className="size-4" />Xem QR</Button>
          <Button onClick={() => void download(ticket.code)} disabled={downloading === ticket.code}>
            <Download className="size-4" />{downloading === ticket.code ? "Đang tải…" : "Tải PDF"}
          </Button>
        </div>
      </li>)}
    </ul>
    {data && data.totalPages > 0 && <nav aria-label="Phân trang vé" className="flex items-center gap-3">
      <Button variant="outline" disabled={page === 0 || loading} onClick={() => selectPage(page - 1)}>Trang trước</Button>
      <span>Trang {page + 1} / {data.totalPages}</span>
      <Button variant="outline" disabled={page + 1 >= data.totalPages || loading} onClick={() => selectPage(page + 1)}>Trang sau</Button>
    </nav>}
    {detail && <section className="surface-panel mx-auto max-w-md p-6 space-y-5 text-center" aria-label="Chi tiết vé">
      <h2 className="text-xl font-semibold">Chi tiết vé</h2>
      <p>{detail.eventTitle} · {detail.ticketType} · {detail.status}</p>
      <div className="mx-auto w-fit rounded-2xl border bg-white p-5"><QRCodeSVG value={detail.qrContent} size={220} /></div>
      <code className="block break-all">{detail.code}</code>
      <div className="flex justify-center gap-2">
        <Button onClick={() => void download(detail.code)} disabled={downloading === detail.code}>Tải PDF</Button>
        <Button variant="outline" onClick={() => setDetail(null)}>Đóng</Button>
      </div>
    </section>}
  </>;
}
