"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { CustomSelect } from "@/components/ui/custom-select";
import { EventImage } from "@/components/ui/event-image";
import { preloadEventCards, useEventCards } from "@/hooks/use-public-events";
import { CatalogSkeleton } from "@/components/events/catalog-skeleton";
import { isEventPast, normalizeVi, normalizeVietnamIso } from "@/lib/utils";
import { isSellingStock, saleLabel, startingPrice } from "@/types/events";
import { cardHref } from "@/lib/events-api";
import {
  Search,
  Calendar,
  MapPin,
  Sparkles,
  ArrowRight,
  Ticket,
  Clock,
  QrCode,
  Flame,
  Music,
  Cpu,
  Trophy,
  Palette,
  Layers,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  HelpCircle,
  FileText,
  PhoneCall,
} from "lucide-react";

export default function HomePage() {
  preloadEventCards();
  const router = useRouter();
  const { events: catalogEvents, loading, error, retry, stale, slow } = useEventCards();
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedCity, setSelectedCity] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"DATE" | "PRICE_ASC" | "PRICE_DESC">("DATE");
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [isSpotlightPaused, setIsSpotlightPaused] = useState(false);

  const allEvents = useMemo(() => {
    return catalogEvents.map((e) => {
      const { totalQuantity: totalQty, soldQuantity: soldQty, availableQuantity: availQty } = e;
      const fillRate = totalQty > 0 ? Math.min(100, Math.round((soldQty / totalQty) * 100)) : 65;

      return {
        id: e.id,
        title: e.title,
        slug: e.slug,
        href: cardHref(e),
        description: e.description,
        categorySlug: e.category.slug,
        categoryName: e.category.name,
        bannerUrl: e.bannerUrl || "/event-placeholder.svg",
        venue: e.venue,
        city: e.city || "Việt Nam",
        startTime: e.startTime,
        endTime: e.endTime,
        minPrice: e.minPrice,
        hasTiers: e.tierCount > 0,
        salesOpen: isSellingStock(e),
        saleLabel: saleLabel(e),
        status: e.status,
        isPast: isEventPast(e.status, e.salesOpen, e.endTime, e.startTime),
        showingsCount: e.showings?.length || 1,
        totalQty,
        soldQty,
        availQty,
        fillRate,
      };
    });
  }, [catalogEvents]);

  const categories = useMemo(
    () => [
      { id: "ALL", match: [] as string[], name: "Tất cả", icon: Layers },
      { id: "am-nhac", match: ["am-nhac", "music", "nhac"], name: "Âm nhạc & Concert", icon: Music },
      { id: "cong-nghe", match: ["cong-nghe", "tech", "hoi-thao-workshop"], name: "Công nghệ & AI", icon: Cpu },
      { id: "the-thao", match: ["the-thao", "sport"], name: "Thể thao", icon: Trophy },
      { id: "workshop", match: ["workshop", "hoi-thao"], name: "Workshop", icon: Sparkles },
      { id: "nghe-thuat", match: ["nghe-thuat", "art", "kich", "theatersandart"], name: "Sân khấu & Nghệ thuật", icon: Palette },
    ],
    []
  );

  const matchesCategory = useCallback(
    (eventCatSlug: string, filterId: string) => {
      if (filterId === "ALL") return true;
      const catObj = categories.find((c) => c.id === filterId);
      const slugLower = eventCatSlug.toLowerCase();
      if (catObj && catObj.match.length > 0) {
        return catObj.match.some((m) => slugLower.includes(m));
      }
      return slugLower.includes(filterId.toLowerCase());
    },
    [categories]
  );

  const cities = ["ALL", "Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Cần Thơ"];

  const cityShowcase = [
    {
      name: "Hà Nội",
      subtitle: "Nhà hát Lớn, Mỹ Đình & không gian nhạc sống tinh tế",
      image: "https://images.unsplash.com/photo-1509030450996-dd1a26dda07a?auto=format&fit=crop&w=800&q=80",
      overlay: "from-[#062E2B]/95 via-[#0F766E]/45 to-transparent",
    },
    {
      name: "TP. Hồ Chí Minh",
      subtitle: "Đại nhạc hội EDM, hội nghị SECC & sân khấu sôi động",
      image: "https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=800&q=80",
      overlay: "from-[#0B253C]/95 via-[#0F766E]/40 to-transparent",
    },
    {
      name: "Đà Nẵng",
      subtitle: "Marathon ven biển, lễ hội pháo hoa & sự kiện quốc tế",
      image: "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=800&q=80",
      overlay: "from-[#3B2308]/90 via-amber-900/35 to-transparent",
    },
  ];

  const formatDateTime = (isoString: string) => {
    try {
      const date = new Date(normalizeVietnamIso(isoString));
      const parts = new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour12: false,
      }).formatToParts(date);
      const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "--";
      return `${get("hour")}:${get("minute")} · ${get("day")}/${get("month")}/${get("year")}`;
    } catch {
      return isoString;
    }
  };

  const formatDateBadge = (isoString: string) => {
    try {
      const date = new Date(normalizeVietnamIso(isoString));
      const parts = new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
      }).formatToParts(date);
      const day = parts.find((p) => p.type === "day")?.value ?? "--";
      const month = parts.find((p) => p.type === "month")?.value ?? "--";
      return { day, month: `Th${month}` };
    } catch {
      return { day: "--", month: "---" };
    }
  };

  // Spotlight events for Hero Carousel (Top 4 OPEN events)
  const spotlightEvents = useMemo(() => {
    const openOnes = allEvents.filter((e) => e.salesOpen && e.status === "OPEN" && !e.isPast);
    return openOnes.length > 0 ? openOnes.slice(0, 4) : allEvents.filter((e) => !e.isPast).slice(0, 4);
  }, [allEvents]);

  // Auto-advance spotlight carousel when not hovered
  useEffect(() => {
    if (isSpotlightPaused || spotlightEvents.length <= 1) return;
    const timer = window.setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % spotlightEvents.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isSpotlightPaused, spotlightEvents.length]);

  const featuredEvent =
    spotlightEvents[spotlightIndex % Math.max(1, spotlightEvents.length)] || allEvents[0];

  // Hot / Fast-selling events: sorted by highest fillRate, offset from current spotlight so it doesn't repeat identically
  const hotEvents = useMemo(() => {
    const openOnes = allEvents.filter((e) => e.salesOpen && e.status === "OPEN" && !e.isPast);
    const sorted = [...openOnes].sort((a, b) => b.fillRate - a.fillRate || b.minPrice - a.minPrice);
    return sorted.slice(0, 2);
  }, [allEvents]);

  // Active upcoming catalog
  const activeEventsBase = useMemo(() => {
    return allEvents.filter((e) => !e.isPast);
  }, [allEvents]);

  const upcomingEvents = useMemo(() => {
    const filtered = activeEventsBase
      .filter((e) => matchesCategory(e.categorySlug, selectedCategory))
      .filter((e) => (selectedCity === "ALL" ? true : e.city === selectedCity))
      .filter((e) => {
        if (!searchQuery.trim()) return true;
        const q = normalizeVi(searchQuery);
        return (
          normalizeVi(e.title).includes(q) ||
          normalizeVi(e.venue).includes(q) ||
          normalizeVi(e.city).includes(q) ||
          normalizeVi(e.categoryName).includes(q)
        );
      });

    return [...filtered].sort((a, b) => {
      if (a.salesOpen !== b.salesOpen) return a.salesOpen ? -1 : 1;
      if (sortBy === "PRICE_ASC") return a.minPrice - b.minPrice;
      if (sortBy === "PRICE_DESC") return b.minPrice - a.minPrice;
      return new Date(normalizeVietnamIso(a.startTime)).getTime() - new Date(normalizeVietnamIso(b.startTime)).getTime();
    });
  }, [activeEventsBase, selectedCategory, selectedCity, searchQuery, sortBy, matchesCategory]);

  const endedEvents = useMemo(() => {
    return allEvents.filter((e) => e.isPast);
  }, [allEvents]);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (selectedCity !== "ALL") params.set("city", selectedCity);
    const qs = params.toString();
    router.push(qs ? `/events?${qs}` : "/events");
  };

  const scrollToCatalog = () => {
    document.getElementById("upcoming-catalog")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />
      {stale && (
        <p role="status" className="bg-amber-50 px-4 py-3 text-center text-sm text-amber-900">
          Chưa cập nhật được giá và số vé. Đang hiển thị dữ liệu lần tải trước.
        </p>
      )}

      {/* HERO STAGE SECTION */}
      <section className="relative bg-gradient-to-br from-[#051917] via-[#0B3B36] to-[#0F766E] text-white border-b border-teal-900/40 overflow-hidden">
        {/* Stage Spotlight Beams */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-28 -left-20 h-96 w-96 rounded-full bg-teal-400/20 blur-3xl" />
          <div className="absolute top-1/4 right-12 h-80 w-80 rounded-full bg-amber-400/15 blur-3xl" />
          <div className="absolute -bottom-28 left-1/3 h-80 w-80 rounded-full bg-emerald-400/15 blur-3xl" />
        </div>

        <div className="container mx-auto max-w-7xl px-4 py-10 lg:py-14 sm:px-6 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Column: Value Proposition, Search & Quick Categories */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-teal-100 text-xs font-semibold">
                <Ticket className="w-3.5 h-3.5 text-amber-300 -rotate-12" />
                <span>Đặt vé trực tuyến · Giữ chỗ 10 phút · Nhận vé QR tức thì</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.15]">
                Một tấm vé mở ra{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-teal-200 to-emerald-300">
                  khoảnh khắc đáng nhớ
                </span>
              </h1>

              <p className="text-sm sm:text-base text-teal-100/90 max-w-xl leading-relaxed">
                Khám phá hàng loạt đêm nhạc sống, đại hội EDM, giải đấu thể thao và hội nghị công nghệ. Tồn kho vé minh bạch theo thời gian thực và bảo chứng bằng mã QR chữ ký số.
              </p>

              {/* Hero Search Form */}
              <form
                onSubmit={handleHeroSearch}
                className="bg-white dark:bg-[#132220] p-2 rounded-2xl shadow-2xl border border-white/20 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-2xl"
              >
                <div className="relative flex-1 flex items-center">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm tên sự kiện, nghệ sĩ, sân vận động, nhà hát..."
                    className="w-full pl-10 pr-3 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white bg-transparent focus:outline-none placeholder:text-slate-400"
                  />
                </div>

                <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block" />

                <div className="flex items-center px-1">
                  <CustomSelect
                    value={selectedCity}
                    onChange={(val) => setSelectedCity(val)}
                    ariaLabel="Chọn thành phố"
                    icon={<MapPin className="w-4 h-4" />}
                    options={cities.map((c) => ({
                      value: c,
                      label: c === "ALL" ? "Toàn quốc" : c,
                    }))}
                    triggerClassName="border-0 bg-transparent dark:bg-transparent hover:bg-slate-100/70 dark:hover:bg-slate-800/60 px-3 py-2 text-xs sm:text-sm min-w-[150px]"
                  />
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#134E4A] hover:from-[#0D655E] hover:to-[#0F766E] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-all shadow-md shrink-0 cursor-pointer"
                >
                  <span>Tìm vé</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Quick Category Pills */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs text-teal-200/80 font-medium mr-1">Xu hướng:</span>
                {categories.slice(1, 5).map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        scrollToCatalog();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/10 hover:bg-white/20 text-white border border-white/15 backdrop-blur-xs transition-all cursor-pointer"
                    >
                      <Icon className="w-3 h-3 text-amber-300" />
                      <span>{cat.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Platform Highlights */}
              <div className="pt-3 grid grid-cols-3 gap-4 max-w-lg border-t border-white/15">
                <div>
                  <p className="text-lg sm:text-2xl font-extrabold text-white">
                    {loading || error ? "…" : activeEventsBase.filter(e => e.salesOpen).length}
                  </p>
                  <p className="text-[11px] text-teal-200/85">Sự kiện đang mở</p>
                </div>
                <div>
                  <p className="text-lg sm:text-2xl font-extrabold text-amber-300">10 Phút</p>
                  <p className="text-[11px] text-teal-200/85">Khóa ghế an toàn</p>
                </div>
                <div>
                  <p className="text-lg sm:text-2xl font-extrabold text-emerald-300">QR Điện Tử</p>
                  <p className="text-[11px] text-teal-200/85">Vào cổng 1 chạm</p>
                </div>
              </div>
            </div>

            {/* Right Column: Spotlight Perforated Ticket Card */}
            {loading && (
              <div role="status" className="lg:col-span-5 rounded-2xl border border-white/15 bg-white/5 overflow-hidden">
                <div className="h-60 sm:h-68 motion-safe:animate-pulse bg-white/10" />
                <div className="p-6 space-y-4 text-sm text-teal-100">
                  <div className="h-5 w-3/4 rounded bg-white/15" />
                  <div className="h-3 w-1/2 rounded bg-white/10" />
                  <p>{slow ? "Đang kết nối máy chủ. Lần tải đầu có thể mất khoảng một phút." : "Đang tải sự kiện nổi bật…"}</p>
                </div>
              </div>
            )}
            {error && (
              <div role="alert" className="lg:col-span-5 rounded-2xl border border-white/15 bg-white/5 p-6">
                <p>Chưa tải được sự kiện. Vui lòng thử lại.</p>
                <button onClick={retry} className="mt-4 rounded-full bg-white px-5 py-3 font-semibold text-teal-900">Thử lại</button>
              </div>
            )}
            {featuredEvent && (
              <div
                className="lg:col-span-5 space-y-3"
                onMouseEnter={() => setIsSpotlightPaused(true)}
                onMouseLeave={() => setIsSpotlightPaused(false)}
              >
                <div className="relative rounded-2xl overflow-hidden bg-[#082421] border border-white/20 shadow-2xl group">
                  <Link href={featuredEvent.href} className="block">
                    {/* Poster Top */}
                    <div
                      className="relative h-60 sm:h-68 w-full overflow-hidden bg-[#082421]"
                      style={{ backgroundImage: "url('/event-placeholder.svg')", backgroundSize: "cover", backgroundPosition: "center" }}
                    >
                      <EventImage
                        src={featuredEvent.bannerUrl}
                        catalog
                        alt={featuredEvent.title}
                        priority
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#082421] via-[#082421]/30 to-transparent" />

                      <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-400 text-slate-950 shadow-md">
                          <Flame className="w-3.5 h-3.5 fill-current" />
                          Tâm điểm săn vé
                        </span>
                        <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-semibold bg-black/60 text-white backdrop-blur-md border border-white/15">
                          {featuredEvent.categoryName}
                        </span>
                      </div>
                    </div>

                    {/* Event Details */}
                    <div className="px-5 pt-3 pb-4 space-y-2.5">
                      <h2 className="text-lg sm:text-xl font-extrabold text-white group-hover:text-amber-300 transition-colors line-clamp-2 leading-snug">
                        {featuredEvent.title}
                      </h2>

                      <div className="space-y-1.5 text-xs text-teal-100/85">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>{formatDateTime(featuredEvent.startTime)}</span>
                          {featuredEvent.showingsCount > 1 && (
                            <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-amber-200">
                              {featuredEvent.showingsCount} suất diễn
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                          <span className="line-clamp-1">
                            {featuredEvent.venue} · {featuredEvent.city}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Perforated Ticket Tear Line */}
                    <div className="relative px-5 py-3.5 bg-[#051B19] border-t border-dashed border-teal-600/50 flex items-center justify-between">
                      <span className="absolute -left-2.5 -top-2.5 h-5 w-5 rounded-full bg-[#09322E] border border-white/15" />
                      <span className="absolute -right-2.5 -top-2.5 h-5 w-5 rounded-full bg-[#0D5D56] border border-white/15" />

                      <div>
                        <span className="text-[11px] text-teal-200/75 block">Giá vé mở bán từ</span>
                        <span className="text-lg font-extrabold text-amber-300 font-mono">
                          {startingPrice(featuredEvent.minPrice, featuredEvent.salesOpen, featuredEvent.hasTiers)}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 group-hover:bg-amber-300 text-slate-950 font-bold text-xs transition-colors shadow-sm">
                        <Ticket className="w-3.5 h-3.5" />
                        {featuredEvent.salesOpen ? "Chọn vé ngay" : featuredEvent.isPast ? "Đã kết thúc" : featuredEvent.saleLabel}
                      </span>
                    </div>
                  </Link>
                </div>

                {/* Carousel Controls */}
                {spotlightEvents.length > 1 && (
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-1.5">
                      {spotlightEvents.map((ev, idx) => (
                        <button
                          key={ev.slug}
                          type="button"
                          onClick={() => setSpotlightIndex(idx)}
                          aria-label={`Xem sự kiện nổi bật ${idx + 1}`}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            idx === spotlightIndex % spotlightEvents.length
                              ? "w-7 bg-amber-400"
                              : "w-2 bg-white/30 hover:bg-white/60"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSpotlightIndex(
                            (prev) => (prev - 1 + spotlightEvents.length) % spotlightEvents.length
                          )
                        }
                        aria-label="Sự kiện trước"
                        className="h-7 w-7 rounded-full bg-white/10 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSpotlightIndex((prev) => (prev + 1) % spotlightEvents.length)
                        }
                        aria-label="Sự kiện tiếp theo"
                        className="h-7 w-7 rounded-full bg-white/10 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <main className="container mx-auto max-w-7xl px-4 sm:px-6 py-10 flex-1 space-y-14">
        {/* SECTION 1: Vé Đang Bán Chạy (Horizontal Perforated Ticket Stubs) */}
        {hotEvents.length >= 2 && !searchQuery.trim() && selectedCategory === "ALL" && selectedCity === "ALL" && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <Flame className="w-5 h-5 fill-current" />
                </span>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                    Vé Đang Săn Đón Nhiều Nhất
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Các chương trình có tốc độ đặt chỗ cao nhất tuần này
                  </p>
                </div>
              </div>
              <Link
                href="/events"
                className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-[#0F766E] dark:text-teal-400 hover:underline"
              >
                <span>Tất cả sự kiện</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {hotEvents.map((ev, i) => (
                <Link
                  key={`hot-${ev.id}-${ev.slug}`}
                  href={ev.href}
                  className="group bg-white dark:bg-[#132220] rounded-2xl border border-border overflow-hidden shadow-xs hover:shadow-xl hover:border-[#0F766E]/50 transition-all flex flex-col sm:flex-row"
                >
                  {/* Poster Left */}
                  <div
                    className="relative sm:w-48 h-44 sm:h-auto shrink-0 overflow-hidden bg-slate-100 dark:bg-slate-800"
                    style={{ backgroundImage: "url('/event-placeholder.svg')", backgroundSize: "cover", backgroundPosition: "center" }}
                  >
                    <EventImage
                      src={ev.bannerUrl}
                      catalog
                      alt={ev.title}
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-slate-950 shadow-sm">
                      HOT #{i + 1}
                    </span>
                  </div>

                  {/* Ticket Body + Stub */}
                  <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#0F766E] dark:text-teal-400">
                          {ev.categoryName}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#0F766E]" />
                          {ev.city}
                        </span>
                      </div>
                      <h3 className="font-bold text-base text-slate-900 dark:text-white line-clamp-1 group-hover:text-[#0F766E] dark:group-hover:text-teal-400 transition-colors">
                        {ev.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                        <span>{formatDateTime(ev.startTime)}</span>
                      </p>
                    </div>

                    {/* Fill progress & perforated stub footer */}
                    <div className="space-y-2.5 pt-2.5 border-t border-dashed border-border">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-500 dark:text-slate-400">Tình trạng vé</span>
                          <span className="font-semibold text-amber-600 dark:text-amber-400">
                            {`Còn ${ev.availQty} vé khả dụng`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#0F766E] to-amber-500"
                            style={{ width: `${Math.max(25, ev.fillRate)}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-slate-400 block">Giá vé từ</span>
                          <strong className="text-sm font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
                            {startingPrice(ev.minPrice, ev.salesOpen, ev.hasTiers)}
                          </strong>
                        </div>
                        <span className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#0F766E] text-white text-xs font-bold group-hover:bg-[#115E59] transition-colors">
                          <span>Săn vé</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* SECTION 2: Main Event Catalog */}
        <section id="upcoming-catalog" className="space-y-6 scroll-mt-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0F766E] dark:text-teal-400 mb-1">
                <Ticket className="w-3.5 h-3.5" />
                <span>Lịch diễn chính thức</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Khám phá &amp; Đặt vé Sự kiện
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Hiển thị{" "}
                <strong className="text-slate-900 dark:text-white">{upcomingEvents.length}</strong>{" "}
                sự kiện
              </span>
              <CustomSelect
                value={selectedCity}
                onChange={(val) => setSelectedCity(val)}
                ariaLabel="Lọc theo thành phố"
                icon={<MapPin className="w-3.5 h-3.5" />}
                options={cities.map((c) => ({
                  value: c,
                  label: c === "ALL" ? "Tất cả thành phố" : c,
                }))}
                triggerClassName="h-9 min-w-[155px]"
              />
              <CustomSelect
                value={sortBy}
                onChange={(val) => setSortBy(val as "DATE" | "PRICE_ASC" | "PRICE_DESC")}
                ariaLabel="Sắp xếp sự kiện"
                align="right"
                options={[
                  { value: "DATE", label: "Sắp diễn ra gần nhất" },
                  { value: "PRICE_ASC", label: "Giá: Thấp đến Cao" },
                  { value: "PRICE_DESC", label: "Giá: Cao đến Thấp" },
                ]}
                triggerClassName="h-9 min-w-[175px]"
              />
            </div>
          </div>

          {/* Category Filter Pills with Live Counts */}
          <div className="flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0 sm:overflow-visible">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const active = selectedCategory === cat.id;
              const count = activeEventsBase.filter((e) =>
                matchesCategory(e.categorySlug, cat.id)
              ).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`h-9 shrink-0 px-3.5 text-xs font-semibold rounded-full inline-flex items-center gap-2 transition-all cursor-pointer ${
                    active
                      ? "bg-[#0F766E] text-white shadow-sm shadow-[#0F766E]/25"
                      : "bg-white dark:bg-[#132220] text-slate-700 dark:text-slate-200 border border-border hover:border-[#0F766E]/50 hover:text-[#0F766E] dark:hover:text-teal-400"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{cat.name}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-[#F7F5F0] dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}

            {(selectedCategory !== "ALL" || selectedCity !== "ALL" || searchQuery.trim() !== "") && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("ALL");
                  setSelectedCity("ALL");
                  setSearchQuery("");
                }}
                className="h-9 px-3 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>

          {/* Upcoming Events Grid */}
          {error ? null : loading && upcomingEvents.length === 0 ? (
            <CatalogSkeleton />
          ) : upcomingEvents.length === 0 ? (
            <div className="bg-white dark:bg-[#132220] rounded-2xl border border-dashed border-border p-12 text-center space-y-3">
              <Ticket className="w-10 h-10 text-slate-400 mx-auto" />
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Không tìm thấy sự kiện phù hợp
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Thử thay đổi từ khóa tìm kiếm, danh mục hoặc thành phố để khám phá thêm nhiều chương trình hấp dẫn khác.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {upcomingEvents.slice(0, 6).map((event) => {
                const isSelling = event.salesOpen && event.status === "OPEN";
                const isLowStock = isSelling && event.availQty > 0 && event.availQty <= 20;
                const dateBadge = formatDateBadge(event.startTime);

                return (
                  <Link
                    key={`${event.id}-${event.slug}`}
                    href={event.href}
                    className="group flex flex-col bg-white dark:bg-[#132220] rounded-2xl overflow-hidden border border-border shadow-xs hover:shadow-xl hover:-translate-y-1 hover:border-[#0F766E]/45 transition-all duration-300"
                  >
                    {/* Poster Banner */}
                    <div
                      className="relative h-50 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                      style={{ backgroundImage: "url('/event-placeholder.svg')", backgroundSize: "cover", backgroundPosition: "center" }}
                    >
                      <EventImage
                        src={event.bannerUrl}
                        catalog
                        alt={event.title}
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

                      {/* Category pill top left */}
                      <div className="absolute top-3 left-3 flex items-center gap-1.5">
                        <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-semibold bg-black/65 text-white backdrop-blur-md border border-white/15">
                          {event.categoryName}
                        </span>
                        {event.showingsCount > 1 && (
                          <span className="inline-block px-2 py-1 rounded-full text-[10px] font-bold bg-[#0F766E]/90 text-white backdrop-blur-md">
                            {event.showingsCount} suất
                          </span>
                        )}
                      </div>

                      {/* Sales status badge top right */}
                      <div className="absolute top-3 right-3">
                        {isLowStock ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-400 text-slate-950 shadow-sm">
                            <Flame className="w-3 h-3 fill-current" />
                            Sắp hết vé
                          </span>
                        ) : isSelling ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-600/95 text-white shadow-sm">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                            Đang mở bán
                          </span>
                        ) : event.saleLabel === "Hết vé" ? (
                          <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-600/95 text-white shadow-sm">
                            Hết vé
                          </span>
                        ) : (
                          <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-700/90 text-white shadow-sm">
                            {event.saleLabel}
                          </span>
                        )}
                      </div>

                      {/* City & Calendar Date Box */}
                      <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between text-white">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-white/95 bg-black/50 backdrop-blur-xs px-2.5 py-1 rounded-lg">
                          <MapPin className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                          {event.city}
                        </span>
                        <div className="bg-white dark:bg-[#0B1615] text-slate-900 dark:text-white rounded-xl px-2.5 py-1 text-center shadow-md border border-border leading-tight min-w-[46px]">
                          <span className="block text-[10px] font-bold uppercase text-[#0F766E] dark:text-teal-400">
                            {dateBadge.month}
                          </span>
                          <span className="block text-sm font-extrabold">{dateBadge.day}</span>
                        </div>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-5 flex flex-col flex-1 justify-between space-y-4">
                      <div className="space-y-2">
                        <h3 className="font-bold text-base text-slate-900 dark:text-white line-clamp-2 group-hover:text-[#0F766E] dark:group-hover:text-teal-400 transition-colors leading-snug">
                          {event.title}
                        </h3>

                        <div className="space-y-1 pt-0.5">
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
                            <span>{formatDateTime(event.startTime)}</span>
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{event.venue}</span>
                          </p>
                        </div>
                      </div>

                      {/* Perforated Ticket Footer */}
                      <div className="pt-3.5 border-t border-dashed border-border flex items-center justify-between">
                        <div>
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 block">
                            Giá vé từ
                          </span>
                          <strong className="text-base font-extrabold font-mono text-[#0F766E] dark:text-teal-400">
                            {startingPrice(event.minPrice, isSelling, event.hasTiers)}
                          </strong>
                        </div>

                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F766E] dark:text-teal-300 group-hover:bg-[#0F766E] group-hover:text-white transition-colors bg-[#E6F4F1] dark:bg-teal-950/60 px-3.5 py-2 rounded-xl">
                          <Ticket className="w-3.5 h-3.5" />
                          <span>{isSelling ? "Đặt vé" : "Xem chi tiết"}</span>
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {/* View Full Catalog Button */}
          <div className="flex justify-center pt-2">
            <Link
              href="/events"
              className="h-11 px-7 inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-bold bg-white dark:bg-[#132220] text-slate-800 dark:text-slate-100 border border-border rounded-xl hover:border-[#0F766E] hover:text-[#0F766E] dark:hover:text-teal-400 transition-all shadow-xs"
            >
              <span>
                {upcomingEvents.length > 6
                  ? `Xem tất cả ${upcomingEvents.length} sự kiện & bộ lọc nâng cao`
                  : "Mở bộ lọc nâng cao & toàn bộ sự kiện"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>

        {/* SECTION 3: 3-Step Booking Workflow & Guarantees */}
        <section className="bg-white dark:bg-[#132220] rounded-3xl p-6 sm:p-8 border border-border shadow-xs space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-border pb-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E] dark:text-teal-400">
                Đặt vé minh bạch &amp; dễ dàng
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                Nhận vé điện tử QR chỉ trong 3 bước
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
              Mọi giao dịch đều được bảo vệ bằng cơ chế khóa kho vé theo thời gian thực, chống bán vượt số lượng ghế phát hành.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="relative p-5 rounded-2xl bg-[#F7F5F0]/80 dark:bg-[#0B1615]/70 border border-border space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shadow-xs">
                  <Ticket className="w-5 h-5 text-amber-300" />
                </div>
                <span className="font-mono text-2xl font-extrabold text-[#0F766E]/20 dark:text-teal-400/20">
                  01
                </span>
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Chọn Suất diễn &amp; Hạng vé
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Chọn hạng vé phù hợp, đối chiếu quyền lợi từng hạng vé và theo dõi số lượng vé còn lại trực tiếp.
              </p>
            </div>

            <div className="relative p-5 rounded-2xl bg-[#F7F5F0]/80 dark:bg-[#0B1615]/70 border border-border space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
                  <Clock className="w-5 h-5" />
                </div>
                <span className="font-mono text-2xl font-extrabold text-amber-500/25">
                  02
                </span>
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Giữ chỗ 10 Phút &amp; Thanh toán
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Vé của bạn được giữ riêng suốt 10 phút đếm ngược để điền thông tin chủ vé và thanh toán qua VietQR, Ví điện tử hoặc Thẻ.
              </p>
            </div>

            <div className="relative p-5 rounded-2xl bg-[#F7F5F0]/80 dark:bg-[#0B1615]/70 border border-border space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                  <QrCode className="w-5 h-5" />
                </div>
                <span className="font-mono text-2xl font-extrabold text-emerald-600/20">
                  03
                </span>
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Nhận Vé QR &amp; Quét Cổng Vào Cửa
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Tải vé PDF hoặc mở mã QR trực tiếp tại mục &ldquo;Vé của tôi&rdquo; để nhân viên soát vé xác thực chữ ký HMAC tại cổng.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 4: Khám phá theo Thành phố */}
        <section className="space-y-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E] dark:text-teal-400">
              Điểm đến sôi động
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              Sự kiện theo Thành phố lớn
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {cityShowcase.map((c) => {
              const count = activeEventsBase.filter((e) => e.city === c.name).length;
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => {
                    setSelectedCity(c.name);
                    scrollToCatalog();
                  }}
                  className="group relative h-44 rounded-2xl overflow-hidden text-left shadow-xs hover:shadow-xl transition-all cursor-pointer border border-border bg-gradient-to-br from-[#062E2B] to-[#0F766E]"
                >
                  <EventImage
                    src={c.image}
                    fetchPriority="low"
                    alt={c.name}
                    className="object-cover transition-transform duration-700 group-hover:scale-110"
                  />
                  <div className={`absolute inset-0 bg-gradient-to-t ${c.overlay}`} />
                  <div className="relative z-10 h-full p-5 flex flex-col justify-between text-white">
                    <span className="self-start px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/20 backdrop-blur-md border border-white/20">
                      {count} sự kiện sắp tới
                    </span>
                    <div>
                      <h3 className="text-xl font-extrabold flex items-center gap-1.5">
                        <span>{c.name}</span>
                        <ArrowRight className="w-4 h-4 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-amber-300" />
                      </h3>
                      <p className="text-xs text-white/85 mt-0.5 line-clamp-1">{c.subtitle}</p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* SECTION 5: Ended Events Archive */}
        {endedEvents.length > 0 && (
          <section className="space-y-4">
            <div className="border-b border-border pb-3 flex items-center justify-between">
              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-800 dark:text-slate-200">
                  Sự kiện đã diễn ra
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Lưu trữ các chương trình đã khép lại thành công trên EzTicket
                </p>
              </div>
              <span className="text-xs text-slate-400 font-medium">{endedEvents.length} sự kiện</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {endedEvents.slice(0, 3).map((event) => (
                <Link
                  key={`ended-${event.id}-${event.slug}`}
                  href={event.href}
                  className="group flex items-center gap-3.5 bg-white/80 dark:bg-[#132220]/70 rounded-2xl p-3 border border-border opacity-80 hover:opacity-100 transition-all"
                >
                  <EventImage
                    src={event.bannerUrl}
                    catalog
                    alt={event.title}
                    fill={false}
                    width={96}
                    height={80}
                    className="h-20 w-24 rounded-xl object-cover grayscale shrink-0 bg-slate-100 dark:bg-slate-800"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      Đã kết thúc
                    </span>
                    <h3 className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-200 truncate">
                      {event.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate">
                      {formatDateTime(event.startTime)} · {event.city}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* SECTION 6: Help, Refund, Terms, Privacy & Contact Anchors */}
        <section id="help" className="scroll-mt-20 grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
          <div id="refund" className="scroll-mt-20 bg-white dark:bg-[#132220] rounded-2xl border border-border p-5 space-y-2.5 shadow-xs">
            <div className="flex items-center gap-2 text-[#0F766E] dark:text-teal-400 font-bold text-sm">
              <HelpCircle className="w-4 h-4 shrink-0" />
              <h3>Quy định Giữ chỗ &amp; Hủy đơn</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Đơn giữ chỗ có hiệu lực tối đa <strong>10 phút</strong>. Bạn có thể chủ động hủy đơn giữ chỗ bất kỳ lúc nào trước khi thanh toán để hoàn trả ghế về kho. Vé đã xuất mã QR chỉ được hoàn tiền khi sự kiện thông báo dời lịch hoặc hủy bỏ bởi Ban tổ chức.
            </p>
          </div>

          <div id="terms" className="scroll-mt-20 bg-white dark:bg-[#132220] rounded-2xl border border-border p-5 space-y-2.5 shadow-xs">
            <div id="privacy" className="scroll-mt-20 flex items-center gap-2 text-[#0F766E] dark:text-teal-400 font-bold text-sm">
              <FileText className="w-4 h-4 shrink-0" />
              <h3>Điều khoản &amp; Bảo mật Vé QR</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Mỗi mã vé QR là duy nhất và chỉ cho phép <strong>01 lượt check-in</strong> hợp lệ cho đúng suất diễn đã chọn. Tuyệt đối không chia sẻ ảnh chụp mã QR công khai trên mạng xã hội. Thông tin cá nhân của người mua được mã hóa và chỉ phục vụ xác thực vào cổng.
            </p>
          </div>

          <div id="contact" className="scroll-mt-20 bg-white dark:bg-[#132220] rounded-2xl border border-border p-5 space-y-2.5 shadow-xs">
            <div className="flex items-center gap-2 text-[#0F766E] dark:text-teal-400 font-bold text-sm">
              <PhoneCall className="w-4 h-4 shrink-0" />
              <h3>Tổng đài Hỗ trợ Khách hàng</h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Cần hỗ trợ tra cứu đơn thanh toán hoặc gửi lại file vé PDF? Liên hệ ngay Hotline{" "}
              <strong className="text-slate-900 dark:text-white">1900 6868</strong> hoặc email{" "}
              <a href="mailto:support@ezticket.vn" className="text-[#0F766E] dark:text-teal-400 underline font-semibold">
                support@ezticket.vn
              </a>{" "}
              (phản hồi nhanh trong vòng 2 giờ làm việc).
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold pt-0.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Hỗ trợ trực chiến tại cổng các sự kiện lớn</span>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
