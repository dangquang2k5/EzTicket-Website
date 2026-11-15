"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { useAuth } from "@/context/auth-context";
import { api } from "@/lib/api";
import { CheckCircle2, XCircle, Clock } from "lucide-react";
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
  const key = owner + ":" + orderId;
  const [result, setResult] = useState<{ key: string; data: PaymentStatus | null; error: string | null }>({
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

    const check = async () => {
      if (disposed || running || complete) return;
      running = true;
      try {
        const data = await api.get<PaymentStatus>("/payments/orders/" + orderId);
        if (!disposed) setResult({ key, data, error: null });
        complete =
          ["PAID", "EXPIRED", "CANCELLED"].includes(data.orderStatus) ||
          ["FAILED", "REVIEW_REQUIRED"].includes(data.paymentStatus ?? "");
      } catch (error) {
        if (!disposed)
          setResult({
            key,
            data: null,
            error: error instanceof Error ? error.message : "Không tải được trạng thái đơn.",
          });
      } finally {
        running = false;
      }
    };

    void check();
    const interval = window.setInterval(() => {
      void check();
    }, 2000);

    return () => {
      disposed = true;
      clearInterval(interval);
    };
  }, [key, orderId, owner, validOrder]);

  const data = result.key === key ? result.data : null;
  const paid = data?.orderStatus === "PAID" && data.paymentStatus === "SUCCEEDED";
  const failed = data?.paymentStatus === "FAILED" || data?.orderStatus === "CANCELLED";
  const expired = data?.orderStatus === "EXPIRED";

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="container mx-auto max-w-2xl flex-1 px-4 py-10 space-y-6">
        {/* Breadcrumb */}
        <nav className="text-xs text-slate-500 flex items-center gap-1.5">
          <Link href="/">Trang chủ</Link>
          <span>&gt;</span>
          <Link href="/orders">Đơn hàng</Link>
          <span>&gt;</span>
          <span className="font-semibold text-slate-900 dark:text-white">Kết quả thanh toán</span>
        </nav>

        {!validOrder ? (
          <div className="bg-white dark:bg-[#132220] rounded-xl border p-8 text-center space-y-3">
            <p role="alert" className="text-rose-600 font-semibold text-sm">
              Mã đơn hàng không hợp lệ.
            </p>
            <Link href="/events" className="text-xs text-[#0F766E] underline font-medium">
              Về danh sách sự kiện
            </Link>
          </div>
        ) : auth.isLoading ? (
          <div className="bg-white dark:bg-[#132220] rounded-xl border p-8 text-center" role="status">
            <p className="text-xs text-slate-500">Đang kiểm tra phiên đăng nhập…</p>
          </div>
        ) : !owner ? (
          <div className="bg-white dark:bg-[#132220] rounded-xl border p-8 text-center space-y-3">
            <p className="text-sm font-medium">
              Vui lòng{" "}
              <Link className="underline text-[#0F766E] font-bold" href={"/login?next=" + encodeURIComponent("/payments/result?order=" + orderId)}>
                đăng nhập
              </Link>{" "}
              để kiểm tra đơn hàng.
            </p>
          </div>
        ) : paid ? (
          /* Screenshot 20: Thanh toán thành công */
          <div className="bg-white dark:bg-[#132220] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 space-y-6 shadow-xs text-center">
            <div className="flex justify-center">
              <div className="h-14 w-14 rounded-full bg-[#D1FAE5] text-[#065F46] flex items-center justify-center">
                <CheckCircle2 className="h-8 w-8" />
              </div>
            </div>

            <div className="space-y-1">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#D1FAE5] text-[#065F46]">
                Đã thanh toán
              </span>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Thanh toán thành công
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                EzTicket đã xác nhận thanh toán đơn {data.orderCode}. Vé điện tử được gửi đến {owner}.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href="/my-tickets"
                className="h-10 px-6 inline-flex items-center justify-center text-xs font-semibold bg-[#0F766E] hover:bg-[#115E59] text-white rounded-md shadow-xs"
              >
                Xem vé của tôi
              </Link>
              <Link
                href="/orders"
                className="h-10 px-5 inline-flex items-center justify-center text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50"
              >
                Xem đơn hàng
              </Link>
            </div>
          </div>
        ) : failed ? (
          /* Screenshot 21: Thanh toán thất bại */
          <div className="bg-white dark:bg-[#132220] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 space-y-6 shadow-xs text-center">
            <div className="flex justify-center">
              <div className="h-14 w-14 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                <XCircle className="h-8 w-8" />
              </div>
            </div>

            <div className="space-y-1">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                Chưa xác nhận thanh toán
              </span>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Thanh toán thất bại
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chúng tôi chưa nhận được xác nhận từ đơn vị thanh toán. {data?.message}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href={`/booking/event?order=${orderId}`}
                className="h-10 px-6 inline-flex items-center justify-center text-xs font-semibold bg-[#0F766E] text-white rounded-md hover:bg-[#115E59]"
              >
                Thử lại thanh toán
              </Link>
              <Link
                href="/events"
                className="h-10 px-5 inline-flex items-center justify-center text-xs font-medium border rounded-md hover:bg-slate-50"
              >
                Đổi phương thức
              </Link>
            </div>
          </div>
        ) : expired ? (
          /* Screenshot 23: Hết hạn giữ chỗ */
          <div className="bg-white dark:bg-[#132220] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 space-y-6 shadow-xs text-center">
            <div className="space-y-1">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200 text-slate-700">
                Hết hạn
              </span>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Hết hạn giữ chỗ
              </h1>
              <p className="text-xs text-slate-500">
                Thời gian giữ chỗ đã kết thúc. Vé được trả lại kho; đơn này không thể tiếp tục thanh toán.
              </p>
            </div>

            <div className="pt-2">
              <Link
                href="/events"
                className="h-10 px-6 inline-flex items-center justify-center text-xs font-semibold bg-[#0F766E] text-white rounded-md hover:bg-[#115E59]"
              >
                Chọn vé lại
              </Link>
            </div>
          </div>
        ) : (
          /* Screenshot 22: Đang xác nhận thanh toán (Waiting status role for Playwright test) */
          <div className="bg-white dark:bg-[#132220] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 space-y-6 shadow-xs text-center">
            <div className="flex justify-center">
              <div className="h-14 w-14 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center animate-pulse">
                <Clock className="h-8 w-8" />
              </div>
            </div>

            <div className="space-y-1">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E]">
                Đang xác nhận
              </span>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Đang xác nhận thanh toán
              </h1>
              <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
                Đang chờ xác nhận thanh toán từ hệ thống…
              </p>
            </div>

            <div className="flex justify-center gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.location.reload()}
                className="text-xs h-9"
              >
                Kiểm tra trạng thái
              </Button>
              <Link
                href="/my-tickets"
                className="text-xs h-9 px-4 inline-flex items-center justify-center text-[#0F766E] underline font-medium"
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
