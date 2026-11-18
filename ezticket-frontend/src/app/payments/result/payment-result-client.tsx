"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { useAuth } from "@/context/auth-context";
import { api, ApiError } from "@/lib/api";
import { CheckCircle2, XCircle, Clock, Ticket, ShoppingBag, AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PaymentStatus {
  orderCode: string;
  orderStatus: string;
  paymentStatus: string | null;
  totalAmount?: number;
  message: string;
}

export default function PaymentResultClient() {
  const params = useSearchParams();
  const orderId = Number(params.get("order"));
  const auth = useAuth();
  const owner = auth.user?.email;
  const [retryCount, setRetryCount] = useState(0);
  const key = `${owner}:${orderId}:${retryCount}`;
  const [result, setResult] = useState<{
    key: string;
    data: PaymentStatus | null;
    error: string | null;
  }>({
    key: "",
    data: null,
    error: null,
  });

  const validOrder = Number.isSafeInteger(orderId) && orderId > 0;

  useEffect(() => {
    if (!owner || !validOrder) return;
    let disposed = false;
    let running = false;
    let complete = false;
    let consecutiveErrors = 0;

    const check = async () => {
      if (disposed || running || complete) return;
      running = true;
      try {
        const data = await api.get<PaymentStatus>("/payments/orders/" + orderId);
        consecutiveErrors = 0;
        if (!disposed) setResult({ key, data, error: null });
        complete =
          ["PAID", "EXPIRED", "CANCELLED"].includes(data.orderStatus) ||
          ["FAILED", "REVIEW_REQUIRED"].includes(data.paymentStatus ?? "");
      } catch (error) {
        consecutiveErrors += 1;
        const fatalHttp =
          error instanceof ApiError && [400, 401, 403, 404].includes(error.status);
        if (fatalHttp || consecutiveErrors >= 3) {
          complete = true;
        }
        if (!disposed && complete) {
          setResult({
            key,
            data: null,
            error: error instanceof Error ? error.message : "Không tải được trạng thái đơn hàng.",
          });
        }
      } finally {
        running = false;
      }
    };

    void check();
    const interval = window.setInterval(() => {
      if (complete) {
        clearInterval(interval);
        return;
      }
      void check();
    }, 2000);

    return () => {
      disposed = true;
      clearInterval(interval);
    };
  }, [key, orderId, owner, validOrder]);

  const data = result.key === key ? result.data : null;
  const errorMessage = result.key === key ? result.error : null;
  const paid = data?.orderStatus === "PAID" && data.paymentStatus === "SUCCEEDED";
  const reviewRequired = data?.paymentStatus === "REVIEW_REQUIRED";
  const failed = data?.paymentStatus === "FAILED" || data?.orderStatus === "CANCELLED";
  const expired = !reviewRequired && data?.orderStatus === "EXPIRED";

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="container mx-auto max-w-2xl flex-1 px-4 py-10 space-y-6">
        {/* Breadcrumb */}
        <nav className="text-xs text-slate-500 flex items-center gap-1.5">
          <Link href="/" className="hover:text-[#0F766E]">
            Trang chủ
          </Link>
          <span>/</span>
          <Link href="/orders" className="hover:text-[#0F766E]">
            Đơn hàng
          </Link>
          <span>/</span>
          <span className="font-semibold text-slate-900 dark:text-white">Kết quả giao dịch</span>
        </nav>

        {!validOrder ? (
          <div className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-8 text-center space-y-3 shadow-xs">
            <p role="alert" className="text-rose-600 font-semibold text-sm">
              Mã đơn hàng không hợp lệ.
            </p>
            <Link href="/events" className="text-xs text-[#0F766E] underline font-semibold">
              Về danh sách sự kiện
            </Link>
          </div>
        ) : auth.isLoading ? (
          <div
            className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-8 text-center"
            role="status"
          >
            <p className="text-xs text-slate-500">Đang kiểm tra phiên đăng nhập…</p>
          </div>
        ) : !owner ? (
          <div className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-8 text-center space-y-3 shadow-xs">
            <p className="text-sm font-medium">
              Vui lòng{" "}
              <Link
                className="underline text-[#0F766E] font-bold"
                href={"/login?next=" + encodeURIComponent("/payments/result?order=" + orderId)}
              >
                đăng nhập
              </Link>{" "}
              để kiểm tra trạng thái đơn đặt vé.
            </p>
          </div>
        ) : errorMessage && !data ? (
          <div className="bg-white dark:bg-[#132220] rounded-3xl border border-border p-8 space-y-5 shadow-xs text-center">
            <div className="flex justify-center">
              <div className="h-14 w-14 rounded-2xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center">
                <XCircle className="h-8 w-8" />
              </div>
            </div>
            <div className="space-y-1.5">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                Không thể tra cứu giao dịch
              </span>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Không tải được trạng thái đơn hàng
              </h1>
              <p role="alert" className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {errorMessage}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRetryCount((c) => c + 1)}
                className="h-10 px-5 text-xs font-semibold rounded-xl gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Thử kiểm tra lại
              </Button>
              <Link
                href="/orders"
                className="h-10 px-6 inline-flex items-center justify-center text-xs font-bold bg-[#0F766E] text-white rounded-xl hover:bg-[#115E59]"
              >
                Về trang đơn hàng
              </Link>
            </div>
          </div>
        ) : paid ? (
          <div className="bg-white dark:bg-[#132220] rounded-3xl border border-border overflow-hidden shadow-md text-center">
            <div className="bg-gradient-to-r from-[#0F766E] to-[#134E4A] p-7 text-white space-y-3">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-white/15 flex items-center justify-center border border-white/25">
                <CheckCircle2 className="h-8 w-8 text-amber-300" />
              </div>
              <span className="inline-block px-3 py-0.5 rounded-full text-[11px] font-bold bg-[#D1FAE5] text-[#065F46]">
                Đã thanh toán
              </span>
              <h1 className="text-2xl font-extrabold">Thanh toán thành công</h1>
            </div>

            <div className="p-7 space-y-5">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                EzTicket đã xác nhận thanh toán đơn{" "}
                <strong className="font-mono text-slate-900 dark:text-white">{data.orderCode}</strong>
                . Vé điện tử QR đã sẵn sàng trong tài khoản <strong>{owner}</strong>.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                <Link
                  href="/my-tickets"
                  className="w-full sm:w-auto h-10 px-6 inline-flex items-center justify-center gap-2 text-xs font-bold bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl shadow-xs"
                >
                  <Ticket className="h-4 w-4 text-amber-300" />
                  Xem vé của tôi
                </Link>
                <Link
                  href="/orders"
                  className="w-full sm:w-auto h-10 px-5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-border rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  Xem đơn hàng
                </Link>
              </div>
            </div>
          </div>
        ) : reviewRequired ? (
          <div className="bg-white dark:bg-[#132220] rounded-3xl border border-border p-8 space-y-5 shadow-xs text-center">
            <div className="flex justify-center">
              <div className="h-14 w-14 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center">
                <AlertTriangle className="h-8 w-8" />
              </div>
            </div>
            <div className="space-y-1.5">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                Chờ đối soát / Hoàn tiền
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Giao dịch phát sinh sau hạn giữ chỗ
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {data?.message ||
                  "Đơn hàng đã hết thời gian giữ chỗ trước khi thanh toán hoàn tất. Bộ phận CSKH EzTicket sẽ đối soát và hỗ trợ hoàn tiền cho bạn."}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href="/orders"
                className="h-10 px-6 inline-flex items-center justify-center text-xs font-bold bg-[#0F766E] text-white rounded-xl hover:bg-[#115E59]"
              >
                Xem chi tiết đơn hàng
              </Link>
              <Link
                href="/events"
                className="h-10 px-5 inline-flex items-center justify-center text-xs font-semibold border border-border rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Đặt đơn mới
              </Link>
            </div>
          </div>
        ) : failed ? (
          <div className="bg-white dark:bg-[#132220] rounded-3xl border border-border p-8 space-y-5 shadow-xs text-center">
            <div className="flex justify-center">
              <div className="h-14 w-14 rounded-2xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center">
                <XCircle className="h-8 w-8" />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                Chưa hoàn tất giao dịch
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Thanh toán thất bại hoặc đã hủy
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Hệ thống chưa ghi nhận được thanh toán thành công cho đơn này. {data?.message}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href="/orders"
                className="h-10 px-6 inline-flex items-center justify-center text-xs font-bold bg-[#0F766E] text-white rounded-xl hover:bg-[#115E59]"
              >
                Kiểm tra đơn hàng của tôi
              </Link>
              <Link
                href="/events"
                className="h-10 px-5 inline-flex items-center justify-center text-xs font-semibold border border-border rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Khám phá sự kiện khác
              </Link>
            </div>
          </div>
        ) : expired ? (
          <div className="bg-white dark:bg-[#132220] rounded-3xl border border-border p-8 space-y-5 shadow-xs text-center">
            <div className="flex justify-center">
              <div className="h-14 w-14 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center">
                <AlertTriangle className="h-8 w-8" />
              </div>
            </div>
            <div className="space-y-1.5">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200 text-slate-700">
                Hết thời gian giữ vé
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Hết hạn giữ chỗ 10 phút
              </h1>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Thời gian giữ chỗ đã kết thúc và ghế được hoàn trả lại kho. Vui lòng tạo đơn đặt vé mới.
              </p>
            </div>

            <div className="pt-2">
              <Link
                href="/events"
                className="h-10 px-6 inline-flex items-center justify-center text-xs font-bold bg-[#0F766E] text-white rounded-xl hover:bg-[#115E59]"
              >
                Chọn vé lại
              </Link>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#132220] rounded-3xl border border-border p-8 space-y-6 shadow-xs text-center">
            <div className="flex justify-center">
              <div className="h-14 w-14 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center animate-pulse">
                <Clock className="h-8 w-8" />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E]">
                Đang đối soát tự động
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Đang xác nhận thanh toán
              </h1>
              <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
                {data?.message || "Đang chờ xác nhận thanh toán từ hệ thống…"}
              </p>
            </div>

            <div className="flex justify-center gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRetryCount((c) => c + 1)}
                className="text-xs h-9 rounded-xl"
              >
                Làm mới trạng thái
              </Button>
              <Link
                href="/my-tickets"
                className="text-xs h-9 px-4 inline-flex items-center justify-center text-[#0F766E] dark:text-teal-400 underline font-semibold"
              >
                Xem vé của tôi
              </Link>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
