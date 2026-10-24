"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown, Compass, Drama, MapPin, Mic2, Music2, Search, ShieldCheck, Ticket, Trophy } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { EventCard, EventCardSkeleton, eventDateLabel, eventPriceLabel } from "@/components/events/event-card";
import { usePublicEvents } from "@/hooks/use-public-events";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const categoryIcons = [Music2, Drama, Trophy, Compass, Mic2, Ticket];
const questions = [
  { question: "Tôi nhận vé ở đâu sau khi đặt thành công?", answer: "Vé điện tử được lưu tại mục Vé của tôi sau khi đơn được xác nhận thành công. Bạn có thể mở mã QR hoặc tải vé PDF để xuất trình khi đến sự kiện." },
  { question: "Vé của tôi được giữ trong bao lâu?", answer: "Khi giữ chỗ thành công, bạn có 10 phút để hoàn tất thanh toán. Nếu hết thời gian, hệ thống tự giải phóng số vé để người khác có thể đặt." },
  { question: "Sự kiện có nhiều suất diễn thì chọn thế nào?", answer: "Chọn ngày và suất diễn phù hợp ngay tại trang sự kiện, sau đó chọn hạng vé. Hãy kiểm tra lại suất diễn trên đơn trước khi xác nhận." },
  { question: "Tôi cần làm gì với sự kiện miễn phí?", answer: "Chọn vé và giữ chỗ như bình thường, sau đó bấm Xác nhận vé miễn phí. Khi đơn được xác nhận, vé sẽ xuất hiện trong mục Vé của tôi." },
];

