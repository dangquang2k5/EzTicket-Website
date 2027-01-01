"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { EventImage } from "@/components/ui/event-image";
import { usePublicEvent } from "@/hooks/use-public-events";
import { useEventInventory } from "@/hooks/use-event-inventory";
import { InventoryStatus } from "@/components/events/inventory-status";
import { OrganizerCard } from "@/components/events/organizer-card";
import { ShowingSelector, showingTime } from "@/components/events/showing-selector";
import { useAuth } from "@/context/auth-context";
import {
  applyInventory,
  availableTickets,
  emptyStockLabel,
  showingLabel,
  startingPrice,
  canSelectTickets,
  defaultShowing,
  forShowing,
  ticketColor,
  type EventView,
} from "@/types/events";
import { Button, buttonVariants } from "@/components/ui/button";
import { isEventPast, normalizeVietnamIso } from "@/lib/utils";
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Minus,
  Plus,
  Ticket,
  ShieldCheck,
  Clock,
  QrCode,
  CheckCircle2,
  Trash2,
} from "lucide-react";

export default function EventDetailClient({ slug }: { slug: string }) {
  const catalog = usePublicEvent(slug);
  const requestedShowing = Number(useSearchParams().get("showing"));
  const { snapshot, live } = useEventInventory(catalog.event?.id);
  const event = catalog.event ? applyInventory(catalog.event, snapshot) : null;
  const [hasFloatingBar, setHasFloatingBar] = useState(false);

  return (
    <div
      className={`min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] text-foreground flex flex-col font-sans transition-colors ${
        hasFloatingBar ? "pb-24 lg:pb-0" : ""
      }`}
    >
      <Navbar />
      {catalog.loading ? (
        <main className="flex-1 container mx-auto max-w-6xl px-4 py-12 space-y-6" role="status">
          <div className="h-72 rounded-3xl bg-white dark:bg-[#132220] border border-border animate-pulse" />
          <p className="text-center text-sm text-slate-500">Đang tải sự kiện…</p>
        </main>
      ) : !event ? (
        <main className="flex-1 p-12 text-center space-y-4">
          <h1 className="text-2xl font-bold">Không tìm thấy sự kiện</h1>
          <p role="alert" className="text-sm text-slate-500">
            {catalog.error ?? "Đường dẫn sự kiện không tồn tại."}
          </p>
          <Link href="/events" className={buttonVariants({ variant: "outline" })}>
            Quay lại danh sách sự kiện
          </Link>
        </main>
      ) : (
        <EventContent
          key={`${event.id}:${requestedShowing}`}
          requestedShowing={requestedShowing}
          catalog={event}
          live={live}
          onFloatingBarChange={setHasFloatingBar}
        />
      )}
      <Footer />
    </div>
  );
}

