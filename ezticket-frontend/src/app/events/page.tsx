"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, Compass, MapPin, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { EventCard, EventCardSkeleton, eventDate } from "@/components/events/event-card";
import { usePublicEvents } from "@/hooks/use-public-events";

const subscribeToLocation = (listener: () => void) => {
  window.addEventListener("popstate", listener);
  return () => window.removeEventListener("popstate", listener);
};
const locationSnapshot = () => window.location.search;
const serverLocationSnapshot = () => "";
const searchable = (value: string) => value.toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
const selectClass = "h-11 w-full rounded-xl border border-border bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15";

export default function EventsPage() {
  const { events, loading, error } = usePublicEvents();
  const location = useSyncExternalStore(subscribeToLocation, locationSnapshot, serverLocationSnapshot);
  const params = new URLSearchParams(location);
  const [queryOverride, setQuery] = useState<string | null>(null);
  const [categoryOverride, setCategory] = useState<string | null>(null);
  const [city, setCity] = useState("ALL");
  const [month, setMonth] = useState("ALL");
  const [sort, setSort] = useState("NEWEST");
  const [visibleCount, setVisibleCount] = useState(12);
  const query = queryOverride ?? params.get("q") ?? "";
  const category = categoryOverride ?? params.get("category") ?? "ALL";
  const categories = [...new Map(events.map(event => [event.category.slug, event.category])).values()];
  const cities = [...new Set(events.map(event => event.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
  const months = [...new Set(events.flatMap(event => event.showings.map(showing => showing.startTime.slice(0, 7))))].sort();

  const filtered = useMemo(() => events.filter(event => {
    const matchesQuery = !query.trim() || searchable([event.title, event.description, event.venue, event.city, event.organizer.name].join(" ")).includes(searchable(query.trim()));
    return matchesQuery && (category === "ALL" || category === event.category.slug) && (city === "ALL" || city === event.city)
      && (month === "ALL" || event.showings.some(showing => showing.startTime.startsWith(month)));
  }).sort((a, b) => {
    if (sort === "PRICE_ASC") return a.minPrice - b.minPrice || a.id - b.id;
    if (sort === "PRICE_DESC") return b.minPrice - a.minPrice || a.id - b.id;
    if (a.salesOpen !== b.salesOpen) return a.salesOpen ? -1 : 1;
    return (eventDate(a)?.getTime() ?? Infinity) - (eventDate(b)?.getTime() ?? Infinity) || a.id - b.id;
  }), [events, query, category, city, month, sort]);

  const hasFilters = !!query.trim() || category !== "ALL" || city !== "ALL" || month !== "ALL";
  const reset = () => { setQuery(""); setCategory("ALL"); setCity("ALL"); setMonth("ALL"); setSort("NEWEST"); setVisibleCount(12); };
  const visible = filtered.slice(0, visibleCount);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <main className="flex-1">
        <section className="border-b border-border bg-card/60">
          <div className="page-shell py-10 sm:py-14">
            <div className="mb-5 flex items-center gap-2 text-xs text-muted-foreground"><Link href="/" className="hover:text-primary">Trang chủ</Link><span>/</span><span className="text-foreground">Khám phá</span></div>
            <div className="flex flex-wrap items-end justify-between gap-5"><div><p className="eyebrow mb-3">Lịch hẹn của những cảm xúc</p><h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">Khám phá sự kiện<span className="text-primary">.</span></h1><p className="mt-4 max-w-xl text-sm leading-7 text-muted-foreground">Từ giai điệu yêu thích đến một trải nghiệm mới. Chọn chương trình, tìm ngày phù hợp và hẹn gặp nhau ở đó.</p></div><span className="hidden items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-muted-foreground sm:inline-flex"><MapPin className="size-3.5 text-primary" />Trải nghiệm khắp Việt Nam</span></div>
            <div className="relative mt-8 max-w-3xl">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-primary" />
              <input type="search" aria-label="Tìm sự kiện" placeholder="Tìm theo tên sự kiện, nghệ sĩ, địa điểm..." value={query} onChange={event => { setQuery(event.target.value); setVisibleCount(12); }} className="h-14 w-full rounded-2xl border border-border bg-card pl-12 pr-14 text-sm shadow-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 [&::-webkit-search-cancel-button]:appearance-none" />
              {query && <button type="button" onClick={() => { setQuery(""); setVisibleCount(12); }} aria-label="Xóa từ khóa tìm kiếm" className="absolute right-3 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"><X className="size-4" /></button>}
            </div>
          </div>
        </section>

        <div className="page-shell grid items-start gap-7 py-8 sm:py-10 lg:grid-cols-[236px_1fr] lg:gap-8">
          <aside aria-label="Bộ lọc sự kiện" className="surface-panel p-5 lg:sticky lg:top-24">
            <div className="mb-5 flex items-center justify-between"><h2 className="flex items-center gap-2 text-sm font-bold"><SlidersHorizontal className="size-4 text-primary" />Bộ lọc</h2>{hasFilters && <button type="button" onClick={reset} className="text-xs font-medium text-primary hover:underline">Xóa tất cả</button>}</div>
            <div className="grid gap-5 sm:grid-cols-3 lg:grid-cols-1">
              <div><label htmlFor="catalog-category" className="mb-2 block text-xs font-semibold text-muted-foreground">Bạn muốn xem gì?</label><select id="catalog-category" aria-label="Lọc theo danh mục" value={category} onChange={event => { setCategory(event.target.value); setVisibleCount(12); }} className={selectClass}><option value="ALL">Tất cả danh mục</option>{categories.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></div>
              <div><label htmlFor="catalog-city" className="mb-2 block text-xs font-semibold text-muted-foreground">Ở đâu?</label><select id="catalog-city" aria-label="Lọc theo địa điểm" value={city} onChange={event => { setCity(event.target.value); setVisibleCount(12); }} className={selectClass}><option value="ALL">Tất cả địa điểm</option>{cities.map(item => <option key={item} value={item}>{item}</option>)}</select></div>
              <div><label htmlFor="catalog-month" className="mb-2 block text-xs font-semibold text-muted-foreground">Khi nào?</label><select id="catalog-month" aria-label="Lọc theo thời gian tổ chức" value={month} onChange={event => { setMonth(event.target.value); setVisibleCount(12); }} className={selectClass}><option value="ALL">Tất cả thời gian</option>{months.map(item => <option key={item} value={item}>Tháng {item.slice(5)} / {item.slice(0, 4)}</option>)}</select></div>
            </div>
            <div className="mt-6 hidden border-t border-border pt-5 text-xs leading-6 text-muted-foreground lg:block"><Compass className="mb-2 size-5 text-primary" />Một trải nghiệm mới đôi khi chỉ cách bạn một lần khám phá.</div>
          </aside>

          <section aria-label="Danh sách sự kiện" className="min-w-0">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <p aria-live="polite" className="text-sm text-muted-foreground">{loading ? "Đang tải sự kiện…" : <>Tìm thấy <strong className="font-bold text-foreground">{filtered.length}</strong> sự kiện{hasFilters ? " phù hợp" : ""}</>}</p>
              <div className="flex items-center gap-2"><label htmlFor="catalog-sort" className="text-xs text-muted-foreground">Sắp xếp:</label><select id="catalog-sort" aria-label="Sắp xếp sự kiện" value={sort} onChange={event => { setSort(event.target.value); setVisibleCount(12); }} className="h-10 max-w-[190px] rounded-xl border border-border bg-card px-3 text-xs font-medium outline-none focus:border-primary"><option value="NEWEST">Sắp diễn ra gần nhất</option><option value="PRICE_ASC">Giá vé: thấp đến cao</option><option value="PRICE_DESC">Giá vé: cao đến thấp</option></select></div>
            </div>
            {loading ? <div role="status"><span className="sr-only">Đang tải danh sách sự kiện…</span><div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <EventCardSkeleton key={index} />)}</div></div> : error ? <div role="alert" className="surface-panel px-6 py-14 text-center"><Search className="mx-auto mb-4 size-9 text-primary/50" /><h2 className="text-lg font-bold">Chưa thể tải danh sách sự kiện</h2><p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-muted-foreground">Vui lòng thử lại sau ít phút để tiếp tục khám phá các chương trình.</p><button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-semibold hover:bg-muted">Thử lại</button></div> : filtered.length ? <>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{visible.map(event => <EventCard key={event.id} event={event} />)}</div>
              <div className="mt-10 flex flex-col items-center gap-4"><p className="text-xs text-muted-foreground">Đã hiển thị {visible.length} / {filtered.length} sự kiện</p>{visible.length < filtered.length && <button type="button" onClick={() => setVisibleCount(count => count + 12)} className="inline-flex h-11 items-center gap-3 rounded-full border border-border bg-card px-6 text-sm font-semibold transition hover:border-primary hover:text-primary">Khám phá thêm<ArrowRight className="size-4" /></button>}</div>
            </> : <div className="surface-panel px-6 py-14 text-center"><Search className="mx-auto mb-4 size-9 text-primary/50" /><h2 className="text-lg font-bold">{hasFilters ? "Chưa tìm thấy cuộc hẹn phù hợp" : "Chưa có sự kiện được công bố"}</h2><p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-muted-foreground">{hasFilters ? "Thử một từ khóa khác hoặc mở rộng bộ lọc để khám phá thêm các chương trình." : "Các chương trình mới sẽ xuất hiện ở đây. Hãy quay lại để khám phá nhé."}</p>{hasFilters && <button type="button" onClick={reset} className="mt-5 inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-semibold hover:bg-muted"><RotateCcw className="size-4" />Đặt lại bộ lọc</button>}</div>}
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
