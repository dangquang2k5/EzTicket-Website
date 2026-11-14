"use client";

import React, { Suspense, useState, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { CustomSelect } from "@/components/ui/custom-select";
import { usePublicEvents } from "@/hooks/use-public-events";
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
} from "lucide-react";
import { cn } from "@/lib/utils";

export default function EventsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F5F0]" />}>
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
    />
  );
}

function EventsPageContent({
  initialQuery,
  initialCity,
}: {
  initialQuery: string;
  initialCity: string;
}) {
  const { events, loading, error } = usePublicEvents();
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedCity, setSelectedCity] = useState(initialCity);
  const [selectedTimeRange, setSelectedTimeRange] = useState("ALL");
  const [sortBy, setSortBy] = useState<"NEWEST" | "PRICE_ASC" | "PRICE_DESC">("NEWEST");

  const categories = [{ id: "ALL", name: "Tất cả danh mục" },
    ...Array.from(new Map(events.map(event => [event.category.slug,
      { id: event.category.slug, name: event.category.name }])).values())];

  const cities = ["ALL", ...new Set(events.map(event => event.city).filter(Boolean))];

  const timeRanges = [{ id: "ALL", name: "Tất cả thời gian" },
    ...Array.from(new Set(events.flatMap(event => event.showings.map(s => s.startTime.slice(0, 7))))).sort().map(month =>
      ({ id: month, name: `Tháng ${month.slice(5)} / ${month.slice(0, 4)}` }))];

  // Filtering Logic
  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      // 1. Keyword search (title, description, venue, city)
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchesTitle = event.title.toLowerCase().includes(query);
        const matchesDesc = event.description.toLowerCase().includes(query);
        const matchesVenue = event.venue.toLowerCase().includes(query);
        const matchesCity = event.city.toLowerCase().includes(query);
        if (!matchesTitle && !matchesDesc && !matchesVenue && !matchesCity) {
          return false;
        }
      }

      // 2. Category Filter
      if (selectedCategory !== "ALL" && event.category.slug !== selectedCategory) {
        return false;
      }

      // 3. City / Location Filter
      if (selectedCity !== "ALL" && event.city !== selectedCity) {
        return false;
      }

      // 4. Time range filter
      if (selectedTimeRange !== "ALL") {
        if (!event.showings.some(s => s.startTime.startsWith(selectedTimeRange))) {
          return false;
        }
      }

      return true;
    }).sort((a, b) => {
      if (sortBy === "PRICE_ASC") return a.minPrice - b.minPrice;
      if (sortBy === "PRICE_DESC") return b.minPrice - a.minPrice;
      if (a.salesOpen !== b.salesOpen) return a.salesOpen ? -1 : 1;
      const nextTime = (event: typeof a) => event.showings.find(showing => showing.salesOpen)?.startTime ?? event.startTime;
      return new Date(nextTime(a)).getTime() - new Date(nextTime(b)).getTime();
    });
  }, [events, searchQuery, selectedCategory, selectedCity, selectedTimeRange, sortBy]);

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedCategory("ALL");
    setSelectedCity("ALL");
    setSelectedTimeRange("ALL");
    setSortBy("NEWEST");
  };

  const isFiltered =
    searchQuery.trim() !== "" ||
    selectedCategory !== "ALL" ||
    selectedCity !== "ALL" ||
    selectedTimeRange !== "ALL";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      {/* Page Header */}
      <section className="relative overflow-hidden border-b border-border/40 bg-gradient-to-b from-primary/10 via-background to-background py-10 sm:py-14">
        <div className="container mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <Badge variant="outline" className="text-xs border-primary/30 text-primary mb-2">
                Sự kiện trên EzTicket
              </Badge>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Khám phá & Đặt vé sự kiện
              </h1>
              <p className="mt-2 text-sm text-muted-foreground max-w-xl">
                Tìm kiếm hàng trăm chương trình hòa nhạc, đại hội âm nhạc EDM, hội thảo công nghệ và sự kiện thể thao đỉnh cao trên toàn quốc.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground font-medium">Sắp xếp:</span>
              <CustomSelect
                ariaLabel="Sắp xếp sự kiện"
                value={sortBy}
                onChange={(val) => setSortBy(val as typeof sortBy)}
                align="right"
                options={[
                  { value: "NEWEST", label: "Sắp diễn ra gần nhất" },
                  { value: "PRICE_ASC", label: "Giá vé: Thấp đến Cao" },
                  { value: "PRICE_DESC", label: "Giá vé: Cao đến Thấp" },
                ]}
                triggerClassName="h-9 min-w-[185px]"
              />
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="mt-8 rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-xl space-y-4">
            {/* Top Search Input */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <Input
                placeholder="Tìm theo tên sự kiện, nghệ sĩ, địa điểm tổ chức (Hà Nội, TP.HCM, SECC...)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-12 pl-11 pr-4 text-sm bg-background border-border shadow-inner rounded-xl"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
                >
                  Xóa
                </button>
              )}
            </div>

            {/* Filter Pills / Dropdowns Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Category Dropdown */}
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  Danh mục sự kiện
                </label>
                <CustomSelect
                  ariaLabel="Lọc theo danh mục"
                  value={selectedCategory}
                  onChange={(val) => setSelectedCategory(val)}
                  options={categories.map((c) => ({ value: c.id, label: c.name }))}
                  className="w-full"
                  triggerClassName="w-full h-10 bg-background"
                />
              </div>

              {/* City Dropdown */}
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  Địa điểm / Tỉnh thành
                </label>
                <CustomSelect
                  ariaLabel="Lọc theo địa điểm"
                  value={selectedCity}
                  onChange={(val) => setSelectedCity(val)}
                  options={[
                    { value: "ALL", label: "Tất cả địa điểm" },
                    ...cities.filter((c) => c !== "ALL").map((city) => ({ value: city, label: city })),
                  ]}
                  className="w-full"
                  triggerClassName="w-full h-10 bg-background"
                />
              </div>

              {/* Time Range Dropdown */}
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  Thời gian tổ chức
                </label>
                <CustomSelect
                  ariaLabel="Lọc theo thời gian tổ chức"
                  value={selectedTimeRange}
                  onChange={(val) => setSelectedTimeRange(val)}
                  options={timeRanges.map((t) => ({ value: t.id, label: t.name }))}
                  className="w-full"
                  triggerClassName="w-full h-10 bg-background"
                />
              </div>
            </div>

            {/* Filter Status & Reset */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border text-xs">
              <span className="text-muted-foreground">
                Tìm thấy{" "}
                <strong className="text-foreground font-bold">{filteredEvents.length}</strong> sự kiện phù hợp
              </span>
              {isFiltered && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                  className="h-8 gap-1.5 text-xs text-primary hover:text-primary hover:bg-primary/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Đặt lại bộ lọc
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Events Listing Grid */}
      <main className="container mx-auto max-w-7xl px-4 py-12 sm:px-6 flex-1">
        {loading && <p role="status" className="mb-6 text-sm text-muted-foreground">Đang tải danh sách sự kiện…</p>}
        {error && <p role="alert" className="mb-6 text-sm text-destructive">Không tải được sự kiện: {error}. Hãy kiểm tra backend đang chạy.</p>}
        {filteredEvents.length === 0 ? (
          /* Empty State */
          <div className="rounded-2xl border border-dashed border-border p-12 text-center max-w-lg mx-auto space-y-4 my-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <Search className="h-7 w-7" />
            </div>
            <h3 className="text-lg font-bold text-foreground">Không tìm thấy sự kiện nào</h3>
            <p className="text-sm text-muted-foreground">
              Không có sự kiện nào khớp với tiêu chí tìm kiếm hiện tại của bạn. Vui lòng thử từ khóa khác hoặc xóa bớt bộ lọc.
            </p>
            <Button onClick={handleResetFilters} variant="outline" className="gap-2">
              <RotateCcw className="h-4 w-4" /> Đặt lại bộ lọc tìm kiếm
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEvents.map((event) => {
              const startDate = new Date(event.startTime);
              const formattedDate = startDate.toLocaleDateString("vi-VN", {
                weekday: "short",
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              });
              const formattedTime = startDate.toLocaleTimeString("vi-VN", {
                hour: "2-digit",
                minute: "2-digit",
              });

              return (
                <Card
                  key={event.id}
                  className="group overflow-hidden rounded-2xl border-border bg-card shadow-md transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:border-primary/40 flex flex-col"
                >
                  {/* Banner Image */}
                  <div className="relative h-48 w-full overflow-hidden bg-muted">
                    <img
                      src={event.bannerUrl}
                      onError={e => { e.currentTarget.src = "/event-placeholder.svg"; }}
                      alt={event.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    
                    {/* Category Pill */}
                    <Badge className="absolute top-3 left-3 bg-black/60 backdrop-blur-md text-white text-[11px] font-semibold border-white/20">
                      {event.category.name}
                    </Badge>

                    {/* City Badge */}
                    <Badge className="absolute top-3 right-3 bg-primary text-primary-foreground text-[11px] font-bold shadow-sm">
                      {event.city}
                    </Badge>

                    {/* Date on banner */}
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-white/90">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Calendar className="h-3.5 w-3.5 text-primary" />
                        {formattedTime}, {formattedDate} · {event.showings.length} suất
                      </span>
                    </div>
                  </div>

                  {/* Body Content */}
                  <CardHeader className="p-5 pb-3 flex-1">
                    <h3 className="text-lg font-bold tracking-tight text-foreground line-clamp-2 group-hover:text-primary transition-colors">
                      {event.title}
                    </h3>
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-1.5 leading-relaxed">
                      {event.description}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-3">
                      <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{event.venue}</span>
                    </div>
                  </CardHeader>

                  {/* Footer & Price */}
                  <CardFooter className="p-5 pt-3 border-t border-border/60 flex items-center justify-between bg-muted/20">
                    <div>
                      <span className="text-[11px] text-muted-foreground block">Giá chỉ từ</span>
                      <span className="font-mono text-base font-extrabold text-primary">
                        {event.minPrice.toLocaleString("vi-VN")} ₫
                      </span>
                    </div>

                    <Link
                      href={`/events/${event.slug}`}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "gap-1.5 shadow-sm shadow-primary/25"
                      )}
                    >
                      Chi tiết <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
