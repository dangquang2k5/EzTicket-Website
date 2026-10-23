"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountdownTimer } from "@/components/booking/countdown-timer";
import { InventoryStatus } from "@/components/events/inventory-status";
import { OrganizerCard } from "@/components/events/organizer-card";
import { ShowingSelector } from "@/components/events/showing-selector";
import { useAuth } from "@/context/auth-context";
import { usePublicEvent } from "@/hooks/use-public-events";
import { useEventInventory } from "@/hooks/use-event-inventory";
import { api } from "@/lib/api";
import { applyInventory, availableTickets, canSelectTickets, defaultShowing, forShowing, ticketColor, type EventView } from "@/types/events";
import { toast } from "sonner";

interface Hold {
  orderId: number; orderCode: string; totalAmount: number; serverTime: string; expiresAt: string;
}
interface Payment {
  orderStatus: string; paymentStatus: string | null; totalAmount: number; message: string;
}
interface StoredBooking { owner: string; hold: Hold; quantities: Record<number, number>; showingId: number }
const money = (amount: number) => amount.toLocaleString("vi-VN") + " ₫";

function storedBooking(key: string, owner: string): StoredBooking | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null") as StoredBooking | null;
    return value?.owner === owner && Number.isSafeInteger(value.hold?.orderId)
      && Number.isFinite(Date.parse(value.hold.expiresAt)) ? value : null;
  } catch { return null; }
}
function saveBooking(key: string, value: StoredBooking | null) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch { /* A storage restriction must not hide a hold already committed by the server. */ }
}

export default function BookingClient({ slug }: { slug: string }) {
  const catalog = usePublicEvent(slug);
  const params = useSearchParams();
  const auth = useAuth();
  const { snapshot, live, refresh } = useEventInventory(catalog.event?.id);
  const event = catalog.event ? applyInventory(catalog.event, snapshot) : null;
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="container mx-auto max-w-5xl flex-1 px-4 py-10 space-y-6">
        {catalog.loading || auth.isLoading ? <p role="status">Đang tải phiên đặt vé…</p>
          : !event ? <p role="alert">{catalog.error ?? "Không tìm thấy sự kiện."}</p>
          : <BookingForm key={event.id + ":" + (auth.user?.email ?? "")} event={event}
              initialTierId={Number(params.get("tier"))} owner={auth.user?.email ?? ""}
              initialShowingId={Number(params.get("showing"))}
              live={live} refresh={refresh} />}
      </main>
      <Footer />
    </div>
  );
}

