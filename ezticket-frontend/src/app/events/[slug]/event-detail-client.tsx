"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { MOCK_EVENTS, MockTicketType } from "@/data/mock-events";
import { SeatMap } from "@/components/events/seat-map";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Calendar,
  MapPin,
  Clock,
  Ticket,
  ShieldCheck,
  Check,
  Share2,
  ArrowLeft,
  ArrowRight,
  Flame,
  AlertCircle,
  Building,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export default function EventDetailClient({ slug }: { slug: string }) {
  const router = useRouter();

  const event = MOCK_EVENTS.find((e) => e.slug === slug);
  const [selectedTier, setSelectedTier] = useState<MockTicketType | null>(null);

  if (!event) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-center max-w-md space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
              <AlertCircle className="h-8 w-8" />
            </div>
            <h2 className="text-2xl font-bold">Không tìm thấy sự kiện</h2>
            <p className="text-sm text-muted-foreground">
              Đường dẫn sự kiện không tồn tại hoặc sự kiện đã kết thúc.
            </p>
            <Link href="/events" className={buttonVariants({ variant: "outline" })}>
              <ArrowLeft className="h-4 w-4 mr-2" /> Quay lại danh sách sự kiện
            </Link>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  const startDate = new Date(event.startTime);
  const endDate = new Date(event.endTime);

  const formattedDate = startDate.toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  const formattedTime = `${startDate.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  })} - ${endDate.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`;

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      toast.success("Đã sao chép liên kết sự kiện vào bộ nhớ tạm!");
    }
  };

  const handleSelectTierForBooking = (tier: MockTicketType) => {
    setSelectedTier(tier);
    // Scrum 25 booking checkout step
    router.push(`/booking/${event.slug}?tier=${tier.id}`);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      {/* Hero Banner Section */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        {/* Blurred Backdrop */}
        <div className="absolute inset-0 opacity-25 filter blur-3xl scale-110 pointer-events-none">
          <img src={event.bannerUrl} alt="" className="w-full h-full object-cover" />
        </div>

        <div className="container mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 relative z-10">
          {/* Breadcrumbs & Action buttons */}
          <div className="flex items-center justify-between mb-6">
            <Link
              href="/events"
              className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Tất cả sự kiện
            </Link>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleShare}
                className="h-8 gap-1.5 text-xs border-slate-700 bg-slate-900/60 text-slate-200 hover:bg-slate-800"
              >
                <Share2 className="h-3.5 w-3.5" /> Chia sẻ
              </Button>
            </div>
          </div>

          {/* Hero Banner Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Banner Image */}
            <div className="lg:col-span-5 rounded-2xl overflow-hidden shadow-2xl border border-slate-800 bg-slate-900 aspect-video lg:aspect-4/3 relative">
              <img
                src={event.bannerUrl}
                alt={event.title}
                className="w-full h-full object-cover"
              />
              <Badge className="absolute top-3 left-3 bg-primary text-primary-foreground text-xs font-bold shadow-md">
                {event.category.name}
              </Badge>
              <Badge className="absolute top-3 right-3 bg-emerald-500 text-white text-xs font-bold shadow-md">
                ĐANG MỞ BÁN
              </Badge>
            </div>

            {/* Event Header Information */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="border-amber-400/40 text-amber-300 text-xs">
                  {event.city}
                </Badge>
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs text-slate-400">Đơn vị tổ chức: {event.organizer.name}</span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight text-white">
                {event.title}
              </h1>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                  <Calendar className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] text-slate-400 uppercase font-semibold">Thời gian</p>
                    <p className="text-xs font-bold text-slate-100 capitalize">{formattedDate}</p>
                    <p className="text-xs text-slate-300 mt-0.5">{formattedTime}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                  <MapPin className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] text-slate-400 uppercase font-semibold">Địa điểm</p>
                    <p className="text-xs font-bold text-slate-100">{event.venue}</p>
                    <p className="text-xs text-slate-300 mt-0.5">{event.city}, Việt Nam</p>
                  </div>
                </div>
              </div>

              {/* Price & Quick Anchor */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-800">
                <div>
                  <span className="text-xs text-slate-400 block">Giá vé từ:</span>
                  <span className="font-mono text-2xl font-black text-amber-400">
                    {event.minPrice.toLocaleString("vi-VN")} ₫
                  </span>
                  <span className="text-xs text-slate-400 ml-2">
                    - {event.maxPrice.toLocaleString("vi-VN")} ₫
                  </span>
                </div>

                <a
                  href="#ticket-pricing"
                  className={cn(
                    buttonVariants({ size: "lg" }),
                    "gap-2 bg-gradient-to-r from-primary to-indigo-600 shadow-lg shadow-primary/30"
                  )}
                >
                  <Ticket className="h-4 w-4" /> Chọn vé tham dự ngay
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Layout */}
      <main className="container mx-auto max-w-7xl px-4 py-12 sm:px-6 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Description & Seat Map */}
          <div className="lg:col-span-8 space-y-10">
            {/* 1. Article Description */}
            <div className="space-y-4">
              <h2 className="text-2xl font-bold tracking-tight border-b border-border pb-3 flex items-center gap-2">
                <Info className="h-5 w-5 text-primary" />
                Giới thiệu & Nội dung chi tiết sự kiện
              </h2>
              <div className="prose dark:prose-invert max-w-none text-sm text-muted-foreground leading-relaxed space-y-3 whitespace-pre-line">
                {event.longDescription}
              </div>
            </div>

            {/* 2. Interactive Seat Map */}
            <div className="space-y-4">
              <SeatMap
                ticketTypes={event.ticketTypes}
                onSelectTier={(tier) => setSelectedTier(tier)}
                selectedTierId={selectedTier?.id}
              />
            </div>

            {/* 3. Event Organizer Information */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Building className="h-4 w-4 text-primary" />
                  Đơn vị tổ chức sự kiện
                </CardTitle>
              </CardHeader>
              <CardContent className="flex items-center gap-4">
                <img
                  src={event.organizer.avatar}
                  alt={event.organizer.name}
                  className="h-12 w-12 rounded-full object-cover border border-border"
                />
                <div>
                  <p className="font-bold text-sm text-foreground">{event.organizer.name}</p>
                  <p className="text-xs text-muted-foreground">Kênh phân phối vé chính thức trên EzTicket</p>
                  <p className="text-xs text-primary mt-1">{event.organizer.contact}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Ticket Tiers Pricing Table (SCRUM-24 Criterion 2) */}
          <div className="lg:col-span-4" id="ticket-pricing">
            <div className="sticky top-20 space-y-4">
              <div className="rounded-2xl border border-border bg-card p-5 shadow-xl space-y-4">
                <div className="border-b border-border pb-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-foreground">Bảng giá từng hạng vé</h3>
                    <Badge variant="outline" className="text-[11px] text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                      Còn vé
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Chọn hạng vé mong muốn để tiến hành đặt chỗ (Scrum 25)
                  </p>
                </div>

                {/* Ticket Tier Cards */}
                <div className="space-y-3">
                  {event.ticketTypes.map((tier) => {
                    const remaining = tier.totalQuantity - tier.soldQuantity;
                    const isSoldOut = tier.status === "SOLD_OUT" || remaining <= 0;
                    const isSelected = selectedTier?.id === tier.id;

                    const colorBorder =
                      tier.color === "amber"
                        ? "border-amber-500/60 hover:border-amber-500"
                        : tier.color === "blue"
                        ? "border-blue-500/60 hover:border-blue-500"
                        : "border-emerald-500/60 hover:border-emerald-500";

                    return (
                      <div
                        key={tier.id}
                        onClick={() => !isSoldOut && setSelectedTier(tier)}
                        className={`rounded-xl border p-4 transition-all duration-200 cursor-pointer ${colorBorder} ${
                          isSelected
                            ? "ring-2 ring-primary bg-primary/5"
                            : "bg-card hover:bg-muted/30"
                        } ${isSoldOut ? "opacity-60 cursor-not-allowed" : ""}`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            {tier.color === "amber" && (
                              <Flame className="h-4 w-4 text-amber-500" />
                            )}
                            <span className="font-bold text-sm text-foreground">
                              {tier.name}
                            </span>
                          </div>
                          <span className="font-mono text-base font-extrabold text-primary">
                            {tier.price.toLocaleString("vi-VN")} ₫
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-xs text-muted-foreground mt-2">
                          <span>Vị trí: {tier.zone}</span>
                          <span className={remaining <= 20 ? "text-rose-500 font-semibold" : ""}>
                            {isSoldOut ? "HẾT VÉ" : `Còn ${remaining} vé`}
                          </span>
                        </div>

                        {/* Benefits Checklist */}
                        <ul className="mt-3 space-y-1 border-t border-border/50 pt-2 text-[11px] text-muted-foreground">
                          {tier.benefits.map((b, i) => (
                            <li key={i} className="flex items-center gap-1.5">
                              <Check className="h-3 w-3 text-emerald-500 shrink-0" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-3 pt-2">
                          <Button
                            size="sm"
                            disabled={isSoldOut}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectTierForBooking(tier);
                            }}
                            className={`w-full text-xs font-semibold gap-1.5 ${
                              tier.color === "amber"
                                ? "bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold"
                                : ""
                            }`}
                          >
                            {isSoldOut ? (
                              "Đã bán hết"
                            ) : (
                              <>
                                Chọn mua vé này <ArrowRight className="h-3.5 w-3.5" />
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Trust & Guarantee Box */}
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 text-xs space-y-2">
                  <div className="flex items-center gap-2 font-bold text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Cam kết bảo vệ quyền lợi người mua vé</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Vé điện tử tích hợp mã QR chống làm giả HMAC-SHA256. Giữ chỗ an toàn 10 phút trong quá trình thanh toán.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