function EventContent({
  requestedShowing,
  catalog,
  live,
  onFloatingBarChange,
}: {
  catalog: EventView;
  requestedShowing: number;
  live: boolean;
  onFloatingBarChange: (visible: boolean) => void;
}) {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const [showingId, setShowingId] = useState(() =>
    catalog.showings.find(s => s.id === requestedShowing && s.status !== "CANCELLED")?.id
      ?? defaultShowing(catalog)?.id);
  const event = forShowing(catalog, showingId);
  const showing = event.showings.find((s) => s.id === showingId);

  const [quantities, setQuantities] = useState<Record<number, number>>({});

  const isEnded = isEventPast(event.status, event.salesOpen, event.endTime, event.startTime);

  const canBuy = event.ticketTypes.some(t => canSelectTickets(event, t));
  const statusLabel = isEnded ? "Đã kết thúc" : showing ? showingLabel(showing) : "Chưa mở bán";

  const formatDateTime = (isoString?: string) => {
    if (!isoString) return "";
    try {
      const d = new Date(normalizeVietnamIso(isoString));
      const parts = new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour12: false,
      }).formatToParts(d);
      const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "--";
      return `${get("hour")}:${get("minute")} · ${get("day")}/${get("month")}/${get("year")}`;
    } catch {
      return isoString;
    }
  };

  const handleQuantityChange = (tierId: number, delta: number, max: number) => {
    setQuantities((prev) => {
      const current = prev[tierId] || 0;
      const next = Math.max(0, Math.min(max, current + delta));
      return { ...prev, [tierId]: next };
    });
  };

  const selectedTiers = event.ticketTypes
    .map((t) => {
      const maxAllowed = canSelectTickets(event, t)
        ? Math.min(t.maxPerOrder, availableTickets(t))
        : 0;
      const count = Math.max(0, Math.min(quantities[t.id] || 0, maxAllowed));
      return {
        ...t,
        count,
        subtotal: count * t.price,
      };
    })
    .filter((t) => t.count > 0);

  const totalTickets = selectedTiers.reduce((acc, t) => acc + t.count, 0);
  const totalPrice = selectedTiers.reduce((acc, t) => acc + t.subtotal, 0);

  useEffect(() => {
    onFloatingBarChange(totalTickets > 0);
    return () => onFloatingBarChange(false);
  }, [totalTickets, onFloatingBarChange]);

  const handleProceedBooking = () => {
    const params = new URLSearchParams();
    if (showingId) params.set("showing", String(showingId));
    const firstSelected = selectedTiers[0];
    if (firstSelected) params.set("tier", String(firstSelected.id));
    if (selectedTiers.length > 0) {
      params.set("items", selectedTiers.map((t) => `${t.id}:${t.count}`).join(","));
    }
    const targetUrl = `/booking/${event.slug}?${params.toString()}`;
    if (!isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(targetUrl)}`);
      return;
    }
    router.push(targetUrl);
  };

  const scrollToTickets = () => {
    document.getElementById("ticket-selection")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <>
      {/* STAGE HERO WITH POSTER & TICKET SUMMARY */}
      <section className="relative bg-gradient-to-br from-[#051C1A] via-[#0B3B36] to-[#0F766E] text-white py-8 sm:py-12 px-4 sm:px-6 border-b border-teal-900/50 overflow-hidden">
        <div className="pointer-events-none absolute -top-24 right-10 h-80 w-80 rounded-full bg-amber-400/15 blur-3xl" />

        <div className="container mx-auto max-w-6xl space-y-5 relative z-10">
          <Link
            href="/events"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-100/80 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Tất cả sự kiện
          </Link>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
            {/* Event Poster */}
            <div className="lg:col-span-5">
              <div
                className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-white/20 bg-gradient-to-br from-[#072623] via-[#0B3B36] to-[#0F766E] shadow-2xl"
                style={{ backgroundImage: "url('/event-placeholder.svg')", backgroundSize: "cover", backgroundPosition: "center" }}
              >
                <EventImage
                  src={event.bannerUrl}
                  alt={event.title}
                  priority
                  className="object-cover"
                />
              </div>
            </div>

            {/* Event Metadata & Ticket Callout */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-white/15 backdrop-blur-md text-white border border-white/15">
                  {event.category.name}
                </span>
                {catalog.showings.length > 1 && (
                  <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-black/30 text-amber-200 border border-white/15">
                    {catalog.showings.length} suất diễn
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                    canBuy
                      ? "bg-[#D1FAE5] text-[#065F46]"
                      : isEnded
                        ? "bg-slate-700/90 text-slate-100"
                        : "bg-amber-200 text-amber-950"
                  }`}
                >
                  {canBuy && <span className="h-1.5 w-1.5 rounded-full bg-[#065F46] animate-pulse" />}
                  {statusLabel.toUpperCase()}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight">
                {event.title}
              </h1>

              {event.organizer?.name && (
                <p className="text-xs sm:text-sm text-teal-100/85 font-medium">
                  Đơn vị tổ chức: <strong className="text-white">{event.organizer.name}</strong>
                </p>
              )}

              <div className="space-y-2 pt-1 text-xs sm:text-sm text-teal-50/95">
                <div className="flex items-start gap-2.5">
                  <Calendar className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                  <span>
                    {showing ? showingTime(showing) : formatDateTime(event.startTime)}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin className="h-4 w-4 text-teal-300 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-white">
                      {event.venue}
                      {event.city && !event.venue.includes(event.city) ? ` · ${event.city}` : ""}
                    </p>
                    {event.address && event.address !== event.venue && (
                      <p className="text-xs text-teal-100/80">{event.address}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Price & Quick Scroll CTA */}
              <div className="pt-4 mt-2 border-t border-dashed border-white/20 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-xs text-teal-200/80 block">Giá vé của suất đang chọn từ</span>
                  <strong className="text-2xl sm:text-3xl font-extrabold font-mono text-amber-300">
                    {startingPrice(event.minPrice, canBuy, event.ticketTypes.length > 0)}
                  </strong>
                </div>

                {canBuy && (
                  <button
                    type="button"
                    onClick={scrollToTickets}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg transition-all cursor-pointer"
                  >
                    <Ticket className="h-4 w-4" />
                    <span>Chọn hạng vé</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}
      <main className="container mx-auto max-w-6xl flex-1 px-4 sm:px-6 py-8 pb-24 lg:pb-12">
        <div className="grid gap-8 lg:grid-cols-[1fr_360px] items-start">
          {/* Left Column */}
          <div className="space-y-6 min-w-0">
            {/* Suất diễn selector */}
            {catalog.showings.length > 1 && (
              <ShowingSelector
                showings={catalog.showings}
                selectedId={showingId}
                onChange={(id) => {
                  setShowingId(id);
                  setQuantities({});
                }}
              />
            )}

            {/* Chọn hạng vé */}
            <section
              id="ticket-selection"
              className="scroll-mt-20 bg-white dark:bg-[#132220] rounded-2xl border border-border p-5 sm:p-6 space-y-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Ticket className="h-4.5 w-4.5 text-[#0F766E] dark:text-teal-400" />
                    <span>Bảng giá &amp; Chọn hạng vé</span>
                  </h2>
                  <div className="mt-1">
                    <InventoryStatus live={live} />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                {event.ticketTypes.map((tier) => {
                  const available = availableTickets(tier);
                  const selectable = canSelectTickets(event, tier);
                  const maxAllowed = selectable ? Math.min(tier.maxPerOrder, available) : 0;
                  const quantity = Math.max(0, Math.min(quantities[tier.id] || 0, maxAllowed));
                  const soldCount = tier.soldQuantity ?? 0;
                  const totalCount = tier.totalQuantity || available + soldCount;
                  const percentSold =
                    totalCount > 0 ? Math.min(100, Math.round((soldCount / totalCount) * 100)) : 0;
                  const accentColor = ticketColor(tier.color);

                  return (
                    <article
                      key={tier.id}
                      data-testid={"tier-" + tier.id}
                      style={{ borderLeftColor: accentColor }}
                      className={`rounded-2xl border border-l-4 p-4 sm:p-5 space-y-3.5 transition-all ${
                        quantity > 0
                          ? "border-[#0F766E] bg-[#E6F4F1]/35 dark:bg-teal-950/25 shadow-xs"
                          : "border-border bg-white dark:bg-[#0B1615]/50 hover:border-[#0F766E]/40"
                      }`}
                    >
                      {/* Row 1: Tier Name, Status Badge, Price */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                              {tier.name}
                            </h3>
                            {tier.status === "CLOSED" ? (
                              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] text-[#92400E]">
                                Ngừng bán
                              </span>
                            ) : available === 0 ? (
                              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                {emptyStockLabel(tier)}
                              </span>
                            ) : (
                              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#D1FAE5] text-[#065F46]">
                                Đang bán
                              </span>
                            )}
                          </div>
                          {tier.zone && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Khu vực: <span className="font-medium text-slate-700 dark:text-slate-300">{tier.zone}</span>
                            </p>
                          )}
                        </div>

                        <strong className="text-base sm:text-lg font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
                          {tier.price > 0 ? `${tier.price.toLocaleString("vi-VN")} ₫` : "Miễn phí"}
                        </strong>
                      </div>

                      {/* Optional Benefits / Description */}
                      {(tier.benefits.length > 0 || tier.description) && (
                        <div className="flex flex-wrap gap-1.5">
                          {tier.benefits.length > 0 ? (
                            tier.benefits.map((b, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#F7F5F0] dark:bg-slate-800/80 text-[11px] text-slate-600 dark:text-slate-300"
                              >
                                <CheckCircle2 className="h-3 w-3 text-[#0F766E] dark:text-teal-400 shrink-0" />
                                {b}
                              </span>
                            ))
                          ) : (
                            <p className="text-xs text-slate-500 dark:text-slate-400">{tier.description}</p>
                          )}
                        </div>
                      )}

                      {/* Row 2: Progress bar & stock */}
                      <div className="space-y-1.5">
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: `${percentSold}%`, backgroundColor: accentColor }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>
                            Đã bán {soldCount}/{totalCount}
                          </span>
                          <span
                            data-testid={"stock-" + tier.id}
                            className="font-semibold text-slate-700 dark:text-slate-200"
                          >
                            {tier.status === "CLOSED"
                              ? "Đã đóng bán"
                              : available > 0
                                ? `Còn ${available} vé`
                                : emptyStockLabel(tier)}
                          </span>
                        </div>
                      </div>

                      {/* Row 3: Max per order, Direct Buy Link & Quantity Stepper */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-dashed border-border/80">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Tối đa {tier.maxPerOrder} vé/đơn
                          </span>
                          {selectable && (
                            <Link
                              href={`/booking/${event.slug}?showing=${tier.showingId ?? showingId}&tier=${tier.id}`}
                              className="text-xs font-bold text-[#0F766E] dark:text-teal-400 hover:underline"
                            >
                              Chọn mua vé này
                            </Link>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-label={"Giảm vé " + tier.name}
                            disabled={quantity === 0}
                            onClick={() => handleQuantityChange(tier.id, -1, maxAllowed)}
                            className="h-10 w-10 sm:h-8 sm:w-8 rounded-xl border border-border bg-white dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-[#0F766E] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <Minus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                          </button>
                          <span className="w-7 text-center text-sm font-extrabold font-mono">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={"Tăng vé " + tier.name}
                            disabled={!selectable || quantity >= maxAllowed}
                            onClick={() => handleQuantityChange(tier.id, 1, maxAllowed)}
                            className="h-10 w-10 sm:h-8 sm:w-8 rounded-xl border border-border bg-white dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-[#0F766E] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Giới thiệu sự kiện */}
            <section className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-5 sm:p-6 space-y-4 shadow-xs">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white pb-2.5 border-b border-border">
                Giới thiệu chi tiết sự kiện
              </h2>
              <div
                className="event-html text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
                dangerouslySetInnerHTML={{ __html: event.longDescription || event.description }}
              />

              {/* Event Attendance Guidelines */}
              <div className="mt-4 pt-4 border-t border-border/70 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F7F5F0]/80 dark:bg-[#0B1615]/60 flex items-start gap-2.5">
                  <QrCode className="h-4 w-4 text-[#0F766E] dark:text-teal-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-foreground">Check-in bằng mã QR</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Xuất trình mã QR trên điện thoại hoặc bản in PDF tại cổng soát vé.
                    </p>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F5F0]/80 dark:bg-[#0B1615]/60 flex items-start gap-2.5">
                  <Clock className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-foreground">Mở cổng trước 60 phút</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Vui lòng có mặt sớm để làm thủ tục soát vé và ổn định vị trí.
                    </p>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F5F0]/80 dark:bg-[#0B1615]/60 flex items-start gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-foreground">Bảo mật mã vé</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Mỗi vé chỉ có hiệu lực cho 01 người vào cổng đúng suất diễn.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Ban tổ chức */}
            <OrganizerCard organizer={event.organizer} />
          </div>

          {/* Right Column: Sticky Perforated Ticket Summary */}
          <aside className="sticky top-20 bg-white dark:bg-[#132220] rounded-2xl border border-border overflow-hidden shadow-md">
            {/* Ticket Top Header */}
            <div className="bg-gradient-to-r from-[#0F766E] to-[#134E4A] px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ticket className="h-4 w-4 text-amber-300 -rotate-12" />
                <h2 className="text-sm font-extrabold tracking-wide uppercase">
                  Tóm tắt vé chọn
                </h2>
              </div>
              {totalTickets > 0 && (
                <button
                  type="button"
                  onClick={() => setQuantities({})}
                  className="text-[11px] text-teal-100 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" /> Xóa chọn
                </button>
              )}
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                  {event.title}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Calendar className="h-3 w-3 text-[#0F766E] shrink-0" />
                  <span>{showing ? showingTime(showing) : formatDateTime(event.startTime)}</span>
                </p>
              </div>

              {/* Selected items list */}
              {selectedTiers.length > 0 ? (
                <div className="border-t border-border pt-3 space-y-2.5 text-xs">
                  {selectedTiers.map((item) => (
                    <div
                      key={item.id}
                      className="flex justify-between items-center gap-2 p-2.5 rounded-xl bg-[#F7F5F0]/80 dark:bg-[#0B1615]/60"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.count} vé ×{" "}
                          {item.price > 0 ? `${item.price.toLocaleString("vi-VN")} ₫` : "Miễn phí"}
                        </p>
                      </div>
                      <span className="font-extrabold font-mono text-slate-900 dark:text-white shrink-0">
                        {item.subtotal > 0 ? `${item.subtotal.toLocaleString("vi-VN")} ₫` : "0 ₫"}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="border-t border-border pt-4 pb-1 text-center space-y-1.5">
                  <Ticket className="h-7 w-7 text-slate-300 dark:text-slate-700 mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Chưa có hạng vé nào được chọn
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Nhấn nút <strong>+</strong> ở bảng giá bên trái để chọn số lượng vé
                  </p>
                </div>
              )}

              {/* Perforated Totals */}
              <div className="ticket-perforation-h pt-4 space-y-2 text-xs">
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>Số lượng đã chọn</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {totalTickets} vé
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-1">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    Tổng cộng
                  </span>
                  <span className="text-xl font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
                    {totalPrice.toLocaleString("vi-VN")} ₫
                  </span>
                </div>
              </div>

              {/* Action CTA */}
              <div className="pt-1 space-y-2.5">
                <Button
                  disabled={totalTickets === 0}
                  onClick={handleProceedBooking}
                  className="w-full h-11 bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-xs sm:text-sm rounded-xl shadow-sm cursor-pointer"
                >
                  {!isAuthenticated ? "Đăng nhập để đặt vé" : "Tiến hành giữ chỗ & đặt vé"}
                </Button>

                <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                  Vé sẽ được khóa giữ chỗ riêng cho bạn trong <strong>10 phút</strong> để hoàn tất thanh toán.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile Floating Checkout Bar */}
      {totalTickets > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#132220]/95 backdrop-blur-md border-t border-border px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-2xl flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Đã chọn <strong>{totalTickets} vé</strong>
            </p>
            <p className="text-base font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
              {totalPrice.toLocaleString("vi-VN")} ₫
            </p>
          </div>
          <Button
            onClick={handleProceedBooking}
            className="h-11 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-xs rounded-xl"
          >
            {!isAuthenticated ? "Đăng nhập đặt vé" : "Tiến hành đặt vé"}
          </Button>
        </div>
      )}
    </>
  );
}
