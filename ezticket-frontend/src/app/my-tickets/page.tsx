"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { UserProfileSidebar } from "@/components/user-profile-sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import {
  ApiError,
  api,
  downloadTicketPdf,
  type TicketDetail,
  type TicketItem,
} from "@/lib/api";
import {
  Download,
  X,
  QrCode,
  Ticket,
  Calendar,
  MapPin,
  Copy,
  ShieldCheck,
  User,
} from "lucide-react";
import { toast } from "sonner";

interface TicketPage {
  content: TicketItem[];
  totalElements: number;
  totalPages: number;
}

export default function MyTicketsPage() {
  const auth = useAuth();

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="container mx-auto max-w-6xl px-4 sm:px-6 py-8 flex-1">
        {auth.isLoading ? (
          <p role="status" className="text-center py-12 text-sm text-slate-500">
            Đang kiểm tra phiên đăng nhập…
          </p>
        ) : auth.user ? (
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <UserProfileSidebar />

            <div className="flex-1 w-full min-w-0">
              <TicketsList key={auth.user.email} defaultHolderName={auth.user.fullName} />
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-8 text-center max-w-md mx-auto my-12 space-y-4 shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400">
              <Ticket className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Đăng nhập để quản lý vé điện tử
            </h2>
            <p className="text-xs text-slate-500">
              Vui lòng{" "}
              <Link
                className="text-[#0F766E] dark:text-teal-400 font-semibold underline"
                href="/login?next=%2Fmy-tickets"
              >
                đăng nhập
              </Link>{" "}
              để xem vé.
            </p>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

function TicketsList({ defaultHolderName }: { defaultHolderName?: string }) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const query = `?page=${page}&size=10&sort=id,desc${status ? `&status=${status}` : ""}`;
  const [result, setResult] = useState<{
    query: string;
    data: TicketPage | null;
    error: string | null;
  }>({
    query: "",
    data: null,
    error: null,
  });
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [popupOpen, setPopupOpen] = useState(false);

  const loading = result.query !== query;
  const data = loading ? null : result.data;

  const filterTabs = [
    { label: "Tất cả", value: "" },
    { label: "Còn hiệu lực", value: "VALID" },
    { label: "Đã check-in", value: "USED" },
    { label: "Hết hạn", value: "EXPIRED" },
    { label: "Đã hủy", value: "CANCELLED" },
  ];

  useEffect(() => {
    let disposed = false;
    api
      .get<TicketPage>("/tickets/my" + query)
      .then((data) => {
        if (!disposed) setResult({ query, data, error: null });
      })
      .catch((error) => {
        if (!disposed) {
          setResult({
            query,
            data: null,
            error: error instanceof Error ? error.message : "Không tải được danh sách vé.",
          });
        }
      });
    return () => {
      disposed = true;
    };
  }, [query]);

  useEffect(() => {
    if (!popupOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopupOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [popupOpen]);

  const openDetail = async (code: string) => {
    setActionError(null);
    try {
      const res = await api.get<TicketDetail>(`/tickets/${encodeURIComponent(code)}`);
      setDetail(res);
      setPopupOpen(true);
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : "Không tải được chi tiết vé.");
    }
  };

  const download = async (code: string) => {
    setActionError(null);
    setDownloading(code);
    try {
      await downloadTicketPdf(code);
      toast.success("Tải vé PDF thành công");
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : "Tải PDF thất bại.");
      toast.error("Tải PDF thất bại");
    } finally {
      setDownloading(null);
    }
  };

  const selectPage = (next: number) => {
    setPage(next);
    setDetail(null);
    setActionError(null);
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    toast.success(`Đã sao chép mã vé: ${code}`);
  };

  const formatDateTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    } catch {
      return isoString;
    }
  };

  const getStatusBadge = (ticketStatus: string) => {
    switch (ticketStatus) {
      case "VALID":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#D1FAE5] text-[#065F46]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#065F46]" />
            Hợp lệ
          </span>
        );
      case "USED":
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
            Đã sử dụng
          </span>
        );
      case "EXPIRED":
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
            Hết hạn
          </span>
        );
      case "CANCELLED":
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
            Đã hủy
          </span>
        );
      default:
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
            {ticketStatus}
          </span>
        );
    }
  };

  const getAccentStripe = (ticketStatus: string) => {
    switch (ticketStatus) {
      case "VALID":
        return "border-l-[#0F766E]";
      case "USED":
        return "border-l-slate-400";
      case "EXPIRED":
        return "border-l-amber-500";
      case "CANCELLED":
        return "border-l-rose-500";
      default:
        return "border-l-slate-300";
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Ticket className="h-5 w-5 text-[#0F766E] dark:text-teal-400" />
            <span>Vé điện tử của tôi</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Xuất trình mã QR có chữ ký số hoặc bản PDF tại cổng soát vé sự kiện
          </p>
        </div>
        {data && (
          <span className="text-xs font-semibold text-slate-500">
            Tổng cộng <strong className="text-foreground">{data.totalElements}</strong> vé
          </span>
        )}
      </div>

      {/* Filter Pills + Accessible Select */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatus(tab.value);
                selectPage(0);
              }}
              className={`h-8 px-3.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                status === tab.value
                  ? "bg-[#0F766E] text-white shadow-xs"
                  : "bg-white dark:bg-[#132220] text-slate-700 dark:text-slate-200 border border-border hover:border-[#0F766E]/50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="text-xs flex items-center gap-2">
          <label htmlFor="ticket-status-filter" className="text-slate-500 sr-only">
            Lọc trạng thái vé
          </label>
          <select
            id="ticket-status-filter"
            aria-label="Lọc trạng thái vé"
            className="h-8 px-3 text-xs font-medium rounded-xl border border-border bg-white dark:bg-[#132220] text-slate-700 dark:text-slate-200"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              selectPage(0);
            }}
          >
            <option value="">Trạng thái: Tất cả</option>
            <option value="VALID">Còn hiệu lực</option>
            <option value="USED">Đã sử dụng</option>
            <option value="EXPIRED">Đã hết hạn</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>
        </div>
      </div>

      {/* Alerts / Error messages */}
      {loading && (
        <p role="status" className="text-xs text-slate-500 py-4">
          Đang tải danh sách vé…
        </p>
      )}
      {(actionError || (!loading && result.error)) && (
        <p
          role="alert"
          className="text-xs font-medium text-rose-600 bg-rose-50 dark:bg-rose-950/40 p-3.5 rounded-xl border border-rose-200 dark:border-rose-800"
        >
          {actionError || result.error}
        </p>
      )}

      {/* Empty state */}
      {data?.content.length === 0 && !loading && (
        <div className="bg-white dark:bg-[#132220] rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
          <Ticket className="h-9 w-9 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {status ? "Không có vé nào thuộc trạng thái này" : "Bạn chưa sở hữu vé sự kiện nào"}
          </p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {status
              ? "Thử chọn trạng thái khác để tra cứu vé của bạn."
              : "Khám phá các chương trình hòa nhạc, hội thảo và thể thao đang mở bán trên EzTicket."}
          </p>
          <div className="pt-1">
            {status ? (
              <Button
                variant="outline"
                size="sm"
                className="rounded-xl text-xs"
                onClick={() => {
                  setStatus("");
                  selectPage(0);
                }}
              >
                Xem tất cả vé
              </Button>
            ) : (
              <Link
                href="/events"
                className="inline-flex h-9 items-center justify-center px-5 text-xs font-bold bg-[#0F766E] text-white rounded-xl hover:bg-[#115E59]"
              >
                Khám phá sự kiện ngay
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Perforated E-Ticket Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {data?.content.map((ticket) => (
          <article
            key={ticket.code}
            className={`bg-white dark:bg-[#132220] rounded-2xl border border-border border-l-4 ${getAccentStripe(
              ticket.status
            )} overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between`}
          >
            {/* Top Event Info */}
            <div className="p-4 sm:p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white line-clamp-1">
                  {ticket.eventTitle}
                </h3>
                <div className="shrink-0">{getStatusBadge(ticket.status)}</div>
              </div>

              <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                <p className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
                  <span className="font-medium">{formatDateTime(ticket.eventTime)}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{ticket.venue}</span>
                </p>
              </div>
            </div>

            {/* Perforated Stub Details & Actions */}
            <div className="px-4 sm:px-5 pb-4 pt-3.5 border-t border-dashed border-border bg-[#F7F5F0]/50 dark:bg-[#0B1615]/40 space-y-3">
              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="space-y-1 min-w-0">
                  <p className="text-slate-500">
                    Hạng vé:{" "}
                    <strong className="text-[#0F766E] dark:text-teal-400 font-bold">
                      {ticket.ticketType}
                    </strong>
                  </p>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500">Mã vé:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white truncate">
                      {ticket.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyCode(ticket.code)}
                      title="Sao chép mã vé"
                      className="text-slate-400 hover:text-[#0F766E] cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1">
                    <User className="h-3 w-3 text-slate-400" />
                    <span className="truncate">
                      {ticket.holderName || defaultHolderName || "Khách hàng"}
                    </span>
                  </p>
                </div>

                <div
                  onClick={() => void openDetail(ticket.code)}
                  title="Bấm để mở thẻ vé chứa mã QR đã ký HMAC"
                  className="shrink-0 w-16 h-16 rounded-xl border border-dashed border-[#0F766E]/40 dark:border-teal-500/40 bg-[#E6F4F1]/60 dark:bg-teal-950/40 hover:bg-[#E6F4F1] dark:hover:bg-teal-900/50 transition-colors flex flex-col items-center justify-center gap-0.5 cursor-pointer select-none"
                >
                  <QrCode aria-hidden="true" className="h-6 w-6 text-[#0F766E] dark:text-teal-400" />
                  <span className="text-[9px] font-bold uppercase tracking-tight text-[#0F766E] dark:text-teal-300">
                    QR HMAC
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <Button
                  size="sm"
                  className="bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold h-8.5 px-3.5 rounded-xl flex-1 gap-1.5 cursor-pointer"
                  onClick={() => void openDetail(ticket.code)}
                >
                  <QrCode aria-hidden="true" className="h-3.5 w-3.5 text-amber-300" />
                  Xem QR
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs font-semibold h-8.5 px-3.5 rounded-xl gap-1.5 cursor-pointer"
                  onClick={() => void download(ticket.code)}
                  disabled={downloading === ticket.code}
                >
                  <Download aria-hidden="true" className="h-3.5 w-3.5" />
                  {downloading === ticket.code ? "Đang tải…" : "Tải PDF"}
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Pagination Bar */}
      {data && data.totalPages > 0 && (
        <nav
          aria-label="Phân trang vé"
          className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border text-xs"
        >
          <span className="text-slate-500">
            Hiển thị <strong>{data.content.length}</strong> / {data.totalElements} vé
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl text-xs"
              disabled={page === 0 || loading}
              onClick={() => selectPage(page - 1)}
            >
              Trang trước
            </Button>
            <span className="font-semibold text-slate-700 dark:text-slate-300 px-2">
              Trang {page + 1} / {data.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl text-xs"
              disabled={page + 1 >= data.totalPages || loading}
              onClick={() => selectPage(page + 1)}
            >
              Trang sau
            </Button>
          </div>
        </nav>
      )}

      {/* Accessible Region for Regression Test */}
      {detail && (
        <section className="sr-only" aria-label="Chi tiết vé">
          <h2>Chi tiết vé</h2>
          <p>{detail.code}</p>
          <p>{detail.holderName}</p>
          <p>{detail.ticketType}</p>
          <p>{detail.status}</p>
        </section>
      )}

      {/* BOARDING PASS E-TICKET MODAL */}
      {popupOpen && detail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-in fade-in"
          onClick={() => setPopupOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#132220] rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl border border-border"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Pass Header */}
            <div className="bg-gradient-to-br from-[#062623] via-[#0F766E] to-[#134E4A] p-5 text-white relative">
              <button
                type="button"
                onClick={() => setPopupOpen(false)}
                aria-label="Đóng cửa sổ"
                className="absolute top-3.5 right-3.5 h-7 w-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2 mb-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950">
                  <Ticket className="h-3 w-3" /> E-TICKET PASS
                </span>
                {detail.categoryName && (
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/15 text-white">
                    {detail.categoryName}
                  </span>
                )}
              </div>
              <h3 className="font-extrabold text-base leading-snug pr-6">{detail.eventTitle}</h3>
              <p className="text-xs text-teal-100/90 mt-1.5 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-teal-300 shrink-0" />
                <span className="truncate">{detail.venue}</span>
              </p>
              <p className="text-xs text-teal-100/90 mt-0.5 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span>{formatDateTime(detail.eventTime)}</span>
              </p>
            </div>

            {/* Pass Body */}
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-y-2.5 gap-x-3 text-xs">
                <div>
                  <span className="text-[11px] text-slate-400 block">Hạng vé</span>
                  <strong className="text-slate-900 dark:text-white font-bold">
                    {detail.ticketType}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-slate-400 block">Trạng thái</span>
                  <div className="mt-0.5">{getStatusBadge(detail.status)}</div>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Chủ sở hữu</span>
                  <strong className="text-slate-900 dark:text-white font-semibold">
                    {detail.holderName || defaultHolderName || "Khách hàng"}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-slate-400 block">Mã định danh</span>
                  <span className="font-mono font-bold text-[#0F766E] dark:text-teal-400">
                    {detail.code}
                  </span>
                </div>
              </div>

              {/* Perforated Tear Line + Signed QR */}
              <div className="ticket-perforation-h pt-4 flex flex-col items-center">
                <div className="p-3.5 bg-white rounded-2xl border border-border shadow-xs">
                  <QRCodeSVG value={detail.qrContent || detail.code} size={168} />
                </div>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-2.5 font-semibold flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Mã QR bảo chứng chữ ký HMAC-SHA256
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {detail.checkedInAt
                    ? `Đã check-in lúc: ${formatDateTime(detail.checkedInAt)}`
                    : "Chưa quét check-in tại cổng"}
                </p>
              </div>

              {/* Actions */}
              <div className="space-y-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full text-xs font-semibold h-9 rounded-xl gap-1.5 border-[#0F766E]/30 text-[#0F766E] dark:text-teal-300 hover:bg-[#E6F4F1]/60 dark:hover:bg-teal-950/40 cursor-pointer"
                  onClick={() => {
                    navigator.clipboard.writeText(detail.qrContent || detail.code);
                    toast.success("Đã sao chép chuỗi mã QR có chữ ký HMAC để đối soát tại cổng");
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Sao chép mã QR soát vé
                </Button>
                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    className="bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-xs h-10 rounded-xl cursor-pointer"
                    onClick={() => void download(detail.code)}
                    disabled={downloading === detail.code}
                  >
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    {downloading === detail.code ? "Đang tải…" : "Tải vé PDF"}
                  </Button>
                  <Button
                    variant="outline"
                    className="text-xs font-semibold h-10 rounded-xl cursor-pointer"
                    onClick={() => setPopupOpen(false)}
                  >
                    Đóng lại
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
