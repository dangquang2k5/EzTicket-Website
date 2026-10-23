"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import { ApiError, api, downloadTicketPdf, type TicketDetail, type TicketItem } from "@/lib/api";

interface TicketPage { content: TicketItem[]; totalElements: number; totalPages: number }

export default function MyTicketsPage() {
  const auth = useAuth();
  return <div className="min-h-screen flex flex-col">
    <Navbar />
    <main className="container mx-auto max-w-3xl flex-1 px-4 py-8 space-y-5">
      <h1 className="text-2xl font-bold">Vé của tôi</h1>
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
    <label className="flex items-center gap-3">Lọc trạng thái:
      <select aria-label="Lọc trạng thái vé" className="rounded border bg-background p-2" value={status}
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
    {data && <p>{data.totalElements} vé</p>}
    {data?.content.length === 0 && <p>Chưa có vé nào.</p>}
    <ul className="space-y-3">
      {data?.content.map(ticket => <li key={ticket.code} className="rounded-xl border p-4 space-y-2">
        <strong>{ticket.eventTitle}</strong>
        <p>{ticket.ticketType} · {ticket.status}</p>
        <p>{new Date(ticket.eventTime).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} · {ticket.venue}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void openDetail(ticket.code)}>Xem QR</Button>
          <Button onClick={() => void download(ticket.code)} disabled={downloading === ticket.code}>
            {downloading === ticket.code ? "Đang tải…" : "Tải PDF"}
          </Button>
        </div>
      </li>)}
    </ul>
    {data && data.totalPages > 0 && <nav aria-label="Phân trang vé" className="flex items-center gap-3">
      <Button variant="outline" disabled={page === 0 || loading} onClick={() => selectPage(page - 1)}>Trang trước</Button>
      <span>Trang {page + 1} / {data.totalPages}</span>
      <Button variant="outline" disabled={page + 1 >= data.totalPages || loading} onClick={() => selectPage(page + 1)}>Trang sau</Button>
    </nav>}
    {detail && <section className="rounded-xl border p-4 space-y-3" aria-label="Chi tiết vé">
      <h2 className="font-semibold">Chi tiết vé</h2>
      <p>{detail.eventTitle} · {detail.ticketType} · {detail.status}</p>
      <QRCodeSVG value={detail.qrContent} size={220} />
      <code className="block break-all">{detail.code}</code>
      <div className="flex gap-2">
        <Button onClick={() => void download(detail.code)} disabled={downloading === detail.code}>Tải PDF</Button>
        <Button variant="outline" onClick={() => setDetail(null)}>Đóng</Button>
      </div>
    </section>}
  </>;
}
