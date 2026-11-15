"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { usePublicEvent } from "@/hooks/use-public-events";
import { useEventInventory } from "@/hooks/use-event-inventory";
import { InventoryStatus } from "@/components/events/inventory-status";
import { OrganizerCard } from "@/components/events/organizer-card";
import { ShowingSelector, showingTime } from "@/components/events/showing-selector";
import { useAuth } from "@/context/auth-context";
import { applyInventory, availableTickets, canSelectTickets, defaultShowing, forShowing, type EventView } from "@/types/events";
import { Button, buttonVariants } from "@/components/ui/button";
import { ArrowLeft, Minus, Plus } from "lucide-react";

export default function EventDetailClient({ slug }: { slug: string }) {
  const catalog = usePublicEvent(slug);
  const { snapshot, live } = useEventInventory(catalog.event?.id);
  const event = catalog.event ? applyInventory(catalog.event, snapshot) : null;

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] text-foreground flex flex-col font-sans transition-colors">
      <Navbar />
      {catalog.loading ? (
        <main className="flex-1 p-12 text-center text-sm text-slate-500" role="status">
          Đang tải sự kiện…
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
        <EventContent key={event.id} catalog={event} live={live} />
      )}
      <Footer />
    </div>
  );
}

function EventContent({ catalog, live }: { catalog: EventView; live: boolean }) {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const [showingId, setShowingId] = useState(() => defaultShowing(catalog)?.id);
  const event = forShowing(catalog, showingId);
  const showing = event.showings.find((s) => s.id === showingId);

  // Selected quantities for each tier
  const [quantities, setQuantities] = useState<Record<number, number>>({});

  const formatDateTime = (isoString?: string) => {
    if (!isoString) return "";
    try {
      const d = new Date(isoString);
      const hours = String(d.getHours()).padStart(2, "0");
      const minutes = String(d.getMinutes()).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      return `${hours}:${minutes} · ${day}/${month}/${year}`;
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
    .filter((t) => (quantities[t.id] || 0) > 0)
    .map((t) => ({
      ...t,
      count: quantities[t.id],
      subtotal: (quantities[t.id] || 0) * t.price,
    }));

  const totalTickets = selectedTiers.reduce((acc, t) => acc + t.count, 0);
  const totalPrice = selectedTiers.reduce((acc, t) => acc + t.subtotal, 0);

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

  return (
    <>
      {/* Top Banner (Screenshot 2: Gradient Teal to Orange) */}
      <section className="bg-gradient-to-r from-[#0F766E] via-[#0F766E] to-[#E39031] text-white py-10 px-4 sm:px-6 shadow-sm">
        <div className="container mx-auto max-w-6xl space-y-4">
          <Link
            href="/events"
            className="inline-flex items-center gap-1.5 text-xs text-white/80 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Khám phá sự kiện
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium bg-black/30 backdrop-blur-xs text-white">
              {event.category.name}
            </span>
            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#D1FAE5] text-[#065F46]">
              {event.salesOpen ? "Đang bán" : "Ngừng bán"}
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            {event.title}
          </h1>

          <div className="flex flex-wrap items-center gap-y-1 gap-x-6 text-xs text-white/90 font-medium">
            <p>Bắt đầu: {formatDateTime(showing?.startTime || event.startTime)}</p>
            {showing?.endTime && <p>Kết thúc: {formatDateTime(showing.endTime)}</p>}
            <p>Địa điểm: {event.venue} {event.city ? `· ${event.city}` : ""}</p>
            {event.address && <p>{event.address}</p>}
          </div>
        </div>
      </section>

      {/* Main Content Layout */}
      <main className="container mx-auto max-w-6xl flex-1 px-4 py-8">
        <div className="grid gap-8 lg:grid-cols-[1fr_360px] items-start">
          {/* Left Column: Event Intro & Tier Selection */}
          <div className="space-y-6">
            {/* Suất diễn nếu có nhiều suất */}
            {catalog.showings.length > 1 && (
              <div className="bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Chọn suất diễn
                </h3>
                <ShowingSelector
                  showings={catalog.showings}
                  selectedId={showingId}
                  onChange={(id) => {
                    setShowingId(id);
                    setQuantities({});
                  }}
                />
              </div>
            )}

            {/* Giới thiệu sự kiện (Screenshot 2) */}
            <div className="bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xs">
              <h2 className="text-base font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
                Giới thiệu sự kiện
              </h2>
              <div
                className="event-html text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
                dangerouslySetInnerHTML={{ __html: event.longDescription || event.description }}
              />
            </div>

            {/* Chọn hạng vé (Screenshot 2 & S1) */}
            <div className="bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Chọn hạng vé
                </h2>
                <InventoryStatus live={live} />
              </div>

              <div className="space-y-4">
                {event.ticketTypes.map((tier) => {
                  const available = availableTickets(tier);
                  const selectable = canSelectTickets(event, tier);
                  const quantity = quantities[tier.id] || 0;
                  const maxAllowed = Math.min(tier.maxPerOrder, available);
                  const soldCount = tier.soldQuantity ?? 0;
                  const totalCount = tier.totalQuantity || (available + soldCount);
                  const percentSold = totalCount > 0 ? Math.min(100, Math.round((soldCount / totalCount) * 100)) : 0;

                  return (
                    <article
                      key={tier.id}
                      data-testid={"tier-" + tier.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-white dark:bg-slate-900/40"
                    >
                      {/* Row 1: Name, Badge, Price */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                            {tier.name}
                          </h3>
                          {tier.status === "CLOSED" ? (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FEF3C7] text-[#92400E]">
                              Ngừng bán
                            </span>
                          ) : available === 0 ? (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-800">
                              Hết vé
                            </span>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#D1FAE5] text-[#065F46]">
                              Đang bán
                            </span>
                          )}
                        </div>

                        <strong className="text-base font-bold text-[#0F766E] dark:text-teal-400">
                          {tier.price > 0 ? `${tier.price.toLocaleString("vi-VN")}đ` : "Miễn phí"}
                        </strong>
                      </div>

                      {/* Row 2: Progress bar & sold count */}
                      <div className="space-y-1">
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-[#0F766E] h-full rounded-full transition-all duration-300"
                            style={{ width: `${percentSold}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>
                            Đã bán {soldCount}/{totalCount}
                          </span>
                          <span data-testid={"stock-" + tier.id}>
                            {tier.status === "CLOSED" ? "Đã đóng bán" : available > 0 ? `Còn ${available} vé` : "Tạm hết vé"}
                          </span>
                        </div>
                      </div>

                      {/* Row 3: Max per order & Counter buttons */}
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-3">
                          <span className="text-[11px] text-slate-500">
                            Tối đa {tier.maxPerOrder} vé mỗi đơn hàng
                          </span>
                          {selectable && (
                            <Link
                              href={`/booking/${event.slug}?showing=${tier.showingId ?? showingId}&tier=${tier.id}`}
                              className="text-[11px] font-semibold text-[#0F766E] dark:text-teal-400 hover:underline"
                            >
                              Chọn mua vé này
                            </Link>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            aria-label={"Giảm vé " + tier.name}
                            disabled={quantity === 0}
                            onClick={() => handleQuantityChange(tier.id, -1, maxAllowed)}
                            className="h-7 w-7 rounded-md border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-5 text-center text-xs font-semibold">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={"Tăng vé " + tier.name}
                            disabled={!selectable || quantity >= maxAllowed}
                            onClick={() => handleQuantityChange(tier.id, 1, maxAllowed)}
                            className="h-7 w-7 rounded-md border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Ban tổ chức */}
            <OrganizerCard organizer={event.organizer} />
          </div>

          {/* Right Column: Sticky Tóm tắt đơn hàng (Screenshot 2) */}
          <aside className="sticky top-20 bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-100 dark:border-slate-800">
              Tóm tắt đơn hàng
            </h2>

            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {event.title}
              </p>
              <p className="text-[11px] text-slate-500">
                {showing ? showingTime(showing) : formatDateTime(event.startTime)}
              </p>
            </div>

            {/* Selected items list */}
            {selectedTiers.length > 0 ? (
              <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2 text-xs">
                {selectedTiers.map((item) => (
                  <div key={item.id} className="flex justify-between items-center text-slate-700 dark:text-slate-300">
                    <div>
                      <p className="font-medium">{item.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.count} × {item.price.toLocaleString("vi-VN")}đ
                      </p>
                    </div>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.subtotal.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-400 italic">
                Chưa có vé nào được chọn
              </div>
            )}

            {/* Pricing totals */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Tạm tính {totalTickets > 0 ? `(${totalTickets} vé)` : ""}</span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {totalPrice.toLocaleString("vi-VN")}đ
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-1">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Tổng tiền
                </span>
                <span className="text-xl font-bold text-[#0F766E] dark:text-teal-400">
                  {totalPrice.toLocaleString("vi-VN")}đ
                </span>
              </div>
            </div>

            {/* Action CTA Button */}
            <div className="pt-2 space-y-2">
              <Button
                disabled={totalTickets === 0}
                onClick={handleProceedBooking}
                className="w-full h-11 bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-xs rounded-md shadow-sm"
              >
                {!isAuthenticated ? "Đăng nhập để đặt vé" : "Tiến hành đặt vé"}
              </Button>

              <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                {!isAuthenticated
                  ? "Đăng nhập để tiếp tục. Vé chỉ được giữ 10 phút sau khi tạo đơn."
                  : "Vé chỉ được giữ 10 phút sau khi tạo đơn."}
              </p>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
