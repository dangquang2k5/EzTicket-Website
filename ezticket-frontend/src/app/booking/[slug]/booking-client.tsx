"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Button, buttonVariants } from "@/components/ui/button";
import { EventImage } from "@/components/ui/event-image";
import { CountdownTimer } from "@/components/booking/countdown-timer";
import { InventoryStatus } from "@/components/events/inventory-status";
import { ShowingSelector, showingTime } from "@/components/events/showing-selector";
import { useAuth } from "@/context/auth-context";
import { usePublicEvent } from "@/hooks/use-public-events";
import { useEventInventory } from "@/hooks/use-event-inventory";
import { ApiError, api } from "@/lib/api";
import { cn, normalizeVietnamIso } from "@/lib/utils";
import {
  applyInventory,
  availableTickets,
  canSelectTickets,
  defaultShowing,
  forShowing,
  ticketColor,
  type EventView,
} from "@/types/events";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import {
  Copy,
  Phone,
  Mail,
  CheckCircle2,
  Zap,
  QrCode,
  CreditCard,
  Wallet,
  Ticket,
  Calendar,
  MapPin,
  ShieldCheck,
  Gift,
  Minus,
  Plus,
  UserCheck,
  Landmark,
  ExternalLink,
  Download,
} from "lucide-react";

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

interface VnpayCheckout {
  orderId: number;
  orderCode: string;
  paymentRequestRef: string;
  paymentUrl: string;
  expiresAt: string;
}

