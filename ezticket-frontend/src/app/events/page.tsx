"use client";

import React, { Suspense, useRef, useState, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { CustomSelect } from "@/components/ui/custom-select";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { EventImage } from "@/components/ui/event-image";
import { usePublicEvents } from "@/hooks/use-public-events";
import { useClientPagination } from "@/hooks/use-client-pagination";
import { Input } from "@/components/ui/input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardFooter, CardHeader } from "@/components/ui/card";
import {
  Search,
  Calendar,
  MapPin,
  RotateCcw,
  ArrowRight,
  Ticket,
  Sparkles,
  SlidersHorizontal,
} from "lucide-react";
import { cn, isEventPast, normalizeVi, normalizeVietnamIso } from "@/lib/utils";

const CATEGORY_EQUIVALENTS: Record<string, string[]> = {
  "am-nhac": ["am-nhac", "music", "nhac"],
  music: ["am-nhac", "music", "nhac"],
  "cong-nghe": ["cong-nghe", "tech", "technology", "hoi-thao-workshop"],
  technology: ["cong-nghe", "tech", "technology", "hoi-thao-workshop"],
  "the-thao": ["the-thao", "sports", "sport"],
  sports: ["the-thao", "sports", "sport"],
  workshop: ["workshop", "hoi-thao", "hoi-thao-workshop"],
  "nghe-thuat": ["nghe-thuat", "arts", "art", "kich", "theatersandart", "san-khau-nghe-thuat"],
  arts: ["nghe-thuat", "arts", "art", "kich", "theatersandart", "san-khau-nghe-thuat"],
};

export default function EventsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615]" />}>
      <EventsPageWrapper />
    </Suspense>
  );
}

function EventsPageWrapper() {
  const searchParams = useSearchParams();
  return (
    <EventsPageContent
      key={searchParams.toString()}
      initialQuery={searchParams.get("q") ?? ""}
      initialCity={searchParams.get("city") || "ALL"}
      initialCategory={searchParams.get("category") || "ALL"}
    />
  );
}

