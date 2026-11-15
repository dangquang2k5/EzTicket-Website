"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { CustomSelect } from "@/components/ui/custom-select";
import { usePublicEvents } from "@/hooks/use-public-events";
import { MOCK_EVENTS } from "@/data/mock-events";
import {
  Search,
  Calendar,
  MapPin,
  Sparkles,
  ArrowRight,
  Ticket,
  ShieldCheck,
  Clock,
  QrCode,
  Flame,
  Music,
  Cpu,
  Trophy,
  Palette,
  Layers,
} from "lucide-react";

export default function HomePage() {
  const { events: apiEvents } = usePublicEvents();
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedCity, setSelectedCity] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"DATE" | "PRICE_ASC" | "PRICE_DESC">("DATE");

  // Fallback to MOCK_EVENTS if API returns no events
  const allEvents = useMemo(() => {
    if (apiEvents && apiEvents.length > 0) {
      return apiEvents.map((e) => ({
        id: e.id,
        title: e.title,
        slug: e.slug,
        description: e.description,
        categorySlug: e.category.slug,
        categoryName: e.category.name,
        bannerUrl: e.bannerUrl || "/event-placeholder.svg",
        venue: e.venue,
        city: e.city,
        startTime: e.startTime,
        endTime: e.endTime,
        minPrice: e.minPrice,
        status: e.salesOpen ? "OPEN" : e.status === "CLOSED" ? "CLOSED" : "ENDED",
      }));
    }
    return MOCK_EVENTS.map((e) => ({
      id: e.id,
      title: e.title,
      slug: e.slug,
      description: e.description,
      categorySlug: e.category.slug,
      categoryName: e.category.name,
      bannerUrl: e.bannerUrl,
      venue: e.venue,
      city: e.city,
      startTime: e.startTime,
      endTime: e.endTime,
      minPrice: e.minPrice,
      status: e.status,
    }));
  }, [apiEvents]);

  // Categories with icons
  const categories = [
    { id: "ALL", name: "Tất cả sự kiện", icon: Layers },
    { id: "am-nhac", match: ["am-nhac", "music"], name: "Âm nhạc & Concert", icon: Music },
    { id: "cong-nghe", match: ["cong-nghe", "tech"], name: "Công nghệ", icon: Cpu },
    { id: "the-thao", match: ["the-thao", "sports"], name: "Thể thao", icon: Trophy },
    { id: "workshop", match: ["workshop", "arts"], name: "Workshop & Nghệ thuật", icon: Palette },
  ];

  const cities = ["ALL", "Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng"];

  // Format date time helper: 20:00 · 15/11/2026
  const formatDateTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      const hours = String(date.getHours()).padStart(2, "0");
      const minutes = String(date.getMinutes()).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const year = date.getFullYear();
      return `${hours}:${minutes} · ${day}/${month}/${year}`;
    } catch {
      return isoString;
    }
  };

  const formatDateBadge = (isoString: string) => {
    try {
      const date = new Date(isoString);
      const day = String(date.getDate()).padStart(2, "0");
      const month = String(date.getMonth() + 1).padStart(2, "0");
      return { day, month: `Th${month}` };
    } catch {
      return { day: "--", month: "---" };
    }
  };

  // Featured event for Hero Spotlight
  const featuredEvent = useMemo(() => {
    return (
      allEvents.find((e) => e.slug === "symphony-of-the-future-2026") ||
      allEvents.find((e) => e.status === "OPEN") ||
      allEvents[0]
    );
  }, [allEvents]);

  // Filter upcoming & ended
  const upcomingEvents = useMemo(() => {
    const filtered = allEvents
      .filter((e) => e.status !== "ENDED")
      .filter((e) => {
        if (selectedCategory === "ALL") return true;
        const catObj = categories.find((c) => c.id === selectedCategory);
        const slugLower = e.categorySlug.toLowerCase();
        if (catObj?.match) {
          return catObj.match.some((m) => slugLower.includes(m));
        }
        return slugLower.includes(selectedCategory.toLowerCase());
      })
      .filter((e) => {
        if (selectedCity === "ALL") return true;
        return e.city === selectedCity;
      })
      .filter((e) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase().trim();
        return (
          e.title.toLowerCase().includes(q) ||
          e.venue.toLowerCase().includes(q) ||
          e.city.toLowerCase().includes(q) ||
          e.categoryName.toLowerCase().includes(q)
        );
      });

    return [...filtered].sort((a, b) => {
      if (sortBy === "PRICE_ASC") return a.minPrice - b.minPrice;
      if (sortBy === "PRICE_DESC") return b.minPrice - a.minPrice;
      return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
    });
  }, [allEvents, selectedCategory, selectedCity, searchQuery, sortBy]);

  const endedEvents = useMemo(() => {
    return allEvents.filter((e) => e.status === "ENDED");
  }, [allEvents]);

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      {/* HERO BANNER SECTION */}
      <section className="relative bg-gradient-to-br from-[#071E1C] via-[#0B3B36] to-[#0F766E] text-white border-b border-teal-900/40">
        {/* Ambient Decorative Glows */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-teal-400/15 blur-3xl" />
          <div className="absolute -bottom-24 right-1/4 h-80 w-80 rounded-full bg-amber-400/15 blur-3xl" />
        </div>

        <div className="container mx-auto max-w-6xl px-4 py-10 lg:py-14 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Column: Headline & Search */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-teal-200 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Nền tảng đặt vé sự kiện trực tuyến hàng đầu Việt Nam</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.15]">
                Săn vé sự kiện đỉnh cao,{" "}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-200 via-emerald-200 to-amber-300">
                  trải nghiệm trọn vẹn
                </span>
              </h1>

              <p className="text-sm sm:text-base text-teal-100/85 max-w-xl leading-relaxed">
                Từ đêm nhạc Acoustic ấm cúng, đại nhạc hội EDM bùng nổ đến các hội thảo công nghệ quốc tế. Đặt vé an toàn, giữ chỗ thông minh và nhận vé QR tức thì.
              </p>

              {/* Quick Search & City Filter Bar */}
              <div className="bg-white/95 dark:bg-[#132220]/95 backdrop-blur-md p-2 rounded-2xl shadow-2xl border border-white/20 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 max-w-2xl">
                <div className="relative flex-1 flex items-center">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm tên sự kiện, nghệ sĩ, địa điểm..."
                    className="w-full pl-10 pr-3 py-2.5 text-sm text-slate-900 dark:text-white bg-transparent focus:outline-none placeholder:text-slate-400"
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
                      label: c === "ALL" ? "Tất cả thành phố" : c,
                    }))}
                    triggerClassName="border-0 bg-transparent hover:bg-slate-100/70 dark:hover:bg-slate-800/60 px-3 py-2 text-xs sm:text-sm min-w-[165px]"
                  />
                </div>

                <Link
                  href={`/events${searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : ""}`}
                  className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D655E] text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-all shadow-md shrink-0"
                >
                  <span>Khám phá</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              {/* Trust Stats Row */}
              <div className="pt-2 grid grid-cols-3 gap-4 max-w-lg border-t border-white/10">
                <div>
                  <p className="text-lg sm:text-xl font-extrabold text-white">{allEvents.length}+</p>
                  <p className="text-[11px] text-teal-200/80">Sự kiện chọn lọc</p>
                </div>
                <div>
                  <p className="text-lg sm:text-xl font-extrabold text-amber-300">10 Phút</p>
                  <p className="text-[11px] text-teal-200/80">Giữ chỗ thông minh</p>
                </div>
                <div>
                  <p className="text-lg sm:text-xl font-extrabold text-emerald-300">100% QR</p>
                  <p className="text-[11px] text-teal-200/80">Vé điện tử tức thì</p>
                </div>
              </div>
            </div>

            {/* Right Column: Featured Spotlight Card */}
            {featuredEvent && (
              <div className="lg:col-span-5">
                <Link
                  href={`/events/${featuredEvent.slug}`}
                  className="group block relative rounded-2xl overflow-hidden bg-[#0E2422] border border-white/15 shadow-2xl transition-all duration-300 hover:-translate-y-1 hover:border-teal-400/50"
                >
                  <div className="relative h-60 sm:h-64 w-full overflow-hidden">
                    <img
                      src={featuredEvent.bannerUrl}
                      alt={featuredEvent.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      onError={(e) => {
                        e.currentTarget.src = "/event-placeholder.svg";
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#071E1C] via-[#071E1C]/40 to-transparent" />

                    <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-500 text-slate-950 shadow-md">
                        <Flame className="w-3.5 h-3.5 fill-current" />
                        Sự kiện tâm điểm
                      </span>
                      <span className="inline-block px-2.5 py-1 rounded-full text-xs font-medium bg-black/60 text-white backdrop-blur-md border border-white/15">
                        {featuredEvent.categoryName}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 space-y-3 relative">
                    <h2 className="text-lg sm:text-xl font-bold text-white group-hover:text-teal-300 transition-colors line-clamp-2">
                      {featuredEvent.title}
                    </h2>

                    <div className="space-y-1.5 text-xs text-teal-100/80">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                        <span>{formatDateTime(featuredEvent.startTime)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                        <span className="line-clamp-1">{featuredEvent.venue}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                      <div>
                        <span className="text-[11px] text-teal-200/70 block">Giá vé chỉ từ</span>
                        <span className="text-base sm:text-lg font-extrabold text-amber-300">
                          {featuredEvent.minPrice.toLocaleString("vi-VN")} ₫
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-500 group-hover:bg-teal-400 text-slate-950 font-bold text-xs transition-colors shadow-sm">
                        <Ticket className="w-3.5 h-3.5" />
                        Đặt vé ngay
                      </span>
                    </div>
                  </div>
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      <main className="container mx-auto max-w-6xl px-4 py-10 flex-1 space-y-14">
        {/* SECTION 1: Sự kiện sắp diễn ra */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0F766E] dark:text-teal-400 mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Lịch sự kiện</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Sự kiện sắp diễn ra
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Hiển thị <strong className="text-slate-900 dark:text-white">{upcomingEvents.length}</strong> sự kiện
              </span>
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
                triggerClassName="h-9 min-w-[180px]"
              />
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-2.5">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`h-9 px-4 text-xs font-semibold rounded-full inline-flex items-center gap-2 transition-all cursor-pointer ${
                    active
                      ? "bg-[#0F766E] text-white shadow-md shadow-teal-900/20 scale-[1.02]"
                      : "bg-white dark:bg-[#132220] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:border-[#0F766E]/50 hover:text-[#0F766E] dark:hover:text-teal-400"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{cat.name}</span>
                </button>
              );
            })}

            {(selectedCategory !== "ALL" || selectedCity !== "ALL" || searchQuery.trim() !== "") && (
              <button
                onClick={() => {
                  setSelectedCategory("ALL");
                  setSelectedCity("ALL");
                  setSearchQuery("");
                }}
                className="h-9 px-3 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>

          {/* Upcoming Events Grid */}
          {upcomingEvents.length === 0 ? (
            <div className="bg-white dark:bg-[#132220] rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center space-y-3">
              <Ticket className="w-10 h-10 text-slate-400 mx-auto" />
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                Không tìm thấy sự kiện phù hợp
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Thử thay đổi từ khóa tìm kiếm, danh mục hoặc thành phố để khám phá thêm nhiều sự kiện hấp dẫn khác.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {upcomingEvents.map((event) => {
                const isSelling = event.status === "OPEN";
                const dateBadge = formatDateBadge(event.startTime);
                return (
                  <Link
                    key={`${event.id}-${event.slug}`}
                    href={`/events/${event.slug}`}
                    className="group flex flex-col bg-white dark:bg-[#132220] rounded-2xl overflow-hidden border border-slate-200/90 dark:border-slate-800/90 shadow-sm hover:shadow-xl hover:-translate-y-1 hover:border-[#0F766E]/40 transition-all duration-300"
                  >
                    {/* Card Image */}
                    <div className="relative h-52 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <img
                        src={event.bannerUrl}
                        alt={event.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        onError={(e) => {
                          e.currentTarget.src = "/event-placeholder.svg";
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

                      {/* Category pill top left */}
                      <div className="absolute top-3 left-3">
                        <span className="inline-block px-3 py-1 rounded-full text-[11px] font-semibold bg-black/65 text-white backdrop-blur-md border border-white/15">
                          {event.categoryName}
                        </span>
                      </div>

                      {/* Status badge top right */}
                      <div className="absolute top-3 right-3">
                        {isSelling ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/95 text-white shadow-sm">
                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                            Đang mở bán
                          </span>
                        ) : (
                          <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/95 text-slate-950 shadow-sm">
                            Tạm đóng
                          </span>
                        )}
                      </div>

                      {/* Date Box & City bottom overlay */}
                      <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between text-white">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-white/90 bg-black/45 backdrop-blur-xs px-2.5 py-1 rounded-lg">
                          <MapPin className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                          {event.city}
                        </span>
                        <div className="bg-white dark:bg-[#0B1615] text-slate-900 dark:text-white rounded-xl px-2.5 py-1 text-center shadow-md border border-slate-100 dark:border-slate-800 leading-tight">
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
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 line-clamp-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{event.venue}</span>
                          </p>
                        </div>
                      </div>

                      <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 block">
                            Giá vé từ
                          </span>
                          <strong className="text-base font-extrabold text-[#0F766E] dark:text-teal-400">
                            {event.minPrice > 0
                              ? `${event.minPrice.toLocaleString("vi-VN")} ₫`
                              : "Miễn phí"}
                          </strong>
                        </div>

                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F766E] dark:text-teal-400 group-hover:translate-x-0.5 transition-transform bg-teal-50 dark:bg-teal-950/50 px-3 py-1.5 rounded-lg">
                          <span>Chi tiết</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Xem tất cả sự kiện */}
          <div className="flex justify-center pt-4">
            <Link
              href="/events"
              className="h-11 px-7 inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-bold bg-white dark:bg-[#132220] text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl hover:border-[#0F766E] hover:text-[#0F766E] dark:hover:text-teal-400 transition-all shadow-sm"
            >
              <span>Xem toàn bộ danh sách sự kiện</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>

        {/* SECTION 2: Tại sao chọn EzTicket */}
        <section className="bg-white dark:bg-[#132220] rounded-3xl p-6 sm:p-8 border border-slate-200/80 dark:border-slate-800/80 shadow-xs">
          <div className="text-center max-w-xl mx-auto mb-8 space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E] dark:text-teal-400">
              Trải nghiệm đặt vé chuẩn mực
            </span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              An tâm săn vé cùng EzTicket
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-4 rounded-2xl bg-[#F7F5F0]/70 dark:bg-[#0B1615]/60 border border-slate-200/60 dark:border-slate-800 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#0F766E]/10 dark:bg-teal-500/15 text-[#0F766E] dark:text-teal-400 flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Vé Điện Tử QR Tức Thì
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Nhận vé PDF & mã QR bảo mật HMAC-SHA256 ngay sau khi thanh toán thành công.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#F7F5F0]/70 dark:bg-[#0B1615]/60 border border-slate-200/60 dark:border-slate-800 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Giữ Chỗ Thông Minh 10 Phút
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Hệ thống khóa phân tán đảm bảo không trùng vé, giữ vé an toàn trong suốt 10 phút thanh toán.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#F7F5F0]/70 dark:bg-[#0B1615]/60 border border-slate-200/60 dark:border-slate-800 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Thanh Toán VNPay Bảo Mật
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Hỗ trợ thanh toán qua cổng VNPay, thẻ ngân hàng nội địa và QR Banking nhanh chóng.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#F7F5F0]/70 dark:bg-[#0B1615]/60 border border-slate-200/60 dark:border-slate-800 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Ticket className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Tồn Kho Vé Thời Gian Thực
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Cập nhật số lượng vé còn lại theo thời gian thực qua WebSocket ngay trên màn hình.
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 3: Sự kiện đã kết thúc */}
        {endedEvents.length > 0 && (
          <section className="space-y-4">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Sự kiện đã kết thúc
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Các sự kiện đã diễn ra thành công trên hệ thống EzTicket
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
              {endedEvents.map((event) => (
                <Link
                  key={`${event.id}-${event.slug}`}
                  href={`/events/${event.slug}`}
                  className="group flex flex-col bg-white dark:bg-[#132220] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800/80 opacity-85 hover:opacity-100 transition-all duration-200"
                >
                  <div className="relative h-48 w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <img
                      src={event.bannerUrl}
                      alt={event.title}
                      className="w-full h-full object-cover grayscale-30"
                      onError={(e) => {
                        e.currentTarget.src = "/event-placeholder.svg";
                      }}
                    />
                    <div className="absolute top-3 left-3">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-black/60 text-white backdrop-blur-xs">
                        {event.categoryName}
                      </span>
                    </div>
                    <div className="absolute top-3 right-3">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                        Đã kết thúc
                      </span>
                    </div>
                  </div>

                  <div className="p-4 flex flex-col flex-1 justify-between">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white line-clamp-1">
                        {event.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                        {formatDateTime(event.startTime)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {event.venue}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                      <span className="text-xs text-slate-500">
                        Từ{" "}
                        <strong className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                          {event.minPrice > 0
                            ? `${event.minPrice.toLocaleString("vi-VN")} ₫`
                            : "Miễn phí"}
                        </strong>
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
