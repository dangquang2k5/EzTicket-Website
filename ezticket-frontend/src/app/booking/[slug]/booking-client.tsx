"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Button, buttonVariants } from "@/components/ui/button";
import { CountdownTimer } from "@/components/booking/countdown-timer";
import { InventoryStatus } from "@/components/events/inventory-status";
import { ShowingSelector } from "@/components/events/showing-selector";
import { useAuth } from "@/context/auth-context";
import { usePublicEvent } from "@/hooks/use-public-events";
import { useEventInventory } from "@/hooks/use-event-inventory";
import { api } from "@/lib/api";
import { applyInventory, availableTickets, canSelectTickets, defaultShowing, forShowing, type EventView } from "@/types/events";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Copy, Phone, Mail, CheckCircle2, Zap, QrCode, CreditCard, Wallet } from "lucide-react";

interface Hold {
  orderId: number;
  orderCode: string;
  totalAmount: number;
  serverTime: string;
  expiresAt: string;
}

interface Payment {
  orderStatus: string;
  paymentStatus: string | null;
  totalAmount: number;
  message: string;
}

interface StoredBooking {
  owner: string;
  hold: Hold;
  quantities: Record<number, number>;
  showingId: number;
}

const money = (amount: number) => amount.toLocaleString("vi-VN") + " ₫";

function storedBooking(key: string, owner: string): StoredBooking | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null") as StoredBooking | null;
    return value?.owner === owner && Number.isSafeInteger(value.hold?.orderId)
      && Number.isFinite(Date.parse(value.hold.expiresAt)) ? value : null;
  } catch {
    return null;
  }
}

function saveBooking(key: string, value: StoredBooking | null) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch {
    /* Safe ignore */
  }
}

export default function BookingClient({ slug }: { slug: string }) {
  const catalog = usePublicEvent(slug);
  const params = useSearchParams();
  const auth = useAuth();
  const { snapshot, live, refresh } = useEventInventory(catalog.event?.id);
  const event = catalog.event ? applyInventory(catalog.event, snapshot) : null;

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />
      <main className="container mx-auto max-w-6xl flex-1 px-4 py-8">
        {catalog.loading || auth.isLoading ? (
          <p role="status" className="text-center py-12 text-xs text-slate-500">
            Đang tải phiên đặt vé…
          </p>
        ) : !event ? (
          <div className="bg-white dark:bg-[#132220] rounded-xl border p-8 text-center max-w-md mx-auto space-y-3">
            <p role="alert" className="text-sm font-semibold text-rose-600">
              {catalog.error ?? "Không tìm thấy sự kiện."}
            </p>
            <Link href="/events" className={buttonVariants({ variant: "outline" })}>
              Quay lại danh sách sự kiện
            </Link>
          </div>
        ) : (
          <BookingForm
            key={event.id + ":" + (auth.user?.email ?? "")}
            event={event}
            initialTierId={Number(params.get("tier"))}
            initialItemsParam={params.get("items") ?? ""}
            owner={auth.user?.email ?? ""}
            userFullname={auth.user?.fullName ?? ""}
            userPhone={auth.user?.phone ?? ""}
            initialShowingId={Number(params.get("showing"))}
            live={live}
            refresh={refresh}
          />
        )}
      </main>
      <Footer />
    </div>
  );
}