interface PayosCheckout {
  orderId: number;
  orderCode: string;
  payosOrderCode: number;
  paymentLinkId: string;
  bin: string;
  accountNumber: string;
  accountName: string;
  amount: number;
  description: string;
  checkoutUrl: string;
  qrCode: string;
  expiresAt: string | null;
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
    if (
      !value ||
      value.owner !== owner ||
      !Number.isSafeInteger(value.hold?.orderId)
    ) {
      return null;
    }
    const normalizedExp = normalizeVietnamIso(value.hold.expiresAt);
    if (!Number.isFinite(Date.parse(normalizedExp))) {
      return null;
    }
    if (Date.parse(normalizedExp) <= Date.now()) {
      sessionStorage.removeItem(key);
      return null;
    }
    return {
      ...value,
      hold: {
        ...value.hold,
        expiresAt: normalizedExp,
      },
    };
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
      <main className="container mx-auto max-w-6xl flex-1 px-4 sm:px-6 py-8">
        {catalog.loading || auth.isLoading ? (
          <p role="status" className="text-center py-12 text-xs text-slate-500">
            Đang tải phiên đặt vé…
          </p>
        ) : !event ? (
          <div className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-8 text-center max-w-md mx-auto space-y-3">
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
            initialOrderId={Number(params.get("order"))}
            searchQuery={params.toString()}
            owner={auth.user?.email ?? ""}
            userFullname={auth.user?.fullName ?? ""}
            userPhone={auth.user?.phone ?? ""}
            userAddress={auth.user?.address ?? ""}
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
  initialOrderId,
  searchQuery,
  initialShowingId,
  owner,
  userFullname,
  userPhone,
  userAddress,
  live,
  refresh,
}: {
  event: EventView;
  initialTierId: number;
  initialItemsParam: string;
  initialOrderId: number;
  searchQuery: string;
  initialShowingId: number;
  owner: string;
  userFullname: string;
  userPhone: string;
  userAddress: string;
  live: boolean;
  refresh: () => Promise<void>;
}) {
  const storageKey = "ezticket_booking_" + catalog.id;
  const [initial] = useState(() => {
    const cached = storedBooking(storageKey, owner);
    if (
      cached &&
      Number.isSafeInteger(initialOrderId) &&
      initialOrderId > 0 &&
      cached.hold.orderId !== initialOrderId
    ) {
      return null;
    }
    return cached;
  });
  const [showingId, setShowingId] = useState(() => {
    const restored =
      initial?.showingId ??
      catalog.ticketTypes.find((t) => (initial?.quantities[t.id] ?? 0) > 0)?.showingId;
    return (
      catalog.showings.find((s) => s.id === restored)?.id ??
      catalog.showings.find((s) => s.id === initialShowingId)?.id ??
      catalog.ticketTypes.find((t) => t.id === initialTierId)?.showingId ??
      defaultShowing(catalog)?.id
    );
  });
  const event = forShowing(catalog, showingId);
  const selectedShowing = catalog.showings.find((s) => s.id === showingId);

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
  const [payment, setPayment] = useState<Payment | null>(() =>
    initial?.hold
      ? {
          orderStatus: "HOLDING",
          paymentStatus: null,
          totalAmount: initial.hold.totalAmount,
          message: "",
        }
      : null
  );
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const requestRunning = useRef(false);
  const qrContainerRef = useRef<HTMLDivElement>(null);

  // Buyer & ticket holder info state (cleanly initialized from authenticated user)
  const [buyerName, setBuyerName] = useState(userFullname || "");
  const [buyerEmail, setBuyerEmail] = useState(owner || "");
  const [buyerPhone, setBuyerPhone] = useState(userPhone || "");
  const [buyerAddress, setBuyerAddress] = useState(userAddress || "");
  const [paymentMethod, setPaymentMethod] = useState<"VNPAY" | "QRPAY" | "WALLET" | "CARD">("QRPAY");
  const [vnpayBankCode, setVnpayBankCode] = useState<string>("NCB");
  const [vnpayEnabled, setVnpayEnabled] = useState<boolean>(false);
  const [payosEnabled, setPayosEnabled] = useState<boolean>(false);
  const [payosQr, setPayosQr] = useState<PayosCheckout | null>(null);

  const [holderNames, setHolderNames] = useState<Record<number, string>>({});

  useEffect(() => {
    let active = true;
    api
      .get<{ vnpayEnabled?: boolean; payosEnabled?: boolean }>("/payments/config")
      .then((cfg) => {
        if (!active) return;
        const vnpay = Boolean(cfg?.vnpayEnabled);
        const payos = Boolean(cfg?.payosEnabled);
        setVnpayEnabled(vnpay);
        setPayosEnabled(payos);
        if (vnpay) {
          setPaymentMethod((prev) => (prev === "QRPAY" ? "VNPAY" : prev));
        }
      })
      .catch(() => {
        if (active) {
          setVnpayEnabled(false);
          setPayosEnabled(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Restore active HOLDING order if navigated from /orders?order=<id>
  useEffect(() => {
    if (
      !owner ||
      !Number.isSafeInteger(initialOrderId) ||
      initialOrderId <= 0 ||
      hold?.orderId === initialOrderId
    ) {
      return;
    }
    let active = true;
    api
      .get<{
        id: number;
        orderCode: string;
        totalAmount: number;
        status?: string;
        orderStatus?: string;
        holdExpiresAt?: string;
        items?: Array<{ ticketTypeId: number; quantity: number }>;
      }>(`/orders/${initialOrderId}`)
      .then((order) => {
        if (!active) return;
        const st = order.orderStatus || order.status;
        if (st === "HOLDING" && order.holdExpiresAt) {
          const restoredHold: Hold = {
            orderId: order.id,
            orderCode: order.orderCode,
            totalAmount: order.totalAmount,
            serverTime: new Date().toISOString(),
            expiresAt: normalizeVietnamIso(order.holdExpiresAt),
          };
          const restoredQty: Record<number, number> = {};
          for (const item of order.items || []) {
            restoredQty[item.ticketTypeId] = item.quantity;
          }
          const matchedShowing =
            catalog.ticketTypes.find((t) => restoredQty[t.id] > 0)?.showingId ?? showingId;
          if (matchedShowing) setShowingId(matchedShowing);
          setQuantities(restoredQty);
          setHold(restoredHold);
          setPayment({
            orderStatus: "HOLDING",
            paymentStatus: null,
            totalAmount: order.totalAmount,
            message: "",
          });
          if (matchedShowing) {
            saveBooking(storageKey, {
              owner,
              hold: restoredHold,
              quantities: restoredQty,
              showingId: matchedShowing,
            });
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [hold, initialOrderId, owner, catalog.ticketTypes, showingId, storageKey]);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`Đã sao chép ${label}: ${text}`);
  };

  const downloadPayosQrImage = () => {
    const svg = qrContainerRef.current?.querySelector("svg");
    if (!svg || !payosQr) return;
    const serialized = new XMLSerializer().serializeToString(svg);
    const svgBlob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 512;
        const pad = 32;
        const canvas = document.createElement("canvas");
        canvas.width = size + pad * 2;
        canvas.height = size + pad * 2;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, pad, pad, size, size);
          const pngUrl = canvas.toDataURL("image/png");
          const a = document.createElement("a");
          a.href = pngUrl;
          a.download = `vietqr-${payosQr.orderCode}.png`;
          a.click();
          toast.success("Đã lưu ảnh mã VietQR");
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      const a = document.createElement("a");
      a.href = url;
      a.download = `vietqr-${payosQr.orderCode}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  useEffect(() => {
    if (!hold || !owner) return;
    let disposed = false;
    let checking = false;
    let complete = false;
    const stopPolling = () => {
      complete = true;
      clearInterval(timer);
    };
    const check = async () => {
      if (checking || disposed || complete) return;
      checking = true;
      try {
        const result = await api.get<Payment>("/payments/orders/" + hold.orderId);
        if (!disposed) {
          const isTerminal =
            ["PAID", "CANCELLED", "EXPIRED"].includes(result.orderStatus) ||
            ["FAILED", "REVIEW_REQUIRED"].includes(result.paymentStatus ?? "");
          if (isTerminal) {
            saveBooking(storageKey, null);
            stopPolling();
          }
          setPayment((current) => {
            if (
              current?.orderStatus !== "PAID" &&
              result.orderStatus === "PAID" &&
              result.paymentStatus === "SUCCEEDED"
            ) {
              toast.success("Thanh toán thành công! Vé điện tử đã được phát hành.");
              void refresh().catch(() => {});
            }
            return current?.orderStatus === "PAID" && current.paymentStatus === "SUCCEEDED"
              ? current
              : result;
          });
        }
      } catch (error) {
        if (error instanceof ApiError && [400, 401, 403, 404].includes(error.status)) {
          stopPolling();
        }
      } finally {
        checking = false;
      }
    };
    const timer = window.setInterval(() => {
      void check();
    }, 2000);
    const first = window.setTimeout(() => {
      void check();
    }, 0);
    return () => {
      disposed = true;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [hold, owner, refresh, storageKey]);

  const count = Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0);
  const total = event.ticketTypes.reduce(
    (sum, tier) => sum + (quantities[tier.id] ?? 0) * tier.price,
    0
  );
  const selectionValid =
    count > 0 &&
    Object.entries(quantities).every(
      ([id, quantity]) =>
        quantity === 0 || event.ticketTypes.some((tier) => tier.id === Number(id))
    ) &&
    event.ticketTypes.every((tier) => {
      const quantity = quantities[tier.id] ?? 0;
      return (
        quantity === 0 ||
        (canSelectTickets(event, tier) &&
          quantity <= Math.min(tier.maxPerOrder, availableTickets(tier)))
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

  const currentStep = paid ? 3 : holding ? 2 : 1;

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
      setPayment({
        orderStatus: "HOLDING",
        paymentStatus: null,
        totalAmount: result.totalAmount,
        message: "",
      });
      setExpired(false);
      saveBooking(storageKey, { owner, hold: result, quantities, showingId });
      toast.success("Đã giữ vé thành công! Vui lòng hoàn tất trong 10 phút.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể giữ vé.");
    } finally {
      requestRunning.current = false;
      setBusy(false);
      void refresh().catch(() => {});
    }
  };

  const handleHoldExpire = useCallback(() => setExpired(true), []);

  // Align slot order by ticketType.id ASC so holderNames matches BookingService/OrderItemRepository ordering.
  const allTicketSlots = [...event.ticketTypes]
    .sort((a, b) => a.id - b.id)
    .flatMap((tier) => Array.from({ length: quantities[tier.id] || 0 }, () => tier));
  const ticketSlots = allTicketSlots;

  const checkout = async () => {
    if (!hold || !holding || requestRunning.current) return;
    const cleanName = buyerName.trim();
    if (!cleanName) {
      toast.error("Vui lòng nhập họ và tên người nhận vé.");
      return;
    }
    const cleanEmail = (buyerEmail.trim() || owner || "").trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast.error("Vui lòng nhập email nhận vé đúng định dạng.");
      return;
    }
    const cleanPhone = buyerPhone.trim();
    if (cleanPhone && !/^[0-9+\s().-]{8,20}$/.test(cleanPhone)) {
      toast.error("Số điện thoại liên hệ không đúng định dạng (8–15 chữ số).");
      return;
    }
    const checkoutDetails = {
      buyerName: cleanName,
      buyerEmail: cleanEmail,
      buyerPhone: cleanPhone || undefined,
      buyerAddress: buyerAddress.trim() || undefined,
      holderNames: allTicketSlots.map((_, idx) => (holderNames[idx] ?? cleanName).trim() || cleanName),
    };

    requestRunning.current = true;
    setBusy(true);
    try {
      if (hold.totalAmount === 0) {
        const confirmed = await api.post<Payment>(
          "/payments/orders/" + hold.orderId + "/confirm-free",
          checkoutDetails
        );
        if (confirmed.orderStatus === "PAID") {
          saveBooking(storageKey, null);
        }
        setPayment(confirmed);
        toast.success("Đặt vé miễn phí thành công! Vé điện tử đã được phát hành.");
      } else if (paymentMethod === "VNPAY") {
        const vnpay = await api.post<VnpayCheckout>(
          `/payments/vnpay/orders/${hold.orderId}/checkout`,
          {
            ...(vnpayBankCode ? { bankCode: vnpayBankCode } : {}),
            locale: "vn",
            ...checkoutDetails,
          }
        );
        if (!vnpay?.paymentUrl) {
          throw new Error("Không nhận được liên kết thanh toán từ VNPay.");
        }
        toast.info("Đang chuyển hướng sang cổng thanh toán VNPay…");
        window.location.assign(vnpay.paymentUrl);
        return;
      } else if (paymentMethod === "QRPAY") {
        const qr = await api.post<PayosCheckout>(
          `/payments/payos/orders/${hold.orderId}/checkout`,
          checkoutDetails
        );
        if (!qr?.qrCode) {
          throw new Error("Không nhận được mã QR thanh toán từ PayOS.");
        }
        setPayosQr(qr);
        toast.success("Đã tạo mã QR VietQR. Vui lòng quét mã để thanh toán.");
      } else {
        const methodParam = paymentMethod === "WALLET" ? "MOMO" : "CREDIT_CARD";
        const confirmed = await api.post<Payment>(
          `/payments/orders/${hold.orderId}/checkout?method=${encodeURIComponent(methodParam)}`,
          checkoutDetails
        );
        if (
          confirmed.orderStatus === "PAID" ||
          confirmed.orderStatus === "EXPIRED" ||
          confirmed.orderStatus === "CANCELLED"
        ) {
          saveBooking(storageKey, null);
        }
        setPayment(confirmed);
        if (confirmed.orderStatus === "PAID") {
          toast.success(`Đã xác nhận giao dịch (${money(hold.totalAmount)}) và phát hành vé QR!`);
        } else {
          toast.warning(confirmed.message || "Đơn hàng không còn trong thời gian giữ chỗ.");
        }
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
      toast.info("Đã hủy đơn giữ chỗ và hoàn trả ghế về kho.");
      reset();
    } catch {
      reset();
    }
  };

  const reset = () => {
    saveBooking(storageKey, null);
    setHold(null);
    setPayment(null);
    setPayosQr(null);
    setExpired(false);
    setQuantities({});
    void refresh().catch(() => {});
  };

  return (
    <div className={cn("space-y-6", !paid && "pb-24 lg:pb-0")}>
      {/* Breadcrumb */}
      <nav className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
        <Link href="/" className="hover:text-[#0F766E]">
          Trang chủ
        </Link>
        <span>/</span>
        <Link href="/events" className="hover:text-[#0F766E]">
          Sự kiện
        </Link>
        <span>/</span>
        <Link href={`/events/${catalog.slug}`} className="hover:text-[#0F766E] truncate max-w-[220px]">
          {catalog.title}
        </Link>
        <span>/</span>
        <span className="font-semibold text-slate-900 dark:text-white">Đặt vé</span>
      </nav>

      {/* Visual 3-Step Booking Stepper */}
      <div className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-3 sm:p-4 sm:px-6 shadow-xs">
        <div className="grid grid-cols-3 gap-1.5 sm:gap-4">
          {[
            { step: 1, shortTitle: "Chọn vé", title: "Chọn vé & Giữ chỗ", subtitle: "Chọn suất & số lượng" },
            { step: 2, shortTitle: "Thanh toán", title: "Thông tin & Thanh toán", subtitle: "Khóa chỗ trong 10 phút" },
            { step: 3, shortTitle: "Nhận vé", title: "Nhận vé điện tử", subtitle: "Mã QR & PDF tức thì" },
          ].map((item) => {
            const done = currentStep > item.step;
            const active = currentStep === item.step;
            return (
              <div key={item.step} className="flex items-center gap-1.5 sm:gap-3">
                <span
                  className={`flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full text-[11px] sm:text-xs font-extrabold transition-colors ${
                    done
                      ? "bg-emerald-600 text-white"
                      : active
                        ? "bg-[#0F766E] text-white ring-4 ring-[#0F766E]/15"
                        : "bg-[#F7F5F0] dark:bg-slate-800 text-slate-400 border border-border"
                  }`}
                >
                  {done ? "✓" : item.step}
                </span>
                <div className="min-w-0">
                  <p
                    className={`text-[11px] sm:text-xs font-bold leading-tight ${
                      active || done
                        ? "text-slate-900 dark:text-white"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    <span className="sm:hidden">{item.shortTitle}</span>
                    <span className="hidden sm:inline truncate block">{item.title}</span>
                  </p>
                  <p className="text-[11px] text-slate-400 hidden sm:block truncate">
                    {item.subtitle}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Countdown Hold Banner */}
      {hold && holding && (
        <div className="bg-[#E6F4F1]/90 dark:bg-teal-950/35 border border-teal-300/80 dark:border-teal-800/70 rounded-2xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start sm:items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E] text-white font-bold text-sm shrink-0 shadow-xs">
              <ShieldCheck className="h-5 w-5 text-amber-300" />
            </span>
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-slate-900 dark:text-teal-50 text-sm">
                Vé đang được giữ riêng cho bạn — Vui lòng hoàn tất trước khi hết giờ
              </p>
              <p className="text-slate-600 dark:text-teal-200/80">
                <span className="font-semibold text-[#0F766E] dark:text-teal-300">
                  {`Đơn giữ chỗ ${hold.orderCode}`}
                </span>{" "}
                · Quá hạn ghế sẽ tự động hoàn về kho.
              </p>
            </div>
          </div>
          <div className="shrink-0">
            <CountdownTimer
              key={hold.orderId}
              expiresAt={hold.expiresAt}
              onExpire={handleHoldExpire}
            />
          </div>
        </div>
      )}

      {/* Header & Live Stock Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          {paid
            ? "Hoàn tất đặt vé"
            : hold && holding
              ? "Xác nhận thông tin & Thanh toán"
              : "Chọn hạng vé & Giữ chỗ"}
        </h1>
        <InventoryStatus live={live} />
      </div>

      {!owner && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs">
          <p className="text-amber-900 dark:text-amber-200 font-medium">
            Bạn cần{" "}
            <Link
              className="text-[#0F766E] dark:text-teal-300 font-bold underline"
              href={`/login?next=${encodeURIComponent(
                (() => {
                  const nextParams = new URLSearchParams(searchQuery);
                  if (showingId) {
                    nextParams.set("showing", String(showingId));
                  }
                  const activeItems = Object.entries(quantities)
                    .filter(([, qty]) => qty > 0)
                    .map(([tid, qty]) => `${tid}:${qty}`)
                    .join(",");
                  if (activeItems) {
                    nextParams.set("items", activeItems);
                    nextParams.delete("tier");
                  }
                  const qs = nextParams.toString();
                  return `/booking/${catalog.slug}${qs ? `?${qs}` : ""}`;
                })()
              )}`}
            >
              đăng nhập tài khoản
            </Link>{" "}
            để hệ thống khóa giữ vé 10 phút và gửi vé điện tử QR.
          </p>
        </div>
      )}

      {/* PHASE 3: PAID BOARDING PASS CONFIRMATION */}
      {paid ? (
        <div className="bg-white dark:bg-[#132220] rounded-3xl border border-border overflow-hidden max-w-2xl mx-auto shadow-lg">
          <div className="bg-gradient-to-r from-[#0F766E] to-[#134E4A] p-6 sm:p-8 text-center text-white space-y-3">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center border border-white/25">
              <CheckCircle2 className="h-8 w-8 text-amber-300" />
            </div>
            <span className="inline-block px-3 py-0.5 rounded-full text-[11px] font-bold bg-[#D1FAE5] text-[#065F46]">
              Đã phát hành vé điện tử
            </span>
            <h2 className="text-2xl font-extrabold">
              {hold?.totalAmount === 0 ? "Đặt vé miễn phí thành công" : "Thanh toán thành công"}
            </h2>
            <p className="text-xs text-teal-100/90 max-w-md mx-auto">
              Đơn hàng <strong className="font-mono text-amber-300">{hold?.orderCode}</strong> đã được xác nhận. Vé QR có chữ ký bảo mật đã sẵn sàng trong tài khoản{" "}
              <strong>{owner}</strong>.
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="rounded-2xl bg-[#F7F5F0]/80 dark:bg-[#0B1615]/70 border border-border p-4 space-y-2 text-xs">
              <p className="font-extrabold text-sm text-slate-900 dark:text-white">
                {catalog.title}
              </p>
              <p className="text-slate-500 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#0F766E] shrink-0" />
                <span>{catalog.venue}</span>
              </p>
              {selectedShowing && (
                <p className="text-slate-500 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#0F766E] shrink-0" />
                  <span>{showingTime(selectedShowing)}</span>
                </p>
              )}
              <div className="pt-2 border-t border-dashed border-border flex items-center justify-between">
                <span className="text-slate-500 font-medium">Tổng thanh toán</span>
                <span className="text-base font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
                  {money(hold?.totalAmount || 0)}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/my-tickets"
                className="w-full sm:w-auto h-11 px-6 inline-flex items-center justify-center gap-2 text-xs font-bold bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl shadow-xs"
              >
                <Ticket className="h-4 w-4 text-amber-300" />
                <span>Xem vé của tôi</span>
              </Link>
              <Link
                href="/orders"
                className="w-full sm:w-auto h-11 px-5 inline-flex items-center justify-center text-xs font-semibold border border-border rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Lịch sử đơn hàng
              </Link>
              <Button variant="outline" onClick={reset} className="w-full sm:w-auto h-11 text-xs rounded-xl">
                Đặt thêm vé
              </Button>
            </div>
          </div>
        </div>
      ) : hold && holding ? (
        /* PHASE 2: CHECKOUT DURING 10-MINUTE HOLD */
        <div className="grid gap-8 lg:grid-cols-[1fr_360px] items-start">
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

            {/* Step 1: Buyer Info */}
            <div className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-5 sm:p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F766E] text-white text-xs font-bold">
                    1
                  </span>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Thông tin người nhận vé
                  </h3>
                </div>
                <span className="text-[11px] text-slate-500">
                  Vé điện tử PDF &amp; QR gửi tới email này
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Họ và tên <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Nhập họ và tên người mua"
                    className="w-full h-10 px-3 text-base sm:text-xs rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Email nhận vé <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="email@domain.com"
                    className="w-full h-10 px-3 text-base sm:text-xs rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Số điện thoại liên hệ
                  </label>
                  <input
                    type="tel"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="VD: 0901 234 567 (tùy chọn)"
                    className="w-full h-10 px-3 text-base sm:text-xs rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Địa chỉ (không bắt buộc)
                  </label>
                  <input
                    type="text"
                    value={buyerAddress}
                    onChange={(e) => setBuyerAddress(e.target.value)}
                    placeholder="Quận/Huyện, Tỉnh/Thành phố"
                    className="w-full h-10 px-3 text-base sm:text-xs rounded-xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  />
                </div>
              </div>
            </div>

            {/* Step 2: Ticket Holders */}
            <div className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-5 sm:p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F766E] text-white text-xs font-bold">
                    2
                  </span>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Danh sách người sở hữu vé ({ticketSlots.length} vé)
                  </h3>
                </div>
                {buyerName && ticketSlots.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const filled: Record<number, string> = {};
                      ticketSlots.forEach((_, idx) => {
                        filled[idx] = buyerName;
                      });
                      setHolderNames(filled);
                      toast.info("Đã điền tên người mua cho toàn bộ vé");
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Điền giống người mua</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {ticketSlots.map((tier, idx) => (
                  <div
                    key={`${tier.id}-${idx}`}
                    className="p-3 rounded-xl bg-[#F7F5F0]/70 dark:bg-[#0B1615]/60 border border-border space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        Vé #{idx + 1}
                      </span>
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#D1FAE5] text-[#065F46]">
                        {tier.name}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={holderNames[idx] ?? buyerName}
                      onChange={(e) =>
                        setHolderNames((prev) => ({ ...prev, [idx]: e.target.value }))
                      }
                      placeholder="Họ tên người tham dự (khớp CCCD)"
                      className="w-full h-10 sm:h-9 px-3 text-base sm:text-xs rounded-lg border border-border bg-white dark:bg-[#132220] focus:outline-none focus:border-[#0F766E]"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Step 3: Free Order OR Payment Method */}
            <div className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-5 sm:p-6 space-y-5 shadow-xs">
              <div className="flex items-center gap-2.5 pb-3 border-b border-border">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F766E] text-white text-xs font-bold">
                  3
                </span>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  {hold.totalAmount === 0 ? "Xác nhận phát hành vé miễn phí" : "Phương thức thanh toán"}
                </h3>
              </div>

              {hold.totalAmount === 0 ? (
                <div className="p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25 flex items-start gap-3.5">
                  <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Gift className="h-5 w-5" />
                  </div>
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-sm text-emerald-950 dark:text-emerald-200">
                      Đơn đặt vé miễn phí (0 ₫) — Không cần thanh toán ngân hàng
                    </p>
                    <p className="text-emerald-800/90 dark:text-emerald-300/85 leading-relaxed">
                      Kiểm tra lại thông tin người nhận vé phía trên, sau đó nhấn nút{" "}
                      <strong>&ldquo;Xác nhận vé miễn phí&rdquo;</strong> để hệ thống xuất mã vé QR tức thì.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Payment Method Selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        id: "VNPAY" as const,
                        title: "Cổng VNPay",
                        desc: vnpayEnabled
                          ? "ATM nội địa · VNPAY-QR · Visa/Master"
                          : "Cần cấu hình TMN Code & Hash Secret (.env)",
                        badge: vnpayEnabled ? "Sandbox" : "Chưa bật",
                        badgeReady: vnpayEnabled,
                        icon: Landmark,
                      },
                      {
                        id: "QRPAY" as const,
                        title: "VietQR Ngân hàng",
                        desc: payosEnabled
                          ? "Quét QR chuyển khoản 24/7 qua PayOS"
                          : "Cần cấu hình Client ID, API Key & Checksum Key (.env)",
                        badge: payosEnabled ? "PayOS" : "Chưa bật",
                        badgeReady: payosEnabled,
                        icon: QrCode,
                      },
                      {
                        id: "WALLET" as const,
                        title: "Ví điện tử",
                        desc: "MoMo · ZaloPay · ShopeePay",
                        badge: null,
                        badgeReady: true,
                        icon: Wallet,
                      },
                      {
                        id: "CARD" as const,
                        title: "Thẻ quốc tế",
                        desc: "Visa · MasterCard · JCB",
                        badge: null,
                        badgeReady: true,
                        icon: CreditCard,
                      },
                    ].map((pm) => {
                      const Icon = pm.icon;
                      const active = paymentMethod === pm.id;
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => setPaymentMethod(pm.id)}
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                            active
                              ? "border-[#0F766E] bg-[#E6F4F1]/60 dark:bg-teal-950/40 ring-1 ring-[#0F766E]"
                              : "border-border hover:border-[#0F766E]/40"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <Icon className="h-4 w-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
                              {pm.title}
                              {pm.badge && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    pm.badgeReady
                                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                                      : "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                                  }`}
                                >
                                  {pm.badge}
                                </span>
                              )}
                            </span>
                            {active && (
                              <span className="h-2 w-2 rounded-full bg-[#0F766E] dark:bg-teal-400" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">{pm.desc}</p>
                        </button>
                      );
                    })}
                  </div>

                  {/* VNPay Box */}
                  {paymentMethod === "VNPAY" && (
                    <div className="p-5 rounded-2xl border border-teal-200/80 dark:border-teal-800/60 bg-[#F7F5F0]/70 dark:bg-[#0B1615]/60 space-y-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-sm text-slate-900 dark:text-white">
                            Thanh toán trực tuyến qua cổng VNPay
                          </p>
                          <p className="text-slate-500 mt-0.5">
                            Bạn sẽ được chuyển hướng sang trang thanh toán an toàn của VNPay và quay lại EzTicket sau khi xác nhận.
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            vnpayEnabled
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {vnpayEnabled ? "Cổng VNPay sẵn sàng" : "VNPay chưa bật"}
                        </span>
                      </div>

                      {!vnpayEnabled && (
                        <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-[11px] leading-relaxed">
                          Cổng VNPay đang tắt trên backend (<code className="font-mono font-bold">VNPAY_ENABLED=false</code>). Hãy điền <code className="font-mono font-bold">VNPAY_TMN_CODE</code>, <code className="font-mono font-bold">VNPAY_HASH_SECRET</code> và đặt <code className="font-mono font-bold">VNPAY_ENABLED=true</code> trong <code className="font-mono">ezticket-backend/.env</code> rồi khởi động lại backend.
                        </div>
                      )}

                      <div className="space-y-2">
                        <label
                          htmlFor="vnpay-bank-code"
                          className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block"
                        >
                          Kênh thanh toán VNPay
                        </label>
                        <select
                          id="vnpay-bank-code"
                          value={vnpayBankCode}
                          onChange={(e) => setVnpayBankCode(e.target.value)}
                          className="w-full sm:max-w-sm h-10 sm:h-9 px-3 text-base sm:text-xs rounded-xl border border-border bg-white dark:bg-[#132220] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                        >
                          <option value="NCB">Thẻ nội địa NCB (Dùng thẻ test Sandbox)</option>
                          <option value="">Chọn tất cả phương thức tại cổng VNPay</option>
                          <option value="VNPAYQR">Quét mã VNPAY-QR</option>
                          <option value="INTCARD">Thẻ thanh toán quốc tế (Visa / MasterCard / JCB)</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* VietQR (PayOS) Box */}
                  {paymentMethod === "QRPAY" && (
                    <div className="p-5 rounded-2xl border border-teal-200/80 dark:border-teal-800/60 bg-[#F7F5F0]/70 dark:bg-[#0B1615]/60 space-y-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-sm text-slate-900 dark:text-white">
                            Chuyển khoản ngân hàng VietQR qua PayOS
                          </p>
                          <p className="text-slate-500 mt-0.5">
                            Quét mã QR bằng ứng dụng ngân hàng bất kỳ, hệ thống tự động đối soát và phát hành vé ngay sau khi chuyển khoản.
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            payosEnabled
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {payosEnabled ? "PayOS VietQR sẵn sàng" : "PayOS chưa bật"}
                        </span>
                      </div>

                      {!payosEnabled ? (
                        <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-[11px] leading-relaxed">
                          Cổng PayOS VietQR đang tắt trên backend (<code className="font-mono font-bold">PAYOS_ENABLED=false</code>). Hãy điền <code className="font-mono font-bold">PAYOS_CLIENT_ID</code>, <code className="font-mono font-bold">PAYOS_API_KEY</code>, <code className="font-mono font-bold">PAYOS_CHECKSUM_KEY</code> và đặt <code className="font-mono font-bold">PAYOS_ENABLED=true</code> trong <code className="font-mono">ezticket-backend/.env</code> rồi khởi động lại backend.
                        </div>
                      ) : hold.totalAmount > 0 && hold.totalAmount < 2000 ? (
                        <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-[11px] leading-relaxed">
                          PayOS VietQR yêu cầu giá trị giao dịch tối thiểu <strong>2.000 ₫</strong>. Vui lòng chọn thêm vé hoặc phương thức khác.
                        </div>
                      ) : !payosQr ? (
                        <div className="p-4 rounded-xl border border-dashed border-teal-300 dark:border-teal-800 bg-white/80 dark:bg-[#132220]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1 text-slate-600 dark:text-slate-300">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              Sẵn sàng tạo mã QR chuyển khoản ({money(hold.totalAmount)})
                            </p>
                            <p className="text-[11px]">
                              Kiểm tra thông tin người nhận vé phía trên rồi bấm{" "}
                              <strong>&ldquo;Tạo mã VietQR&rdquo;</strong> để hiển thị mã QR ngân hàng.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-5 items-center">
                            <div
                              ref={qrContainerRef}
                              className="flex flex-col items-center justify-center p-3 bg-white rounded-2xl border border-border shadow-xs mx-auto md:mx-0"
                            >
                              <QRCodeSVG value={payosQr.qrCode} size={152} />
                              <p className="text-[10px] text-slate-600 mt-2 font-mono font-bold">
                                VietQR • Napas 247 • PayOS
                              </p>
                            </div>

                            <div className="space-y-2 text-xs">
                              <div className="flex justify-between items-center py-1.5 border-b border-border/70">
                                <span className="text-slate-500">Ngân hàng (BIN)</span>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {payosQr.bin ? `Napas BIN ${payosQr.bin}` : "Napas 247"}
                                </span>
                              </div>
                              <div className="flex justify-between items-center py-1.5 border-b border-border/70">
                                <span className="text-slate-500">Số tài khoản</span>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                                    {payosQr.accountNumber}
                                  </span>
                                  {payosQr.accountNumber && (
                                    <button
                                      type="button"
                                      onClick={() => copyToClipboard(payosQr.accountNumber, "Số tài khoản")}
                                      className="text-[11px] text-[#0F766E] dark:text-teal-400 hover:underline flex items-center gap-0.5 cursor-pointer font-semibold"
                                    >
                                      <Copy className="h-3 w-3" /> Sao chép
                                    </button>
                                  )}
                                </div>
                              </div>
                              <div className="flex justify-between items-center py-1.5 border-b border-border/70">
                                <span className="text-slate-500">Chủ tài khoản</span>
                                <span className="font-bold text-slate-900 dark:text-white text-right">
                                  {payosQr.accountName || "Tài khoản PayOS"}
                                </span>
                              </div>
                              <div className="flex justify-between items-center py-1.5 border-b border-border/70">
                                <span className="text-slate-500">Số tiền chính xác</span>
                                <span className="font-extrabold font-mono text-[#0F766E] dark:text-teal-400 text-sm">
                                  {money(payosQr.amount)}
                                </span>
                              </div>
                              <div className="flex justify-between items-center py-1.5">
                                <span className="text-slate-500">Nội dung chuyển khoản</span>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-[#0F766E] dark:text-teal-300 bg-[#E6F4F1] dark:bg-teal-950/70 px-2 py-0.5 rounded">
                                    {payosQr.description}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => copyToClipboard(payosQr.description, "Nội dung CK")}
                                    className="text-[11px] text-[#0F766E] dark:text-teal-400 hover:underline flex items-center gap-0.5 cursor-pointer font-semibold"
                                  >
                                    <Copy className="h-3 w-3" /> Sao chép
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 text-[#0F766E] dark:text-teal-400 font-semibold">
                              <span className="h-2 w-2 rounded-full bg-[#0F766E] animate-pulse" />
                              Đang chờ quét mã — tự động phát hành vé ngay sau khi nhận tiền
                            </span>
                            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const statusRes = await api.get<Payment>(`/payments/orders/${hold.orderId}`);
                                    setPayment(statusRes);
                                    if (statusRes.orderStatus === "PAID") {
                                      saveBooking(storageKey, null);
                                      toast.success("Thanh toán thành công! Vé điện tử đã được phát hành.");
                                      void refresh().catch(() => {});
                                    } else {
                                      toast.info(statusRes.message || "Chưa ghi nhận chuyển khoản, hệ thống vẫn đang kiểm tra.");
                                    }
                                  } catch (err) {
                                    toast.error(err instanceof Error ? err.message : "Không thể kiểm tra trạng thái.");
                                  }
                                }}
                                className="h-10 sm:h-auto px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-[#0F766E]/10 hover:bg-[#0F766E]/20 text-[#0F766E] dark:text-teal-300 font-semibold cursor-pointer transition-colors"
                              >
                                Kiểm tra thanh toán ngay
                              </button>
                              <button
                                type="button"
                                onClick={downloadPayosQrImage}
                                className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-auto px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg border border-border hover:border-[#0F766E] text-slate-700 dark:text-slate-200 font-semibold cursor-pointer transition-colors"
                              >
                                <Download className="h-3.5 w-3.5 sm:h-3 sm:w-3" /> Lưu ảnh QR
                              </button>
                              <a
                                href={payosQr.checkoutUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-auto px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg border border-border hover:border-[#0F766E] text-slate-700 dark:text-slate-200 font-semibold transition-colors"
                              >
                                <ExternalLink className="h-3.5 w-3.5 sm:h-3 sm:w-3" /> Mở trang PayOS
                              </a>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Wallet Box */}
                  {paymentMethod === "WALLET" && (
                    <div className="p-5 rounded-2xl border border-teal-200/80 dark:border-teal-800/60 bg-[#F7F5F0]/70 dark:bg-[#0B1615]/60 grid grid-cols-1 md:grid-cols-[170px_1fr] gap-5 items-center">
                      <div className="flex flex-col items-center justify-center p-3 bg-white rounded-2xl border border-border shadow-xs mx-auto md:mx-0">
                        <QRCodeSVG
                          value={`2|99|0912345678|EZTICKET|${hold.orderCode}|0|0|${hold.totalAmount}`}
                          size={140}
                        />
                        <p className="text-[10px] text-pink-600 mt-2 font-mono font-bold">
                          MoMo • ZaloPay QR
                        </p>
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between py-1.5 border-b border-border/70">
                          <span className="text-slate-500">Đơn vị thụ hưởng</span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            EZTICKET VIETNAM
                          </span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-border/70">
                          <span className="text-slate-500">Số tiền thanh toán</span>
                          <span className="font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
                            {money(hold.totalAmount)}
                          </span>
                        </div>
                        <div className="flex justify-between py-1.5">
                          <span className="text-slate-500">Mã tham chiếu</span>
                          <span className="font-mono font-bold text-[#0F766E] dark:text-teal-300">
                            {hold.orderCode}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Card Box */}
                  {paymentMethod === "CARD" && (
                    <div className="p-5 rounded-2xl border border-teal-200/80 dark:border-teal-800/60 bg-[#F7F5F0]/70 dark:bg-[#0B1615]/60 space-y-3 text-xs max-w-md">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Số thẻ (môi trường Sandbox)
                        </label>
                        <input
                          type="text"
                          readOnly
                          value="4242 •••• •••• 4242"
                          className="w-full h-9 px-3 font-mono text-xs rounded-xl border border-border bg-white dark:bg-[#132220]"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            Hết hạn
                          </label>
                          <input
                            type="text"
                            readOnly
                            value="12/28"
                            className="w-full h-9 px-3 font-mono text-xs rounded-xl border border-border bg-white dark:bg-[#132220]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            CVV
                          </label>
                          <input
                            type="text"
                            readOnly
                            value="•••"
                            className="w-full h-9 px-3 font-mono text-xs rounded-xl border border-border bg-white dark:bg-[#132220]"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Right Sticky Perforated Order Stub */}
          <aside className="sticky top-20 bg-white dark:bg-[#132220] rounded-2xl border border-border overflow-hidden shadow-md">
            <div className="bg-gradient-to-r from-[#0F766E] to-[#134E4A] px-5 py-4 text-white flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-2">
                <Ticket className="h-4 w-4 text-amber-300 -rotate-12" />
                Chi tiết đơn giữ chỗ
              </span>
              <span className="text-[11px] font-mono font-bold text-amber-300">
                {hold.orderCode}
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1 text-xs">
                <p className="font-bold text-sm text-slate-900 dark:text-white">
                  {catalog.title}
                </p>
                <p className="text-slate-500 text-[11px]">{catalog.venue}</p>
                {selectedShowing && (
                  <p className="text-[11px] text-[#0F766E] dark:text-teal-400 font-medium">
                    {showingTime(selectedShowing)}
                  </p>
                )}
              </div>

              <div className="border-t border-border pt-3 text-xs space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Hạng vé đã khóa chỗ
                </span>
                {catalog.ticketTypes
                  .filter((t) => (quantities[t.id] || 0) > 0)
                  .map((t) => (
                    <div key={t.id} className="flex justify-between text-slate-700 dark:text-slate-300">
                      <span>
                        {t.name} × <strong>{quantities[t.id]}</strong>
                      </span>
                      <span className="font-semibold font-mono">
                        {money((quantities[t.id] || 0) * t.price)}
                      </span>
                    </div>
                  ))}

                <div className="flex justify-between text-slate-500 pt-2 border-t border-border/60">
                  <span>Phí phát hành vé QR</span>
                  <span className="text-emerald-600 font-semibold">0 ₫</span>
                </div>
              </div>

              <div className="ticket-perforation-h pt-4 flex justify-between items-baseline">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Tổng thanh toán
                </span>
                <span className="text-xl font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
                  {money(hold.totalAmount)}
                </span>
              </div>

              <div className="space-y-2.5 pt-1">
                  <Button
                  type="button"
                  variant="default"
                  onClick={checkout}
                  disabled={
                    busy ||
                    (hold.totalAmount > 0 && paymentMethod === "VNPAY" && !vnpayEnabled) ||
                    (hold.totalAmount > 0 &&
                      paymentMethod === "QRPAY" &&
                      (!payosEnabled || hold.totalAmount < 2000))
                  }
                  className="w-full h-11 bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-xs sm:text-sm rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  {hold.totalAmount > 0 && paymentMethod === "VNPAY" ? (
                    <ExternalLink className="h-4 w-4 text-amber-300" />
                  ) : hold.totalAmount > 0 && paymentMethod === "QRPAY" ? (
                    <QrCode className="h-4 w-4 text-amber-300" />
                  ) : (
                    <Zap className="h-4 w-4 text-amber-300 fill-amber-300" />
                  )}
                  {busy
                    ? "Đang xử lý…"
                    : hold.totalAmount === 0
                      ? "Xác nhận vé miễn phí"
                      : paymentMethod === "VNPAY"
                        ? `Thanh toán qua VNPay (${money(hold.totalAmount)})`
                        : paymentMethod === "QRPAY"
                          ? payosQr
                            ? `Hiển thị lại mã VietQR (${money(hold.totalAmount)})`
                            : `Tạo mã VietQR (${money(hold.totalAmount)})`
                          : `Thanh toán ngay (${money(hold.totalAmount)})`}
                </Button>

                <Button
                  variant="outline"
                  className="w-full h-9 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 rounded-xl cursor-pointer"
                  onClick={cancelHold}
                  disabled={busy}
                >
                  Hủy giữ chỗ &amp; chọn lại
                </Button>
              </div>

              <div className="border-t border-border pt-3.5 text-[11px] space-y-1.5 text-slate-500">
                <p className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>Hỗ trợ thanh toán: 1900 6868</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>support@ezticket.vn</span>
                </p>
              </div>
            </div>
          </aside>
        </div>
      ) : (
        /* PHASE 1: TICKET SELECTION BEFORE HOLD */
        <div className="space-y-4">
          {hold && (released || needsReview) && (
            <div
              role="alert"
              className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-200"
            >
              <div>
                <p className="font-bold">
                  {needsReview
                    ? "Giao dịch cần kiểm tra đối soát"
                    : "Đơn giữ chỗ " + hold.orderCode + " đã hết hạn hoặc bị hủy"}
                </p>
                <p className="text-rose-700/80 dark:text-rose-300/80 mt-0.5">
                  {payment?.message ||
                    "Ghế đã được hoàn trả về kho vé. Bạn có thể chọn lại vé bên dưới để tạo phiên giữ chỗ mới."}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={reset}
                className="h-8 text-xs shrink-0 rounded-xl"
              >
                Chọn lại vé
              </Button>
            </div>
          )}

          <div className="grid gap-8 lg:grid-cols-[1fr_340px] items-start">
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

              <div className="space-y-3.5">
                {event.ticketTypes.map((tier) => {
                  const quantity = quantities[tier.id] ?? 0;
                  const available = availableTickets(tier);
                  const selectable = canSelectTickets(event, tier);
                  const maximum = Math.min(tier.maxPerOrder, available);
                  const accentColor = ticketColor(tier.color);

                  return (
                    <div
                      key={tier.id}
                      data-testid={"tier-" + tier.id}
                      style={{ borderLeftColor: accentColor }}
                      className={`bg-white dark:bg-[#132220] rounded-2xl border border-l-4 p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs transition-all ${
                        quantity > 0
                          ? "border-[#0F766E] bg-[#E6F4F1]/30 dark:bg-teal-950/20"
                          : "border-border"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                            {tier.name}
                          </h3>
                          {tier.status === "CLOSED" ? (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] text-[#92400E]">
                              Ngừng bán
                            </span>
                          ) : available === 0 ? (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                              Hết vé
                            </span>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D1FAE5] text-[#065F46]">
                              Đang bán
                            </span>
                          )}
                        </div>
                        <p className="text-base font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
                          {tier.price > 0 ? money(tier.price) : "Miễn phí"}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <span data-testid={"stock-" + tier.id} className="font-medium">
                            {tier.status === "CLOSED"
                              ? "Đã đóng bán"
                              : available > 0
                                ? `Còn lại: ${available} vé`
                                : "Tạm hết vé"}
                          </span>
                          <span>·</span>
                          <span>Tối đa {tier.maxPerOrder} vé/đơn</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={"Giảm vé " + tier.name}
                          disabled={quantity === 0}
                          className="h-10 w-10 sm:h-9 sm:w-9 p-0 rounded-xl"
                          onClick={() =>
                            setQuantities((current) => ({
                              ...current,
                              [tier.id]: Math.max(0, quantity - 1),
                            }))
                          }
                        >
                          <Minus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </Button>
                        <span className="w-7 text-center font-extrabold font-mono text-sm">
                          {quantity}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label={"Tăng vé " + tier.name}
                          disabled={!selectable || quantity >= maximum}
                          className="h-10 w-10 sm:h-9 sm:w-9 p-0 rounded-xl"
                          onClick={() =>
                            setQuantities((current) => ({
                              ...current,
                              [tier.id]: quantity + 1,
                            }))
                          }
                        >
                          <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Perforated Ticket Summary */}
            <aside className="sticky top-20 bg-white dark:bg-[#132220] rounded-2xl border border-border overflow-hidden shadow-md">
              <div className="bg-gradient-to-r from-[#0F766E] to-[#134E4A] px-5 py-3.5 text-white flex items-center gap-2">
                <Ticket className="h-4 w-4 text-amber-300 -rotate-12" />
                <h3 className="font-extrabold text-xs uppercase tracking-wider">
                  Đơn đặt vé
                </h3>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-border">
                  <EventImage
                    src={catalog.bannerUrl}
                    alt={catalog.title}
                    fill={false}
                    width={64}
                    height={48}
                    className="h-12 w-16 rounded-lg object-cover border border-border shrink-0 bg-muted"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-xs text-slate-900 dark:text-white line-clamp-2">
                      {catalog.title}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{catalog.venue}</p>
                  </div>
                </div>

                {count > 0 ? (
                  <div className="space-y-2 text-xs">
                    {event.ticketTypes
                      .filter((t) => (quantities[t.id] ?? 0) > 0)
                      .map((t) => (
                        <div key={t.id} className="flex justify-between text-slate-700 dark:text-slate-300">
                          <span className="truncate pr-2">
                            {t.name} × {quantities[t.id]}
                          </span>
                          <span className="font-mono font-semibold shrink-0">
                            {money((quantities[t.id] ?? 0) * t.price)}
                          </span>
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">Chưa chọn hạng vé nào</p>
                )}

                <div className="ticket-perforation-h pt-4 space-y-2">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Số lượng vé</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {count} vé
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline text-sm font-bold text-slate-900 dark:text-white">
                    <span>Tổng tiền</span>
                    <span className="text-xl font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
                      {money(total)}
                    </span>
                  </div>
                </div>

                <Button
                  className="w-full bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold h-11 rounded-xl shadow-sm cursor-pointer"
                  disabled={!owner || !selectionValid || busy}
                  onClick={createHold}
                >
                  {busy ? "Đang giữ vé…" : "Giữ vé 10 phút"}
                </Button>

                <p className="text-[11px] text-slate-400 text-center">
                  Hệ thống giữ ghế độc quyền trong 10 phút kể từ lúc nhấn nút.
                </p>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Mobile & Tablet Sticky Bottom Bar for Phase 1 & Phase 2 */}
      {!paid && (
        <div
          data-testid="mobile-booking-bar"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#132220]/95 backdrop-blur-md border-t border-border px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-2xl flex items-center justify-between gap-3"
        >
          {hold && holding ? (
            <>
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Giữ chỗ <strong className="font-mono">{hold.orderCode}</strong>
                </p>
                <p className="text-base font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
                  {money(hold.totalAmount)}
                </p>
              </div>
              <Button
                type="button"
                variant="default"
                onClick={checkout}
                disabled={
                  busy ||
                  (hold.totalAmount > 0 && paymentMethod === "VNPAY" && !vnpayEnabled) ||
                  (hold.totalAmount > 0 &&
                    paymentMethod === "QRPAY" &&
                    (!payosEnabled || hold.totalAmount < 2000))
                }
                className="h-11 px-4 bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-xs rounded-xl shrink-0"
              >
                {busy
                  ? "Đang xử lý…"
                  : hold.totalAmount === 0
                    ? "Xác nhận vé miễn phí"
                    : paymentMethod === "VNPAY"
                      ? "Thanh toán VNPay"
                      : paymentMethod === "QRPAY"
                        ? payosQr
                          ? "Hiện lại VietQR"
                          : "Tạo mã VietQR"
                        : "Thanh toán ngay"}
              </Button>
            </>
          ) : (
            <>
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Đã chọn <strong>{count} vé</strong>
                </p>
                <p className="text-base font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
                  {money(total)}
                </p>
              </div>
              <Button
                type="button"
                className="h-11 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-xs rounded-xl shrink-0"
                disabled={!owner || !selectionValid || busy}
                onClick={createHold}
              >
                {busy ? "Đang giữ vé…" : "Giữ vé 10 phút"}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