function EventsPageContent({
  initialQuery,
  initialCity,
  initialCategory,
}: {
  initialQuery: string;
  initialCity: string;
  initialCategory: string;
}) {
  const { events, loading, error } = usePublicEvents();
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedCity, setSelectedCity] = useState(initialCity);
  const [selectedTimeRange, setSelectedTimeRange] = useState("ALL");
  const [quickFilter, setQuickFilter] = useState<"ALL" | "SELLING" | "FREE">("ALL");
  const [sortBy, setSortBy] = useState<"NEWEST" | "PRICE_ASC" | "PRICE_DESC">("NEWEST");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const categories = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const event of events) {
      if (!map.has(event.category.slug)) {
        map.set(event.category.slug, { id: event.category.slug, name: event.category.name });
      }
    }
    // Ensure initialCategory from URL has an option label even if slug differs slightly
    if (initialCategory !== "ALL" && !map.has(initialCategory)) {
      const labelMap: Record<string, string> = {
        "am-nhac": "Âm nhạc & Concert",
        "cong-nghe": "Công nghệ",
        "the-thao": "Thể thao",
        workshop: "Hội thảo & Workshop",
        "nghe-thuat": "Sân khấu & Nghệ thuật",
      };
      if (labelMap[initialCategory]) {
        map.set(initialCategory, { id: initialCategory, name: labelMap[initialCategory] });
      }
    }
    return [{ id: "ALL", name: "Tất cả danh mục" }, ...Array.from(map.values())];
  }, [events, initialCategory]);

  const cities = useMemo(
    () => [
      "ALL",
      ...new Set(
        [
          "Hà Nội",
          "TP. Hồ Chí Minh",
          "Đà Nẵng",
          "Cần Thơ",
          ...(selectedCity !== "ALL" ? [selectedCity] : []),
          ...events.map((event) => event.city),
        ].filter(Boolean)
      ),
    ],
    [events, selectedCity]
  );

  const timeRanges = useMemo(
    () => [
      { id: "ALL", name: "Tất cả thời gian" },
      ...Array.from(
        new Set(events.flatMap((event) => event.showings.map((s) => s.startTime.slice(0, 7))))
      )
        .sort()
        .map((month) => ({
          id: month,
          name: `Tháng ${month.slice(5)} / ${month.slice(0, 4)}`,
        })),
    ],
    [events]
  );

  const filteredEvents = useMemo(() => {
    return events
      .filter((event) => {
        if (searchQuery.trim()) {
          const query = normalizeVi(searchQuery);
          const matchesTitle = normalizeVi(event.title).includes(query);
          const matchesDesc = normalizeVi(event.description).includes(query);
          const matchesVenue = normalizeVi(event.venue).includes(query);
          const matchesCity = normalizeVi(event.city).includes(query);
          const matchesCat = normalizeVi(event.category.name).includes(query);
          if (!matchesTitle && !matchesDesc && !matchesVenue && !matchesCity && !matchesCat) {
            return false;
          }
        }

        if (selectedCategory !== "ALL") {
          const equivalents = CATEGORY_EQUIVALENTS[selectedCategory];
          const eventSlug = event.category.slug.toLowerCase();
          if (equivalents) {
            if (!equivalents.some((eq) => eventSlug.includes(eq))) return false;
          } else if (event.category.slug !== selectedCategory) {
            return false;
          }
        }

        if (selectedCity !== "ALL" && event.city !== selectedCity) {
          return false;
        }

        if (selectedTimeRange !== "ALL") {
          if (!event.showings.some((s) => s.startTime.startsWith(selectedTimeRange))) {
            return false;
          }
        }

        if (quickFilter === "SELLING" && !(event.salesOpen && event.status === "OPEN")) {
          return false;
        }

        if (quickFilter === "FREE" && !(event.ticketTypes.length > 0 && event.minPrice === 0)) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "PRICE_ASC") return a.minPrice - b.minPrice;
        if (sortBy === "PRICE_DESC") return b.minPrice - a.minPrice;
        if (a.salesOpen !== b.salesOpen) return a.salesOpen ? -1 : 1;
        const nextTime = (event: typeof a) =>
          event.showings.find((showing) => showing.salesOpen)?.startTime ?? event.startTime;
        return new Date(normalizeVietnamIso(nextTime(a))).getTime() - new Date(normalizeVietnamIso(nextTime(b))).getTime();
      });
  }, [events, searchQuery, selectedCategory, selectedCity, selectedTimeRange, quickFilter, sortBy]);

  const gridTopRef = useRef<HTMLElement>(null);

  const {
    currentPage,
    pageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedEvents,
    setPage,
    setPageSize,
    resetPage,
  } = useClientPagination(filteredEvents, 12);

  const scrollToEventsTop = () => {
    gridTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    scrollToEventsTop();
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    scrollToEventsTop();
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedCategory("ALL");
    setSelectedCity("ALL");
    setSelectedTimeRange("ALL");
    setQuickFilter("ALL");
    setSortBy("NEWEST");
    resetPage();
  };

  const isFiltered =
    searchQuery.trim() !== "" ||
    selectedCategory !== "ALL" ||
    selectedCity !== "ALL" ||
    selectedTimeRange !== "ALL" ||
    quickFilter !== "ALL";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      {/* Page Hero & Filter Console */}
      <section className="relative overflow-hidden border-b border-border/60 bg-gradient-to-b from-[#072623] via-[#0B3B36] to-[#0F766E] text-white pt-10 pb-12">
        <div className="pointer-events-none absolute -top-20 right-10 h-72 w-72 rounded-full bg-amber-400/15 blur-3xl" />
        <div className="container mx-auto max-w-7xl px-4 sm:px-6 relative z-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/10 border border-white/15 text-teal-200 mb-3">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                Danh mục vé chính thức EzTicket
              </span>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                Khám phá &amp; Săn vé Sự kiện
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-teal-100/85 max-w-xl">
                Tra cứu lịch diễn, lọc theo thành phố, thời gian tổ chức và chọn hạng vé ưng ý với giá niêm yết minh bạch.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start md:self-auto">
              <span className="text-xs text-teal-100/80 font-medium">Sắp xếp:</span>
              <CustomSelect
                ariaLabel="Sắp xếp sự kiện"
                value={sortBy}
                onChange={(val) => {
                  setSortBy(val as typeof sortBy);
                  resetPage();
                }}
                align="right"
                options={[
                  { value: "NEWEST", label: "Sắp diễn ra gần nhất" },
                  { value: "PRICE_ASC", label: "Giá vé: Thấp đến Cao" },
                  { value: "PRICE_DESC", label: "Giá vé: Cao đến Thấp" },
                ]}
                triggerClassName="h-9 min-w-[185px] bg-white dark:bg-[#132220] text-slate-800 dark:text-slate-100 border-white/20"
              />
            </div>
          </div>

          {/* Search & Filter Panel */}
          <div className="mt-7 rounded-2xl border border-border bg-card text-card-foreground p-4 sm:p-5 shadow-2xl space-y-4">
            {/* Top Search Input */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder="Tìm theo tên sự kiện, nghệ sĩ, địa điểm tổ chức (Hà Nội, TP.HCM, SECC...)"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    resetPage();
                  }}
                  className="h-11 pl-10 pr-14 text-base sm:text-sm bg-background border-border rounded-xl"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      resetPage();
                    }}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Xóa
                  </button>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setMobileFiltersOpen((open) => !open)}
                aria-expanded={mobileFiltersOpen}
                className="sm:hidden h-11 px-3 rounded-xl gap-1.5 shrink-0 text-xs font-semibold"
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>Lọc</span>
                {(selectedCategory !== "ALL" || selectedCity !== "ALL" || selectedTimeRange !== "ALL") && (
                  <span className="h-2 w-2 rounded-full bg-[#0F766E]" />
                )}
              </Button>
            </div>

            {/* Filter Dropdowns Grid */}
            <div
              className={cn(
                "grid-cols-1 sm:grid-cols-3 gap-3",
                mobileFiltersOpen ? "grid" : "hidden sm:grid"
              )}
            >
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  Danh mục sự kiện
                </label>
                <CustomSelect
                  ariaLabel="Lọc theo danh mục"
                  value={selectedCategory}
                  onChange={(val) => {
                    setSelectedCategory(val);
                    resetPage();
                  }}
                  options={categories.map((c) => ({ value: c.id, label: c.name }))}
                  className="w-full"
                  triggerClassName="w-full h-10 bg-background"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  Địa điểm / Tỉnh thành
                </label>
                <CustomSelect
                  ariaLabel="Lọc theo địa điểm"
                  value={selectedCity}
                  onChange={(val) => {
                    setSelectedCity(val);
                    resetPage();
                  }}
                  options={[
                    { value: "ALL", label: "Tất cả địa điểm" },
                    ...cities.filter((c) => c !== "ALL").map((city) => ({ value: city, label: city })),
                  ]}
                  className="w-full"
                  triggerClassName="w-full h-10 bg-background"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  Tháng tổ chức
                </label>
                <CustomSelect
                  ariaLabel="Lọc theo thời gian tổ chức"
                  value={selectedTimeRange}
                  onChange={(val) => {
                    setSelectedTimeRange(val);
                    resetPage();
                  }}
                  options={timeRanges.map((t) => ({ value: t.id, label: t.name }))}
                  className="w-full"
                  triggerClassName="w-full h-10 bg-background"
                />
              </div>
            </div>

            {/* Quick Status Pills & Count Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "ALL", label: "Tất cả sự kiện" },
                    { id: "SELLING", label: "Đang mở bán" },
                    { id: "FREE", label: "Vé miễn phí" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setQuickFilter(item.id);
                      resetPage();
                    }}
                    className={cn(
                      "px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer border",
                      quickFilter === item.id
                        ? "bg-[#0F766E] text-white border-[#0F766E]"
                        : "bg-background text-muted-foreground border-border hover:border-[#0F766E]/50 hover:text-foreground"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <span className="text-muted-foreground">
                  Tìm thấy <strong className="text-foreground font-bold">{filteredEvents.length}</strong>{" "}
                  sự kiện phù hợp
                </span>
                {isFiltered && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleResetFilters}
                    className="h-7 gap-1.5 text-xs text-primary hover:text-primary hover:bg-primary/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Đặt lại
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Events Listing Grid */}
      <main
        ref={gridTopRef}
        id="events-catalog-grid"
        className="scroll-mt-20 container mx-auto max-w-7xl px-4 py-10 sm:px-6 flex-1"
      >
        {loading && (
          <p role="status" className="mb-6 text-sm text-muted-foreground">
            Đang tải danh sách sự kiện…
          </p>
        )}
        {error && (
          <p role="alert" className="mb-6 text-sm text-destructive">
            Không tải được sự kiện: {error}. Hãy kiểm tra backend đang chạy.
          </p>
        )}
        {filteredEvents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center max-w-lg mx-auto space-y-4 my-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <Search className="h-7 w-7" />
            </div>
            <h3 className="text-lg font-bold text-foreground">Không tìm thấy sự kiện nào</h3>
            <p className="text-sm text-muted-foreground">
              Không có chương trình nào khớp với tiêu chí lọc hiện tại của bạn. Hãy thử từ khóa khác hoặc đặt lại bộ lọc.
            </p>
            <Button onClick={handleResetFilters} variant="outline" className="gap-2">
              <RotateCcw className="h-4 w-4" /> Đặt lại bộ lọc tìm kiếm
            </Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {paginatedEvents.map((event) => {
              const startDate = new Date(normalizeVietnamIso(event.startTime));
              const formattedDate = startDate.toLocaleDateString("vi-VN", {
                timeZone: "Asia/Ho_Chi_Minh",
                weekday: "short",
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              });
              const formattedTime = startDate.toLocaleTimeString("vi-VN", {
                timeZone: "Asia/Ho_Chi_Minh",
                hour: "2-digit",
                minute: "2-digit",
              });
              const isSelling = event.salesOpen && event.status === "OPEN";
              const ended = isEventPast(event.status, event.salesOpen, event.endTime, event.startTime);

              return (
                <Card
                  key={event.id}
                  className="group overflow-hidden rounded-2xl border-border bg-card shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/45 flex flex-col"
                >
                  {/* Clickable Banner Image */}
                  <Link
                    href={`/events/${event.slug}`}
                    className="relative h-48 w-full overflow-hidden bg-muted block"
                    style={{ backgroundImage: "url('/event-placeholder.svg')", backgroundSize: "cover", backgroundPosition: "center" }}
                  >
                    <EventImage
                      src={event.bannerUrl}
                      alt={event.title}
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

                    {/* Category Pill */}
                    <Badge className="absolute top-3 left-3 bg-black/65 backdrop-blur-md text-white text-[11px] font-semibold border-white/20">
                      {event.category.name}
                    </Badge>

                    {/* Sales Status Badge */}
                    <span
                      className={cn(
                        "absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold shadow-xs",
                        isSelling
                          ? "bg-emerald-600/95 text-white"
                          : ended
                            ? "bg-slate-700/90 text-slate-200"
                            : event.status === "SOLD_OUT"
                              ? "bg-rose-600/95 text-white"
                              : "bg-amber-500/95 text-slate-950"
                      )}
                    >
                      {isSelling && <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />}
                      {isSelling
                        ? "Đang mở bán"
                        : ended
                          ? "Đã kết thúc"
                          : event.status === "SOLD_OUT"
                            ? "Hết vé"
                            : "Tạm đóng"}
                    </span>

                    {/* Date & City on banner */}
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-xs text-white/95">
                      <span className="flex items-center gap-1.5 font-medium truncate">
                        <Calendar className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                        <span className="truncate">
                          {formattedTime} · {formattedDate}
                        </span>
                      </span>
                      {event.showings.length > 1 && (
                        <span className="px-2 py-0.5 rounded-md bg-white/20 backdrop-blur-xs text-[10px] font-bold shrink-0">
                          {event.showings.length} suất
                        </span>
                      )}
                    </div>
                  </Link>

                  {/* Body Content */}
                  <CardHeader className="p-5 pb-3 flex-1">
                    <Link href={`/events/${event.slug}`} className="block">
                      <h3 className="text-base font-bold tracking-tight text-foreground line-clamp-2 group-hover:text-primary transition-colors leading-snug">
                        {event.title}
                      </h3>
                    </Link>
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-1.5 leading-relaxed">
                      {event.description}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-3 pt-1">
                      <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">
                        {event.venue}
                        {event.city ? ` · ${event.city}` : ""}
                      </span>
                    </div>
                  </CardHeader>

                  {/* Perforated Ticket Footer */}
                  <CardFooter className="p-5 pt-3.5 border-t border-dashed border-border flex items-center justify-between bg-muted/15">
                    <div>
                      <span className="text-[11px] text-muted-foreground block">Giá vé từ</span>
                      <span className="font-mono text-base font-extrabold text-primary">
                        {event.ticketTypes.length === 0
                          ? "Đang cập nhật"
                          : event.minPrice > 0
                            ? `${event.minPrice.toLocaleString("vi-VN")} ₫`
                            : "Miễn phí"}
                      </span>
                    </div>

                    <Link
                      href={`/events/${event.slug}`}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "gap-1.5 rounded-xl font-semibold shadow-xs shadow-primary/20"
                      )}
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      <span>{isSelling ? "Đặt vé" : "Chi tiết"}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </CardFooter>
                </Card>
              );
            })}
            </div>

            <PaginationBar
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={totalItems}
              pageSize={pageSize}
              itemLabel="sự kiện"
              ariaLabel="Phân trang sự kiện"
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
              pageSizeOptions={[6, 12, 24]}
            />
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
