"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { useAuth } from "@/context/auth-context";
import { api } from "@/lib/api";

interface PaymentStatus { orderCode: string; orderStatus: string; paymentStatus: string | null; message: string }

export default function PaymentResultClient() {
  const params = useSearchParams();
  const orderId = Number(params.get("order"));
  const auth = useAuth();
  const owner = auth.user?.email;
  const key = owner + ":" + orderId;
  const [result, setResult] = useState<{ key: string; data: PaymentStatus | null; error: string | null }>({
    key: "", data: null, error: null,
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
        complete = ["PAID", "EXPIRED", "CANCELLED"].includes(data.orderStatus)
          || ["FAILED", "REVIEW_REQUIRED"].includes(data.paymentStatus ?? "");
      } catch (error) {
        if (!disposed) setResult({ key, data: null, error: error instanceof Error ? error.message : "Không tải được trạng thái đơn." });
      } finally { running = false; }
    };
    void check();
    const interval = window.setInterval(() => { void check(); }, 3000);
    return () => { disposed = true; clearInterval(interval); };
  }, [key, orderId, owner, validOrder]);
  const data = result.key === key ? result.data : null;
  const paid = data?.orderStatus === "PAID" && data.paymentStatus === "SUCCEEDED";
  const ended = data && ["CANCELLED", "EXPIRED"].includes(data.orderStatus);
  return <div className="min-h-screen flex flex-col">
    <Navbar />
    <main className="page-shell max-w-2xl! flex-1 py-14 sm:py-20 space-y-6">
      <p className="eyebrow">Đơn đặt vé của bạn</p>
      <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">Kết quả thanh toán</h1>
      <div className="surface-panel p-6 sm:p-8 space-y-5">
      {!validOrder ? <p role="alert">Mã đơn hàng không hợp lệ.</p>
        : auth.isLoading ? <p role="status">Đang kiểm tra phiên đăng nhập…</p>
          : !owner ? <p>Vui lòng <Link className="underline text-primary"
            href={"/login?next=" + encodeURIComponent("/payments/result?order=" + orderId)}>đăng nhập</Link> để kiểm tra đơn hàng.</p>
            : paid ? <><h2 className="text-xl text-emerald-600">Thanh toán thành công</h2><p>Đơn {data.orderCode} đã được phát hành vé.</p></>
              : data?.paymentStatus === "REVIEW_REQUIRED" ? <p role="alert">{data.message}</p>
                : ended || data?.paymentStatus === "FAILED" ? <p role="alert">Đơn đã kết thúc hoặc thanh toán không thành công. {data?.message}</p>
                  : result.key === key && result.error ? <p role="alert">{result.error}</p>
                    : <p role="status">Đang chờ xác nhận thanh toán từ VNPay…</p>}
      <div className="flex flex-wrap gap-4 border-t pt-5 text-sm font-medium">
        {owner && <Link className="text-primary underline" href="/my-tickets">Xem vé của tôi</Link>}
        <Link className="underline" href="/events">Về danh sách sự kiện</Link>
      </div>
      </div>
    </main>
    <Footer />
  </div>;
}