export default function Home() {
  const { events, loading, error } = usePublicEvents();
  const featured = events.find(event => event.salesOpen) ?? events[0];
  const picks = events.slice(0, 6);
  const categories = [...new Map(events.map(event => [event.category.slug, event.category])).values()].slice(0, 6);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <main>
        <section className="relative overflow-hidden border-b border-border">
          <div className="pointer-events-none absolute -right-32 top-10 size-[500px] rounded-full bg-primary/5 blur-3xl" />
          <div className="page-shell relative grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.02fr_1fr] lg:gap-14 lg:py-20">
            <div>
              <p className="eyebrow mb-6 flex items-center gap-2"><span className="size-1.5 rounded-full bg-primary" />Trải nghiệm bắt đầu từ đây</p>
              <h1 className="max-w-xl text-4xl font-extrabold leading-[1.12] tracking-[-1.8px] sm:text-5xl lg:text-[64px] lg:tracking-[-3px]">Một tấm vé.<br /><span className="text-primary">Vô vàn cảm xúc.</span></h1>
              <p className="mt-6 max-w-md text-sm leading-7 text-muted-foreground sm:text-base">Âm nhạc, nghệ thuật và những cuộc hẹn đáng nhớ. Tìm trải nghiệm của riêng bạn và tận hưởng từng khoảnh khắc cùng EzTicket.</p>
              <form action="/events" method="get" className="mt-8 flex max-w-lg items-center gap-2 rounded-2xl border border-border bg-card p-2 shadow-sm">
                <Search className="ml-2 size-5 shrink-0 text-muted-foreground" />
                <input name="q" aria-label="Tìm sự kiện trên EzTicket" placeholder="Sự kiện, nghệ sĩ hoặc địa điểm..." className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
                <button type="submit" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition hover:bg-primary/90 sm:w-auto sm:gap-2 sm:px-5" aria-label="Tìm sự kiện"><span className="hidden text-sm font-semibold sm:inline">Tìm kiếm</span><ArrowRight className="size-4" /></button>
              </form>
              <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground">
                <span className="flex items-center gap-1.5"><Check className="size-3.5 text-primary" />Vé điện tử QR</span>
                <span className="flex items-center gap-1.5"><Check className="size-3.5 text-primary" />Nhiều suất diễn</span>
                <span className="flex items-center gap-1.5"><Check className="size-3.5 text-primary" />Thanh toán an toàn</span>
              </div>
            </div>
            <div className="min-w-0">
              {loading ? <div role="status" className="overflow-hidden rounded-3xl border border-border bg-card"><div className="aspect-[16/10] animate-pulse bg-muted" /><p className="p-6 text-sm text-muted-foreground">Đang tìm những trải nghiệm dành cho bạn…</p></div> : featured ? (
                <Link href={`/events/${featured.slug}`} className="group block overflow-hidden rounded-3xl border border-border bg-card shadow-xl shadow-primary/5 focus-visible:outline-2 focus-visible:outline-primary">
                  <div className="relative aspect-[16/10] overflow-hidden bg-muted">
                    <img src={featured.bannerUrl || "/event-placeholder.svg"} alt="" width={800} height={500} fetchPriority="high" onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = "/event-placeholder.svg"; }} className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                    <span className="absolute left-5 top-5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#172d29]">Tiêu điểm · {featured.category.name}</span>
                    <span className="absolute bottom-5 right-5 flex size-12 items-center justify-center rounded-full bg-white text-[#172d29] transition group-hover:bg-primary group-hover:text-primary-foreground"><ArrowUpRight className="size-5" /></span>
                  </div>
                  <div className="p-5 sm:p-6">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="size-3.5" /><span className="truncate">{[featured.venue, featured.city].filter(Boolean).join(" · ")}</span></div>
                    <h2 className="mt-3 line-clamp-2 text-xl font-bold leading-7 tracking-tight">{featured.title}</h2>
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-border pt-4">
                      <span className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="size-4 text-primary" />{eventDateLabel(featured)}</span>
                      <span className="text-sm font-bold text-primary">{featured.minPrice > 0 ? "Từ " : ""}{eventPriceLabel(featured)}</span>
                    </div>
                  </div>
                </Link>
              ) : <div className="flex min-h-80 flex-col items-center justify-center rounded-3xl border border-border bg-card p-8 text-center"><Ticket className="size-14 text-primary/40" /><h2 className="mt-5 text-xl font-bold">Những cuộc hẹn mới đang chờ</h2><p className="mt-3 max-w-xs text-sm leading-6 text-muted-foreground">{error ? "Danh sách sự kiện hiện chưa tải được. Bạn hãy thử lại sau ít phút." : "Các chương trình mới sẽ xuất hiện tại đây khi được công bố."}</p></div>}
            </div>
          </div>
        </section>

        <section id="explore" className="page-shell scroll-mt-24 py-14 sm:py-20">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div><p className="eyebrow mb-3">Theo cách của bạn</p><h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Hôm nay, bạn muốn trải nghiệm gì?</h2></div>
            <Link href="/events" className="inline-flex items-center gap-2 text-sm font-semibold text-primary">Tất cả danh mục<ArrowRight className="size-4" /></Link>
          </div>
          {categories.length > 0 ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{categories.map((category, index) => {
            const Icon = categoryIcons[index % categoryIcons.length];
            const count = events.filter(event => event.category.slug === category.slug).length;
            return <Link key={category.id} href={`/events?category=${encodeURIComponent(category.slug)}`} className="group rounded-2xl border border-border bg-card p-5 transition hover:border-primary/40 hover:bg-primary/5">
              <span className="mb-4 flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span>
              <h3 className="text-sm font-bold">{category.name}</h3><p className="mt-1.5 text-xs text-muted-foreground">{count} sự kiện<ArrowUpRight className="ml-1 inline size-3 opacity-0 transition group-hover:opacity-100" /></p>
            </Link>;
          })}</div> : <p className="rounded-2xl border border-border bg-card px-6 py-5 text-sm text-muted-foreground">{loading ? "Đang tải danh mục…" : "Danh mục sẽ hiển thị khi có sự kiện được công bố."}</p>}
        </section>

        <section className="border-y border-border bg-card/60 py-14 sm:py-20">
          <div className="page-shell">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow mb-3">Đừng bỏ lỡ</p><h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Tìm cuộc hẹn tiếp theo</h2></div><Link href="/events" className="inline-flex items-center gap-2 text-sm font-semibold text-primary">Xem tất cả sự kiện<ArrowRight className="size-4" /></Link></div>
            {error ? <div role="alert" className="surface-panel p-8 text-center"><p className="font-semibold">Chưa thể tải danh sách sự kiện</p><p className="mt-2 text-sm text-muted-foreground">Vui lòng thử lại sau ít phút.</p><button type="button" onClick={() => window.location.reload()} className="mt-4 text-sm font-semibold text-primary underline underline-offset-4">Tải lại trang</button></div> : loading ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 3 }, (_, index) => <EventCardSkeleton key={index} />)}</div> : picks.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{picks.map(event => <EventCard key={event.id} event={event} />)}</div> : <div className="surface-panel p-10 text-center"><Ticket className="mx-auto size-10 text-primary/50" /><h3 className="mt-4 font-semibold">Chưa có sự kiện được công bố</h3><p className="mt-2 text-sm text-muted-foreground">Hãy quay lại để khám phá các chương trình mới.</p></div>}
          </div>
        </section>

        <section id="about" className="page-shell scroll-mt-24 py-14 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <div><p className="eyebrow mb-3">Ít thao tác. Nhiều cảm xúc.</p><h2 className="max-w-md text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Từ màn hình nhỏ<br />đến khoảnh khắc lớn.</h2><p className="mt-5 max-w-md text-sm leading-7 text-muted-foreground">EzTicket giúp bạn dành ít thời gian cho việc đặt vé, và nhiều thời gian hơn cho những điều mình yêu thích.</p><Link href="/events" className={cn(buttonVariants(), "mt-6 h-11 gap-2 rounded-full px-5")}>Bắt đầu khám phá<ArrowUpRight className="size-4" /></Link></div>
            <div className="grid gap-4 sm:grid-cols-3">{[
              { number: "01", icon: Compass, title: "Tìm điều bạn thích", text: "Khám phá chương trình theo sở thích, địa điểm và thời gian phù hợp." },
              { number: "02", icon: CalendarDays, title: "Chọn đúng cuộc hẹn", text: "Chọn suất diễn, hạng vé và kiểm tra đơn trước khi xác nhận." },
              { number: "03", icon: ShieldCheck, title: "Sẵn sàng tận hưởng", text: "Lưu vé điện tử và xuất trình mã QR khi đến sự kiện." },
            ].map(step => <div key={step.number} className="rounded-2xl border border-border bg-card p-5"><span className="text-xs font-semibold text-muted-foreground">{step.number} /</span><step.icon className="my-7 size-7 text-primary" /><h3 className="text-sm font-bold">{step.title}</h3><p className="mt-3 text-xs leading-6 text-muted-foreground">{step.text}</p></div>)}</div>
          </div>
        </section>

        <section id="faq" className="scroll-mt-24 border-t border-border bg-card/60 py-14 sm:py-20"><div className="page-shell grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20"><div><p className="eyebrow mb-3">Một chút thông tin hữu ích</p><h2 className="text-3xl font-bold tracking-tight">Bạn hỏi, EzTicket đáp.</h2><p className="mt-4 max-w-sm text-sm leading-7 text-muted-foreground">Những điều cần biết trước khi bắt đầu trải nghiệm của bạn.</p></div><div className="divide-y divide-border">{questions.map(item => <details key={item.question} className="group py-5 first:pt-0"><summary className="flex cursor-pointer list-none items-center justify-between gap-5 text-sm font-semibold [&::-webkit-details-marker]:hidden">{item.question}<ChevronDown className="size-4 shrink-0 text-muted-foreground transition group-open:rotate-180" /></summary><p className="mt-4 pr-7 text-sm leading-7 text-muted-foreground">{item.answer}</p></details>)}</div></div></section>
      </main>
      <Footer />
    </div>
  );
}
