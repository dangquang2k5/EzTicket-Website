"use client";

import { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { usePublicEvent } from "@/hooks/use-public-events";
import { useEventInventory } from "@/hooks/use-event-inventory";
import { InventoryStatus } from "@/components/events/inventory-status";
import { OrganizerCard } from "@/components/events/organizer-card";
import { ShowingSelector, showingTime } from "@/components/events/showing-selector";
import { applyInventory, availableTickets, canSelectTickets, defaultShowing, forShowing, ticketColor, type EventView } from "@/types/events";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Calendar, MapPin, Ticket, ArrowLeft, ArrowRight } from "lucide-react";

export default function EventDetailClient({ slug }: { slug: string }) {
  const catalog = usePublicEvent(slug);
  const { snapshot, live } = useEventInventory(catalog.event?.id);
  const event = catalog.event ? applyInventory(catalog.event, snapshot) : null;
  return <div className="min-h-screen bg-background text-foreground flex flex-col">
    <Navbar />
    {catalog.loading ? <main className="flex-1 p-12 text-center" role="status">Đang tải sự kiện…</main>
      : !event ? <main className="flex-1 p-12 text-center space-y-4">
        <h1 className="text-2xl font-bold">Không tìm thấy sự kiện</h1>
        <p role="alert">{catalog.error ?? "Đường dẫn sự kiện không tồn tại."}</p>
        <Link href="/events" className={buttonVariants({ variant: "outline" })}>Quay lại danh sách sự kiện</Link>
      </main> : <EventContent key={event.id} catalog={event} live={live} />}
    <Footer />
  </div>;
}

function EventContent({ catalog, live }: { catalog: EventView; live: boolean }) {
  const [showingId, setShowingId] = useState(() => defaultShowing(catalog)?.id);
  const event = forShowing(catalog, showingId);
  const showing = event.showings.find(s => s.id === showingId);
  return <>
    <section className="bg-[#133c2e] text-white">
      <div className="container mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <Link href="/events" className="mb-6 inline-flex items-center gap-2 text-sm text-slate-300">
          <ArrowLeft className="h-4 w-4" /> Tất cả sự kiện
        </Link>
        <div className="grid gap-8 lg:grid-cols-2 items-center">
          <img src={event.bannerUrl} alt={event.title}
            onError={e => { e.currentTarget.src = "/event-placeholder.svg"; }}
            className="w-full rounded-3xl border border-white/15 object-contain shadow-xl shadow-black/10" />
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <Badge>{event.category.name}</Badge>
              <Badge variant="outline" className="border-slate-600 text-slate-200">{catalog.showings.length} suất diễn</Badge>
              <Badge className={event.salesOpen ? "bg-emerald-600" : "bg-slate-600"}>
                {event.salesOpen ? "ĐANG MỞ BÁN" : "ĐÃ ĐÓNG BÁN"}
              </Badge>
            </div>
            <h1 className="text-3xl sm:text-[2.65rem] font-semibold leading-[1.2] tracking-tight">{event.title}</h1>
            <p className="text-sm text-slate-300">Đơn vị tổ chức: {event.organizer.name}</p>
            <div className="space-y-3 text-sm">
              <p className="flex gap-3"><Calendar className="h-5 w-5 shrink-0 text-primary" />
                {showing ? showingTime(showing) : "Chưa có lịch diễn"}</p>
              <div className="flex gap-3"><MapPin className="h-5 w-5 shrink-0 text-primary" />
                <div><p className="font-semibold">{event.venue}</p>
                  <p className="mt-1 text-slate-300">{event.address || event.city}</p></div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-5">
              <div><span className="block text-xs text-slate-400">Giá vé của suất đã chọn từ</span>
                <span className="text-2xl font-bold text-amber-400">{event.minPrice.toLocaleString("vi-VN")} ₫</span></div>
              <a href="#ticket-pricing" className={buttonVariants({ size: "lg" })}><Ticket className="mr-2 h-4 w-4" />Chọn vé</a>
            </div>
          </div>
        </div>
      </div>
    </section>
    <main className="container mx-auto max-w-7xl flex-1 px-4 py-10 sm:px-6">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
        <div className="min-w-0 space-y-8">
          <section>
            <h2 className="mb-5 border-b pb-3 text-2xl font-bold">Giới thiệu sự kiện</h2>
            {/* The public API sanitizes all rich text using a server-side HTML allowlist. */}
            <div className="event-html text-sm leading-relaxed text-muted-foreground"
              dangerouslySetInnerHTML={{ __html: event.longDescription }} />
          </section>
          <OrganizerCard organizer={event.organizer} />
        </div>
        <section id="ticket-pricing" className="scroll-mt-20">
          <div className="sticky top-20 space-y-4">
            <ShowingSelector showings={catalog.showings} selectedId={showingId} onChange={setShowingId} />
            <div className="surface-panel p-5 sm:p-6 space-y-5">
              <div><h2 className="text-lg font-bold">Bảng giá từng hạng vé</h2>
                <div className="mt-2"><InventoryStatus live={live} /></div></div>
              {event.ticketTypes.map(tier => {
                const available = availableTickets(tier);
                const selectable = canSelectTickets(event, tier);
                return <article key={tier.id} data-testid={"tier-" + tier.id}
                  className="rounded-xl border border-l-4 p-4 space-y-3"
                  style={{ borderLeftColor: ticketColor(tier.color) }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">{tier.name}</h3>
                    <strong className="text-primary">{tier.price.toLocaleString("vi-VN")} ₫</strong>
                  </div>
                  <div className="flex justify-between gap-2 text-xs text-muted-foreground">
                    <span>Khu vực: {tier.zone}</span>
                    <span data-testid={"stock-" + tier.id}>{tier.status === "CLOSED" ? "Đã đóng bán" : available > 0 ? "Còn " + available + " vé" : "Tạm hết vé"}</span>
                  </div>
                  {tier.description && <div className="event-html text-xs text-muted-foreground"
                    dangerouslySetInnerHTML={{ __html: tier.description }} />}
                  {selectable ? <Link href={"/booking/" + event.slug + "?showing=" + showingId + "&tier=" + tier.id}
                    className={buttonVariants({ className: "w-full" })}>Chọn mua vé này <ArrowRight className="ml-2 h-4 w-4" /></Link>
                    : <button disabled className="w-full rounded-lg bg-muted px-4 py-2 text-sm text-muted-foreground">
                      {tier.status === "CLOSED" ? "Đã đóng bán" : "Tạm hết vé"}
                    </button>}
                </article>;
              })}
              {!event.ticketTypes.length && <p className="text-sm text-muted-foreground">Suất diễn chưa có hạng vé.</p>}
              <p className="text-xs text-muted-foreground">Giữ chỗ trong 10 phút để hoàn tất thanh toán. Vé điện tử được gửi sau khi thanh toán thành công.</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  </>;
}