function BookingForm({
  event: catalog,
  initialTierId,
  initialItemsParam,
  initialShowingId,
  owner,
  userFullname,
  userPhone,
  live,
  refresh,
}: {
  event: EventView;
  initialTierId: number;
  initialItemsParam: string;
  initialShowingId: number;
  owner: string;
  userFullname: string;
  userPhone: string;
  live: boolean;
  refresh: () => Promise<void>;
}) {
  const storageKey = "ezticket_booking_" + catalog.id;
  const [initial] = useState(() => storedBooking(storageKey, owner));
  const [showingId, setShowingId] = useState(() => {
    const restored = initial?.showingId ?? catalog.ticketTypes.find((t) => (initial?.quantities[t.id] ?? 0) > 0)?.showingId;
    return (
      catalog.showings.find((s) => s.id === restored)?.id ??
      catalog.showings.find((s) => s.id === initialShowingId)?.id ??
      catalog.ticketTypes.find((t) => t.id === initialTierId)?.showingId ??
      defaultShowing(catalog)?.id
    );
  });
  const event = forShowing(catalog, showingId);
  const [quantities, setQuantities] = useState<Record<number, number>>(() => {
    if (initial) return initial.quantities;
    if (initialItemsParam) {
      const parsed: Record<number, number> = {};
      for (const pair of initialItemsParam.split(",")) {
        const [idStr, qtyStr] = pair.split(":");
        const tid = Number(idStr);
        const qty = Number(qtyStr);
        const tier = event.ticketTypes.find((t) => t.id === tid);
        if (tier && canSelectTickets(event, tier) && qty > 0) {
          parsed[tid] = Math.min(qty, tier.maxPerOrder, availableTickets(tier));
        }
      }
      if (Object.keys(parsed).length > 0) return parsed;
    }
    const tier = event.ticketTypes.find((tier) => tier.id === initialTierId);
    return tier && canSelectTickets(event, tier) ? { [tier.id]: 1 } : {};
  });

  const [hold, setHold] = useState<Hold | null>(initial?.hold ?? null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const requestRunning = useRef(false);

  // Buyer & ticket holder info state (Screenshot 3)
  const [buyerName, setBuyerName] = useState(userFullname || "Nguyễn Văn An");
  const [buyerEmail, setBuyerEmail] = useState(owner || "an.nguyen@email.com");
  const [buyerPhone, setBuyerPhone] = useState(userPhone || "0912 345 678");
  const [buyerAddress, setBuyerAddress] = useState("12 Phố Huế, Hai Bà Trưng, Hà Nội");
  const [paymentMethod, setPaymentMethod] = useState<"QRPAY" | "WALLET" | "CARD">("QRPAY");

  // Ticket holders state
  const [holderNames, setHolderNames] = useState<Record<number, string>>({
    0: userFullname || "Nguyễn Văn An",
  });

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`Đã sao chép ${label}: ${text}`);
  };

  useEffect(() => {
    if (!hold || !owner) return;
    let disposed = false;
    let checking = false;
    const check = async () => {
      if (checking || disposed) return;
      checking = true;
      try {
        const result = await api.get<Payment>("/payments/orders/" + hold.orderId);
        if (!disposed) {
          setPayment((current) => {
            if (
              current?.orderStatus !== "PAID" &&
              result.orderStatus === "PAID" &&
              result.paymentStatus === "SUCCEEDED"
            ) {
              toast.success("Thanh toán thành công! Vé đã được phát hành.");
              void refresh().catch(() => {});
            }
            return current?.orderStatus === "PAID" && current.paymentStatus === "SUCCEEDED" ? current : result;
          });
        }
      } catch {
        /* Keep reservation visible */
      } finally {
        checking = false;
      }
    };
    const first = window.setTimeout(() => {
      void check();
    }, 0);
    const timer = window.setInterval(() => {
      void check();
    }, 2000);
    return () => {
      disposed = true;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [hold, owner, refresh]);

  const count = Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0);
  const total = event.ticketTypes.reduce(
    (sum, tier) => sum + (quantities[tier.id] ?? 0) * tier.price,
    0
  );
  const selectionValid =
    count > 0 &&
    Object.entries(quantities).every(
      ([id, quantity]) => quantity === 0 || event.ticketTypes.some((tier) => tier.id === Number(id))
    ) &&
    event.ticketTypes.every((tier) => {
      const quantity = quantities[tier.id] ?? 0;
      return (
        quantity === 0 ||
        (canSelectTickets(event, tier) && quantity <= Math.min(tier.maxPerOrder, availableTickets(tier)))
      );
    });

  const paid = payment?.orderStatus === "PAID" && payment.paymentStatus === "SUCCEEDED";
  const needsReview = payment?.paymentStatus === "REVIEW_REQUIRED";
  const released =
    expired ||
    ["CANCELLED", "EXPIRED"].includes(payment?.orderStatus ?? "") ||
    payment?.paymentStatus === "FAILED";
  const holding =
    !!hold && !!payment && payment.orderStatus === "HOLDING" && !released && !needsReview && !paid;

  const createHold = async () => {
    if (!owner) {
      toast.error("Vui lòng đăng nhập trước khi giữ vé.");
      return;
    }
    if (!selectionValid || !showingId || requestRunning.current) return;
    requestRunning.current = true;
    setBusy(true);
    try {
      const result = await api.post<Hold>("/bookings/hold", {
        items: Object.entries(quantities)
          .filter(([, quantity]) => quantity > 0)
          .map(([ticketTypeId, quantity]) => ({ ticketTypeId: Number(ticketTypeId), quantity })),
      });
      setHold(result);
      setPayment({ orderStatus: "HOLDING", paymentStatus: null, totalAmount: result.totalAmount, message: "" });
      setExpired(false);
      saveBooking(storageKey, { owner, hold: result, quantities, showingId });
      toast.success("Đã giữ vé thành công! Vui lòng hoàn tất thanh toán trước khi hết hạn.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể giữ vé.");
    } finally {
      requestRunning.current = false;
      setBusy(false);
      void refresh().catch(() => {});
    }
  };

  const checkout = async () => {
    if (!hold || !holding || requestRunning.current) return;
    requestRunning.current = true;
    setBusy(true);
    try {
      if (hold.totalAmount === 0) {
        const confirmed = await api.post<Payment>("/payments/orders/" + hold.orderId + "/confirm-free");
        setPayment(confirmed);
        toast.success("🎉 Đặt vé miễn phí thành công! Vé đã được phát hành.");
      } else {
        const methodParam = paymentMethod === "QRPAY" ? "VIETQR" : paymentMethod === "WALLET" ? "MOMO" : "CREDIT_CARD";
        const confirmed = await api.post<Payment>(
          `/payments/orders/${hold.orderId}/checkout?method=${encodeURIComponent(methodParam)}`
        );
        setPayment(confirmed);
        toast.success(`🎉 Thanh toán thành công (${money(hold.totalAmount)})! Doanh thu đã được ghi nhận vào hệ thống Admin.`);
      }
      void refresh().catch(() => {});
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể hoàn tất thanh toán.");
    } finally {
      requestRunning.current = false;
      setBusy(false);
    }
  };

  const cancelHold = async () => {
    if (!hold) return;
    try {
      await api.post(`/orders/${hold.orderId}/cancel`, { reason: "Người dùng hủy đơn" });
      toast.info("Đã hủy đơn hàng giữ chỗ.");
      reset();
    } catch {
      reset();
    }
  };

  const reset = () => {
    saveBooking(storageKey, null);
    setHold(null);
    setPayment(null);
    setExpired(false);
    setQuantities({});
    void refresh().catch(() => {});
  };

  return (
    <div className="space-y-6">
      {/* Soft Teal Alert Banner if Holding */}
      {hold && holding && (
        <div className="bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/60 rounded-2xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start sm:items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F766E] text-white font-bold text-xs shrink-0 shadow-xs">
              ✓
            </span>
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-slate-900 dark:text-teal-50 text-sm">
                Chỗ của bạn đang được giữ – Vui lòng hoàn tất thanh toán trước khi hết hạn
              </p>
              <p className="text-slate-600 dark:text-teal-200/80">
                Nếu hết giờ, ghế sẽ được trả về và đơn hàng tự động hủy. Đơn giữ chỗ <span className="font-mono font-semibold text-[#0F766E] dark:text-teal-300">{hold.orderCode}</span>
              </p>
            </div>
          </div>
          <div className="shrink-0">
            <CountdownTimer key={hold.orderId} expiresAt={hold.expiresAt} onExpire={() => setExpired(true)} />
          </div>
        </div>
      )}

      {/* Breadcrumb (Screenshot 3) */}
      <nav className="text-xs text-slate-500 flex items-center gap-1.5">
        <Link href="/" className="hover:text-slate-800">Trang chủ</Link>
        <span>&gt;</span>
        <Link href="/events" className="hover:text-slate-800">Sự kiện</Link>
        <span>&gt;</span>
        <Link href={`/events/${catalog.slug}`} className="hover:text-slate-800">Chọn vé</Link>
        <span>&gt;</span>
        <span className="font-semibold text-slate-900 dark:text-white">Thanh toán</span>
      </nav>

      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {hold ? "Xác nhận & Thanh toán" : "Chọn vé & Giữ chỗ"}
        </h1>
        <InventoryStatus live={live} />
      </div>

      {!owner && (
        <div className="bg-white dark:bg-[#132220] rounded-xl border p-4 text-xs">
          Bạn cần{" "}
          <Link className="text-[#0F766E] font-semibold underline" href={`/login?next=/booking/${catalog.slug}`}>
            đăng nhập
          </Link>{" "}
          để giữ vé.
        </div>
      )}

      {/* SUCCESS STATE (Screenshot 20: Thanh toán thành công) */}
      {paid ? (
        <div className="bg-white dark:bg-[#132220] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 space-y-6 max-w-2xl mx-auto text-center shadow-xs">
          <div className="flex justify-center">
            <div className="h-16 w-16 rounded-full bg-[#D1FAE5] text-[#065F46] flex items-center justify-center">
              <CheckCircle2 className="h-8 w-8" />
            </div>
          </div>
          <div className="space-y-1">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[#D1FAE5] text-[#065F46]">
              Đã thanh toán
            </span>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              {hold?.totalAmount === 0 ? "Đặt vé miễn phí thành công" : "Thanh toán thành công"}
            </h2>
            <p className="text-xs text-slate-500">
              EzTicket đã xác nhận thanh toán đơn {hold?.orderCode}. Vé điện tử được gửi đến {owner}.
            </p>
          </div>

          <div className="border-t border-b border-slate-100 dark:border-slate-800 py-4 text-xs space-y-2 text-left max-w-md mx-auto">
            <p className="font-bold text-sm text-slate-900 dark:text-white">{catalog.title}</p>
            <p className="text-slate-500">{catalog.venue}</p>
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              Tổng tiền: <span className="text-[#0F766E] font-bold">{money(hold?.totalAmount || 0)}</span>
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/my-tickets"
              className="h-10 px-6 inline-flex items-center justify-center text-xs font-semibold bg-[#0F766E] hover:bg-[#115E59] text-white rounded-md shadow-xs"
            >
              Xem vé của tôi
            </Link>
            <Button variant="outline" onClick={reset} className="h-10 text-xs">
              Đặt thêm vé
            </Button>
          </div>
        </div>
      ) : hold && holding ? (
        /* STEPPING CHECKOUT VIEW (Screenshot 3: Xác nhận & Thanh toán) */
        <div className="grid gap-8 lg:grid-cols-[1fr_360px] items-start">
          {/* Main 3-Step Checkout Flow */}
          <div className="space-y-6">
            <ShowingSelector
              showings={catalog.showings}
              selectedId={showingId}
              disabled={!!hold || busy}
              onChange={(id) => {
                setShowingId(id);
                setQuantities({});
              }}
            />
            {/* Step 1: Thông tin người mua */}
            <div className="bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F766E] text-white text-xs font-bold">
                    1
                  </span>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Thông tin người mua
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  Vé điện tử sẽ được gửi đến email này
                </span>
              </div>

              <div className="p-3 bg-[#E6F4F1] dark:bg-teal-950/40 rounded-lg text-xs text-[#0F766E] dark:text-teal-300">
                * Các trường có dấu (*) là bắt buộc. Thông tin phải khớp với CCCD/Hộ chiếu khi vào cổng.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Họ và tên <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="w-full h-9 px-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                  />
                  <p className="text-[10px] text-slate-400">VD: Nguyễn Văn A (đúng chính tả có dấu)</p>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email nhận vé <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    className="w-full h-9 px-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                  />
                  <p className="text-[10px] text-slate-400">Vé QR sẽ được gửi đến địa chỉ này</p>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Số điện thoại <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    className="w-full h-9 px-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                  />
                  <p className="text-[10px] text-slate-400">Dùng để liên hệ khi cần</p>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Địa chỉ (không bắt buộc)
                  </label>
                  <input
                    type="text"
                    value={buyerAddress}
                    onChange={(e) => setBuyerAddress(e.target.value)}
                    className="w-full h-9 px-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                  />
                </div>
              </div>
            </div>

            {/* Step 2: Thông tin chủ vé */}
            <div className="bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F766E] text-white text-xs font-bold">
                    2
                  </span>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Thông tin chủ vé
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  Mỗi vé cần đứng 1 người – tên phải khớp CCCD khi vào cổng
                </span>
              </div>

              <div className="space-y-3">
                {event.ticketTypes
                  .flatMap((tier) =>
                    Array.from({ length: quantities[tier.id] || 0 }, () => tier)
                  )
                  .slice(0, 8)
                  .map((tier, idx) => (
                    <div key={`${tier.id}-${idx}`} className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-[#D1FAE5] text-[#065F46]">
                          {tier.name}
                        </span>
                        <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Vé #{idx + 1} – Tên người sở hữu <span className="text-red-500">*</span>
                        </label>
                      </div>
                      <input
                        type="text"
                        value={holderNames[idx] ?? buyerName}
                        onChange={(e) => setHolderNames((prev) => ({ ...prev, [idx]: e.target.value }))}
                        className="w-full h-9 px-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                      />
                      <p className="text-[10px] text-slate-400">
                        Ghi đúng họ tên như trên CCCD/Hộ chiếu
                      </p>
                    </div>
                  ))}
              </div>
            </div>

            {/* Step 3: Phương thức thanh toán */}
            <div className="bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-xs">
              <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F766E] text-white text-xs font-bold">
                  3
                </span>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Phương thức thanh toán
                </h3>
              </div>

              {/* Payment Tabs Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("QRPAY")}
                  className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                    paymentMethod === "QRPAY"
                      ? "border-[#0F766E] bg-teal-50/50 dark:bg-teal-950/30 ring-1 ring-[#0F766E]"
                      : "border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <QrCode className="h-4 w-4 text-[#0F766E]" />
                      QR Pay (VietQR)
                    </span>
                    {paymentMethod === "QRPAY" && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 font-medium">Đang chọn</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">Quét mã QR app ngân hàng – Napas 247</p>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod("WALLET")}
                  className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                    paymentMethod === "WALLET"
                      ? "border-[#0F766E] bg-teal-50/50 dark:bg-teal-950/30 ring-1 ring-[#0F766E]"
                      : "border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Wallet className="h-4 w-4 text-[#0F766E]" />
                      Ví điện tử
                    </span>
                    {paymentMethod === "WALLET" && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 font-medium">Đang chọn</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">MoMo, ZaloPay, ShopeePay</p>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod("CARD")}
                  className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                    paymentMethod === "CARD"
                      ? "border-[#0F766E] bg-teal-50/50 dark:bg-teal-950/30 ring-1 ring-[#0F766E]"
                      : "border-slate-200 dark:border-slate-800 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <CreditCard className="h-4 w-4 text-[#0F766E]" />
                      Thẻ quốc tế
                    </span>
                    {paymentMethod === "CARD" && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 font-medium">Đang chọn</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">Visa, MasterCard, JCB</p>
                </button>
              </div>

              {/* Details Box based on Payment Method */}
              {paymentMethod === "QRPAY" && (
                <div className="p-5 rounded-xl border border-teal-200 dark:border-teal-800 bg-[#F0FDFA]/50 dark:bg-teal-950/20 space-y-4">
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                      <QrCode className="h-4 w-4 text-[#0F766E]" />
                      Thanh toán chuyển khoản qua VietQR
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Mở ứng dụng ngân hàng bất kỳ để quét mã QR hoặc nhập thông tin chuyển khoản bên dưới.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-6 items-center">
                    {/* Left QR Image */}
                    <div className="flex flex-col items-center justify-center p-3 bg-white dark:bg-slate-900 rounded-xl border border-teal-200 dark:border-teal-800 shadow-xs">
                      <QRCodeSVG
                        value={`00020101021238580010A0000007270128000697041501101019283847565303704540${hold.totalAmount}5802VN62130809${hold.orderCode}6304`}
                        size={145}
                      />
                      <p className="text-[10px] text-slate-500 mt-2 font-mono flex items-center gap-1 font-semibold">
                        VietQR • Napas 247
                      </p>
                    </div>

                    {/* Right Account Information */}
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between items-center py-1.5 border-b border-slate-200/60 dark:border-slate-800">
                        <span className="text-slate-500">Ngân hàng</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">VietinBank (Napas 247)</span>
                      </div>
                      <div className="flex justify-between items-center py-1.5 border-b border-slate-200/60 dark:border-slate-800">
                        <span className="text-slate-500">Số tài khoản</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">1019 2838 4756</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard("101928384756", "Số tài khoản")}
                            className="text-[11px] text-[#0F766E] hover:underline flex items-center gap-0.5 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" /> Sao chép
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-between items-center py-1.5 border-b border-slate-200/60 dark:border-slate-800">
                        <span className="text-slate-500">Chủ tài khoản</span>
                        <span className="font-bold text-slate-900 dark:text-white">CÔNG TY EZTICKET</span>
                      </div>
                      <div className="flex justify-between items-center py-1.5 border-b border-slate-200/60 dark:border-slate-800">
                        <span className="text-slate-500">Số tiền</span>
                        <span className="font-bold text-[#0F766E] text-sm">{money(hold.totalAmount)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1.5">
                        <span className="text-slate-500">Nội dung CK</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#0F766E] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800 px-2 py-0.5 rounded">
                            {hold.orderCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(hold.orderCode, "Nội dung chuyển khoản")}
                            className="text-[11px] text-[#0F766E] hover:underline flex items-center gap-0.5 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" /> Sao chép
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Note */}
                  <div className="p-3 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/60 rounded-xl text-[11px] text-slate-700 dark:text-teal-200 space-y-1">
                    <p className="font-bold text-[#0F766E] dark:text-teal-300">💡 Hướng dẫn kiểm thử:</p>
                    <p>• Mã VietQR trên chuẩn ngân hàng, người dùng có thể quét bằng app ngân hàng trên điện thoại.</p>
                    <p>• Bấm nút <strong>&ldquo;Thanh toán ngay&rdquo;</strong> ở cột bên phải để hệ thống lập tức giả lập xác nhận thanh toán thành công, phát hành vé thật và cộng doanh thu vào Admin.</p>
                  </div>
                </div>
              )}

              {paymentMethod === "WALLET" && (
                <div className="p-5 rounded-xl border border-teal-200 dark:border-teal-800 bg-[#F0FDFA]/50 dark:bg-teal-950/20 space-y-4">
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Wallet className="h-4 w-4 text-[#0F766E]" />
                      Thanh toán qua Ví điện tử (MoMo / ZaloPay)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Hỗ trợ chuyển tiền qua ví MoMo, ZaloPay và ShopeePay.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-6 items-center">
                    <div className="flex flex-col items-center justify-center p-3 bg-white dark:bg-slate-900 rounded-xl border border-pink-200 dark:border-pink-900/60 shadow-xs">
                      <QRCodeSVG
                        value={`2|99|0912345678|EZTICKET|${hold.orderCode}|0|0|${hold.totalAmount}`}
                        size={145}
                      />
                      <p className="text-[10px] text-pink-600 dark:text-pink-400 mt-2 font-mono font-semibold">
                        MoMo • ZaloPay QR
                      </p>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between items-center py-1.5 border-b border-slate-200/60 dark:border-slate-800">
                        <span className="text-slate-500">Ví nhận</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">MoMo / ZaloPay</span>
                      </div>
                      <div className="flex justify-between items-center py-1.5 border-b border-slate-200/60 dark:border-slate-800">
                        <span className="text-slate-500">Số điện thoại ví</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white">0912 345 678</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard("0912345678", "Số điện thoại ví")}
                            className="text-[11px] text-[#0F766E] hover:underline flex items-center gap-0.5 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" /> Sao chép
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-between items-center py-1.5 border-b border-slate-200/60 dark:border-slate-800">
                        <span className="text-slate-500">Tên người nhận</span>
                        <span className="font-bold text-slate-900 dark:text-white">EZTICKET VIETNAM</span>
                      </div>
                      <div className="flex justify-between items-center py-1.5 border-b border-slate-200/60 dark:border-slate-800">
                        <span className="text-slate-500">Số tiền</span>
                        <span className="font-bold text-[#0F766E] text-sm">{money(hold.totalAmount)}</span>
                      </div>
                      <div className="flex justify-between items-center py-1.5">
                        <span className="text-slate-500">Lời nhắn / Nội dung</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#0F766E] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800 px-2 py-0.5 rounded">
                            {hold.orderCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(hold.orderCode, "Lời nhắn")}
                            className="text-[11px] text-[#0F766E] hover:underline flex items-center gap-0.5 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" /> Sao chép
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/60 rounded-xl text-[11px] text-slate-700 dark:text-teal-200 space-y-1">
                    <p className="font-bold text-[#0F766E] dark:text-teal-300">💡 Hướng dẫn kiểm thử:</p>
                    <p>• Bấm nút <strong>&ldquo;Thanh toán ngay&rdquo;</strong> bên phải để giả lập hoàn tất thanh toán ví điện tử và ghi nhận doanh thu vào Admin.</p>
                  </div>
                </div>
              )}

              {paymentMethod === "CARD" && (
                <div className="p-5 rounded-xl border border-teal-200 dark:border-teal-800 bg-[#F0FDFA]/50 dark:bg-teal-950/20 space-y-4">
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                      <CreditCard className="h-4 w-4 text-[#0F766E]" />
                      Thanh toán qua Thẻ quốc tế (Visa / MasterCard / JCB)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Bảo mật 3D-Secure 2.0 – Mã hóa đầu cuối.
                    </p>
                  </div>

                  <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3 text-xs max-w-md">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-700 dark:text-slate-300">Số thẻ</label>
                      <input
                        type="text"
                        readOnly
                        value="4242 •••• •••• 4242"
                        className="w-full h-9 px-3 font-mono text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-700 dark:text-slate-300">Ngày hết hạn</label>
                        <input
                          type="text"
                          readOnly
                          value="12/28"
                          className="w-full h-9 px-3 font-mono text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-700 dark:text-slate-300">Mã CVV/CVC</label>
                        <input
                          type="text"
                          readOnly
                          value="•••"
                          className="w-full h-9 px-3 font-mono text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="p-3 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/60 rounded-xl text-[11px] text-slate-700 dark:text-teal-200 space-y-1">
                    <p className="font-bold text-[#0F766E] dark:text-teal-300">💡 Hướng dẫn kiểm thử:</p>
                    <p>• Bấm nút <strong>&ldquo;Thanh toán ngay&rdquo;</strong> bên phải để hoàn tất xác thực thẻ và tính doanh thu cho đơn hàng.</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Sticky Sidebar: Tóm tắt đơn hàng (Screenshot 3) */}
          <aside className="sticky top-20 bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
              Tóm tắt đơn hàng
            </h2>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Mã đơn</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{hold.orderCode}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Trạng thái</span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 border border-teal-200/70 dark:border-teal-800">
                  Đang giữ chỗ
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Phương thức</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {paymentMethod === "QRPAY" ? "VietQR (Ngân hàng)" : paymentMethod === "WALLET" ? "Ví điện tử" : "Thẻ quốc tế"}
                </span>
              </div>
            </div>

            {/* Event Info */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-3 text-xs space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Sự kiện</span>
              <p className="font-bold text-slate-900 dark:text-white">{catalog.title}</p>
              <p className="text-slate-500 text-[11px]">{catalog.venue}</p>
            </div>

            {/* Selected Tickets Breakdown */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-3 text-xs space-y-2">
              <span className="text-[10px] font-bold uppercase text-slate-400">Vé đã chọn</span>
              {catalog.ticketTypes
                .filter((t) => (quantities[t.id] || 0) > 0)
                .map((t) => (
                  <div key={t.id} className="flex justify-between text-slate-700 dark:text-slate-300">
                    <span>
                      {t.name} × {quantities[t.id]}
                    </span>
                    <span className="font-semibold">{money((quantities[t.id] || 0) * t.price)}</span>
                  </div>
                ))}

              <div className="flex justify-between text-slate-500 pt-2 border-t border-slate-100">
                <span>Phí dịch vụ</span>
                <span className="text-emerald-600 font-medium">Miễn phí</span>
              </div>

              <div className="flex justify-between items-baseline pt-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Tổng thanh toán
                </span>
                <span className="text-xl font-bold text-[#0F766E] dark:text-teal-400">
                  {money(hold.totalAmount)}
                </span>
              </div>
            </div>

            {/* Checkout CTA */}
            <div className="space-y-2.5 pt-2">
              <Button
                type="button"
                variant="default"
                onClick={checkout}
                disabled={busy}
                className="w-full h-12 bg-gradient-to-r from-emerald-600 to-[#0F766E] hover:from-emerald-700 hover:to-[#115E59] text-white font-bold text-sm rounded-lg shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Zap className="h-5 w-5 fill-white" />
                {busy ? "Đang xử lý…" : hold.totalAmount === 0 ? "Xác nhận vé miễn phí" : `Thanh toán ngay (${money(hold.totalAmount)})`}
              </Button>
              <p className="text-[11px] text-teal-700 dark:text-teal-400 text-center font-medium">
                ⚡ Giả lập hoàn tất: Tự động trừ kho, phát hành vé thật và cộng {money(hold.totalAmount)} vào doanh thu Admin.
              </p>

              <Button
                variant="outline"
                className="w-full h-9 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 cursor-pointer"
                onClick={cancelHold}
                disabled={busy}
              >
                Hủy đơn hàng
              </Button>
              <p className="text-[10px] text-slate-400 text-center">
                Hủy đơn sẽ giải phóng chỗ ngồi đã giữ và không thể hoàn tác.
              </p>
            </div>

            {/* Support Card (Screenshot 3) */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 text-xs space-y-2 text-slate-600 dark:text-slate-400">
              <p className="font-bold text-slate-900 dark:text-white">Cần hỗ trợ?</p>
              <p className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Hotline: 1900 6868 (8:00 - 22:00)</span>
              </p>
              <p className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>support@ezticket.vn (Phản hồi trong 2 giờ)</span>
              </p>
            </div>
          </aside>
        </div>
      ) : (
        /* TICKET SELECTION BEFORE HOLD (Screenshot 2 / S1) */
        <div className="space-y-4">
          {hold && (released || needsReview) && (
            <div
              role="alert"
              className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-200"
            >
              <div>
                <p className="font-bold">
                  {needsReview
                    ? "Giao dịch cần kiểm tra đối soát"
                    : "Đơn giữ chỗ " + hold.orderCode + " đã hết hạn hoặc bị hủy"}
                </p>
                <p className="text-rose-700/80 dark:text-rose-300/80 mt-0.5">
                  {payment?.message || "Ghế đã được hoàn trả về kho vé. Bạn có thể chọn lại vé để tạo đơn mới."}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={reset} className="h-8 text-xs shrink-0">
                Chọn lại vé
              </Button>
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <ShowingSelector
              showings={catalog.showings}
              selectedId={showingId}
              disabled={!!hold || busy}
              onChange={(id) => {
                setShowingId(id);
                setQuantities({});
              }}
            />

            {event.ticketTypes.map((tier) => {
              const quantity = quantities[tier.id] ?? 0;
              const available = availableTickets(tier);
              const selectable = canSelectTickets(event, tier);
              const maximum = Math.min(tier.maxPerOrder, available);

              return (
                <div
                  key={tier.id}
                  data-testid={"tier-" + tier.id}
                  className="bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4 shadow-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">{tier.name}</h3>
                      {tier.status === "CLOSED" ? (
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-[#FEF3C7] text-[#92400E]">
                          Ngừng bán
                        </span>
                      ) : available === 0 ? (
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800">
                          Hết vé
                        </span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-[#D1FAE5] text-[#065F46]">
                          Đang bán
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-[#0F766E] dark:text-teal-400">{money(tier.price)}</p>
                    <p className="text-xs text-slate-500" data-testid={"stock-" + tier.id}>
                      {tier.status === "CLOSED"
                        ? "Đã đóng bán"
                        : available > 0
                        ? `Còn lại: ${available} vé`
                        : "Tạm hết vé"}
                    </p>
                    <p className="text-[11px] text-slate-400">Tối đa {tier.maxPerOrder} vé mỗi đơn</p>
                  </div>

                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={"Giảm vé " + tier.name}
                      disabled={quantity === 0}
                      onClick={() =>
                        setQuantities((current) => ({
                          ...current,
                          [tier.id]: Math.max(0, quantity - 1),
                        }))
                      }
                    >
                      −
                    </Button>
                    <span className="w-6 text-center font-bold text-sm">{quantity}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={"Tăng vé " + tier.name}
                      disabled={!selectable || quantity >= maximum}
                      onClick={() =>
                        setQuantities((current) => ({
                          ...current,
                          [tier.id]: quantity + 1,
                        }))
                      }
                    >
                      +
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Summary */}
          <div className="bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 h-fit shadow-xs">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white pb-2 border-b">
              Đơn đặt vé
            </h3>
            <div className="flex justify-between text-xs text-slate-500">
              <span>Số vé</span>
              <span>{count} vé</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-white">
              <span>Tổng tiền</span>
              <span className="text-[#0F766E] dark:text-teal-400">{money(total)}</span>
            </div>
            <Button
              className="w-full bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold h-10"
              disabled={!owner || !selectionValid || busy}
              onClick={createHold}
            >
              {busy ? "Đang giữ vé…" : "Giữ vé 10 phút"}
            </Button>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