function BookingForm({ event: catalog, initialTierId, initialShowingId, owner, live, refresh }: {
  event: EventView; initialTierId: number; initialShowingId: number; owner: string; live: boolean; refresh: () => Promise<void>;
}) {
  const storageKey = "ezticket_booking_" + catalog.id;
  // This component mounts only after the browser has loaded the event.
  const [initial] = useState(() => storedBooking(storageKey, owner));
  const [showingId, setShowingId] = useState(() => {
    const restored = initial?.showingId ?? catalog.ticketTypes.find(t => (initial?.quantities[t.id] ?? 0) > 0)?.showingId;
    return catalog.showings.find(s => s.id === restored)?.id
      ?? catalog.showings.find(s => s.id === initialShowingId)?.id
      ?? catalog.ticketTypes.find(t => t.id === initialTierId)?.showingId
      ?? defaultShowing(catalog)?.id;
  });
  const event = forShowing(catalog, showingId);
  const [quantities, setQuantities] = useState<Record<number, number>>(() => {
    if (initial) return initial.quantities;
    const tier = event.ticketTypes.find(tier => tier.id === initialTierId);
    return tier && canSelectTickets(event, tier) ? { [tier.id]: 1 } : {};
  });
  const [hold, setHold] = useState<Hold | null>(initial?.hold ?? null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const requestRunning = useRef(false);

  useEffect(() => {
    if (!hold || !owner) return;
    let disposed = false;
    let checking = false;
    const check = async () => {
      if (checking || disposed) return;
      checking = true;
      try {
        const result = await api.get<Payment>("/payments/orders/" + hold.orderId);
        if (!disposed) setPayment(current => current?.orderStatus === "PAID" && current.paymentStatus === "SUCCEEDED" ? current : result);
      } catch { /* Keep the reservation visible while reconnecting. */ }
      finally { checking = false; }
    };
    const first = window.setTimeout(() => { void check(); }, 0);
    const timer = window.setInterval(() => { void check(); }, 3000);
    return () => { disposed = true; clearTimeout(first); clearInterval(timer); };
  }, [hold, owner]);

  const count = Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0);
  const total = event.ticketTypes.reduce((sum, tier) => sum + (quantities[tier.id] ?? 0) * tier.price, 0);
  const selectionValid = count > 0 && Object.entries(quantities).every(([id, quantity]) =>
    quantity === 0 || event.ticketTypes.some(tier => tier.id === Number(id))) && event.ticketTypes.every(tier => {
    const quantity = quantities[tier.id] ?? 0;
    return quantity === 0 || (canSelectTickets(event, tier)
      && quantity <= Math.min(tier.maxPerOrder, availableTickets(tier)));
  });
  const paid = payment?.orderStatus === "PAID" && payment.paymentStatus === "SUCCEEDED";
  const needsReview = payment?.paymentStatus === "REVIEW_REQUIRED";
  const released = expired || ["CANCELLED", "EXPIRED"].includes(payment?.orderStatus ?? "")
    || payment?.paymentStatus === "FAILED";
  const holding = !!hold && !!payment && payment.orderStatus === "HOLDING"
    && !released && !needsReview && !paid;

  const createHold = async () => {
    if (!owner) { toast.error("Vui lòng đăng nhập trước khi giữ vé."); return; }
    if (!selectionValid || !showingId || requestRunning.current) return;
    requestRunning.current = true;
    setBusy(true);
    try {
      const result = await api.post<Hold>("/bookings/hold", {
        items: Object.entries(quantities).filter(([, quantity]) => quantity > 0)
          .map(([ticketTypeId, quantity]) => ({ ticketTypeId: Number(ticketTypeId), quantity })),
      });
      setHold(result);
      setPayment({ orderStatus: "HOLDING", paymentStatus: null, totalAmount: result.totalAmount, message: "" });
      setExpired(false);
      saveBooking(storageKey, { owner, hold: result, quantities, showingId });
      toast.success("Đã giữ vé. Hãy hoàn tất thanh toán trước khi hết hạn.");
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
        requestRunning.current = false;
        setBusy(false);
        void refresh().catch(() => {});
        return;
      }
      const result = await api.post<{ paymentUrl: string }>("/payments/vnpay/orders/" + hold.orderId + "/checkout", {});
      window.location.assign(result.paymentUrl);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể kết nối cổng thanh toán.");
      requestRunning.current = false;
      setBusy(false);
    }
  };

  const reset = () => {
    saveBooking(storageKey, null);
    setHold(null); setPayment(null); setExpired(false);
    setQuantities({});
    void refresh().catch(() => {});
  };

  return (
    <>
      <Link href={"/events/" + event.slug} className="text-sm text-primary">← Thông tin sự kiện</Link>
      <h1 className="text-2xl font-bold">{event.title}</h1>
      <p className="text-sm text-muted-foreground">{event.venue} · {event.address || event.city}</p>
      <ShowingSelector showings={catalog.showings} selectedId={showingId} disabled={!!hold || busy}
        onChange={id => { setShowingId(id); setQuantities({}); }} />
      <InventoryStatus live={live} />
      {!owner && <p className="rounded-xl border p-4">Bạn cần <Link className="text-primary underline" href="/login">đăng nhập</Link> để giữ vé.</p>}

      {paid ? (
        <Card><CardHeader><CardTitle>{hold?.totalAmount === 0 ? "Đặt vé miễn phí thành công" : "Thanh toán thành công"}</CardTitle></CardHeader><CardContent className="space-y-4">
          <p>Đơn {hold?.orderCode} đã thanh toán và được phát hành vé.</p>
          <Link href="/my-tickets" className={buttonVariants()}>Xem vé của tôi</Link>
          <Button variant="outline" onClick={reset}>Đặt thêm vé</Button>
        </CardContent></Card>
      ) : hold ? (
        <Card><CardHeader><CardTitle>Đơn giữ chỗ {hold.orderCode}</CardTitle></CardHeader><CardContent className="space-y-5">
          <p>Đã giữ {count} vé · Tổng thanh toán: <strong>{money(hold.totalAmount)}</strong></p>
          {needsReview ? <p role="alert" className="text-amber-600">{payment?.message || "Giao dịch đang chờ đối soát. Vui lòng liên hệ hỗ trợ trước khi thanh toán tiếp."}</p>
            : released ? <p role="alert" className="text-destructive">Phiên giữ chỗ đã kết thúc. Bạn có thể chọn vé và tạo đơn mới.</p>
            : <CountdownTimer key={hold.orderId} expiresAt={hold.expiresAt} onExpire={() => setExpired(true)} />}
          {!payment && <p role="status">Đang kiểm tra trạng thái đơn…</p>}
          {holding && <Button disabled={busy} onClick={checkout}>{busy
            ? hold.totalAmount === 0 ? "Đang xác nhận…" : "Đang chuyển tới cổng thanh toán…"
            : hold.totalAmount === 0 ? "Xác nhận vé miễn phí" : "Thanh toán qua VNPay"}</Button>}
          {released && !needsReview && <Button onClick={reset}>Chọn vé lại</Button>}
          <p className="text-xs text-muted-foreground">Vé sẽ được cấp cho tài khoản {owner}. Việc quay lại trang này không gia hạn thời gian giữ chỗ.</p>
        </CardContent></Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="space-y-4">
            {event.ticketTypes.map(tier => {
              const quantity = quantities[tier.id] ?? 0;
              const available = availableTickets(tier);
              const selectable = canSelectTickets(event, tier);
              const maximum = Math.min(tier.maxPerOrder, available);
              return (
                <Card key={tier.id} data-testid={"tier-" + tier.id} className="border-l-4" style={{ borderLeftColor: ticketColor(tier.color) }}><CardContent className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-semibold">{tier.name}</h2>
                    <p>{money(tier.price)}</p>
                    <p className="text-xs text-muted-foreground">Khu vực: {tier.zone}</p>
                    {tier.description && <div className="event-html text-xs text-muted-foreground" dangerouslySetInnerHTML={{ __html: tier.description }} />}
                    <p className="text-sm text-muted-foreground" data-testid={"stock-" + tier.id}>
                      {tier.status === "CLOSED" ? "Đã đóng bán" : available > 0 ? "Còn lại: " + available + " vé" : "Tạm hết vé"}
                    </p>
                    <p className="text-xs text-muted-foreground">Tối đa {tier.maxPerOrder} vé mỗi đơn</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Button variant="outline" aria-label={"Giảm vé " + tier.name} disabled={quantity === 0}
                      onClick={() => setQuantities(current => ({ ...current, [tier.id]: Math.max(0, quantity - 1) }))}>−</Button>
                    <span className="w-6 text-center">{quantity}</span>
                    <Button aria-label={"Tăng vé " + tier.name} disabled={!selectable || quantity >= maximum}
                      onClick={() => setQuantities(current => ({ ...current, [tier.id]: quantity + 1 }))}>+</Button>
                  </div>
                </CardContent></Card>
              );
            })}
            {!event.salesOpen && <p role="alert">Suất diễn hiện không mở bán.</p>}
          </div>
          <Card className="h-fit"><CardHeader><CardTitle>Đơn đặt vé</CardTitle></CardHeader><CardContent className="space-y-4">
            <p>{count} vé</p><p className="text-xl font-bold">{money(total)}</p>
            {count > 0 && !selectionValid && <p role="alert" className="text-sm text-destructive">Số vé còn lại vừa thay đổi. Vui lòng điều chỉnh lựa chọn.</p>}
            <Button className="w-full" disabled={!owner || !selectionValid || busy} onClick={createHold}>
              {busy ? "Đang giữ vé…" : "Giữ vé 10 phút"}
            </Button>
          </CardContent></Card>
        </div>
      )}
      <OrganizerCard organizer={event.organizer} />
    </>
  );
}
