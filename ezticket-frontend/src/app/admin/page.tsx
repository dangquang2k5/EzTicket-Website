"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { INITIAL_ADMIN_ORDERS } from "@/data/mock-admin-data";
import { MOCK_EVENTS } from "@/data/mock-events";
import {
  Calendar,
  Ticket,
  Users,
  DollarSign,
  TrendingUp,
  ArrowUpRight,
  PlusCircle,
  ShoppingBag,
  Layers,
  QrCode,
  BarChart3,
  PieChart,
  Activity,
  CreditCard,
} from "lucide-react";
import { cn } from "@/lib/utils";

const MONTHLY_REVENUE_DATA = [
  { month: "T05", label: "Tháng 05/2026", revenue: 42, tickets: 310 },
  { month: "T06", label: "Tháng 06/2026", revenue: 58, tickets: 420 },
  { month: "T07", label: "Tháng 07/2026", revenue: 51, tickets: 380 },
  { month: "T08", label: "Tháng 08/2026", revenue: 76, tickets: 560 },
  { month: "T09", label: "Tháng 09/2026", revenue: 94, tickets: 690 },
  { month: "T10", label: "Tháng 10/2026", revenue: 112, tickets: 840 },
  { month: "T11", label: "Tháng 11/2026", revenue: 138, tickets: 1020 },
  { month: "T12", label: "Tháng 12/2026 (Dự kiến)", revenue: 155, tickets: 1180 },
];

const CATEGORY_SHARE = [
  {
    name: "Âm nhạc & Concert",
    percent: 45,
    amount: "202,8M ₫",
    color: "#0F766E",
    dotClass: "bg-[#0F766E]",
    badgeClass: "bg-teal-50 text-[#0F766E]",
  },
  {
    name: "Công nghệ & Hội thảo",
    percent: 25,
    amount: "112,7M ₫",
    color: "#3B82F6",
    dotClass: "bg-blue-500",
    badgeClass: "bg-blue-50 text-blue-700",
  },
  {
    name: "Thể thao & Giải chạy",
    percent: 18,
    amount: "81,1M ₫",
    color: "#F59E0B",
    dotClass: "bg-amber-500",
    badgeClass: "bg-amber-50 text-amber-700",
  },
  {
    name: "Nghệ thuật & Workshop",
    percent: 12,
    amount: "54,2M ₫",
    color: "#8B5CF6",
    dotClass: "bg-violet-500",
    badgeClass: "bg-violet-50 text-violet-700",
  },
];

const PAYMENT_CHANNELS = [
  { name: "VNPay QR", share: 48, amount: "216,4M ₫", barClass: "bg-blue-500", textClass: "text-blue-600" },
  { name: "VietQR Ngân hàng", share: 32, amount: "144,2M ₫", barClass: "bg-[#0F766E]", textClass: "text-[#0F766E]" },
  { name: "Ví MoMo", share: 14, amount: "63,1M ₫", barClass: "bg-pink-500", textClass: "text-pink-600" },
  { name: "Thẻ Quốc tế (Visa/Master)", share: 6, amount: "27,1M ₫", barClass: "bg-amber-500", textClass: "text-amber-600" },
];

export default function AdminPage() {
  const [chartRange, setChartRange] = useState<"6M" | "8M">("8M");
  const [hoveredBar, setHoveredBar] = useState<number | null>(6); // Default highlight T11

  const displayedMonths = chartRange === "6M" ? MONTHLY_REVENUE_DATA.slice(2) : MONTHLY_REVENUE_DATA;
  const maxRevenue = Math.max(...displayedMonths.map((d) => d.revenue), 160);

  // Compute summary stats from events & orders
  const totalTickets = MOCK_EVENTS.reduce(
    (sum, evt) => sum + evt.ticketTypes.reduce((s, t) => s + t.totalQuantity, 0),
    0
  );
  const soldTickets = MOCK_EVENTS.reduce(
    (sum, evt) => sum + evt.ticketTypes.reduce((s, t) => s + t.soldQuantity, 0),
    0
  );
  const fillRate = totalTickets > 0 ? ((soldTickets / totalTickets) * 100).toFixed(1) : "0";
  const openEventsCount = MOCK_EVENTS.filter((e) => e.status === "OPEN").length;

  const stats = [
    {
      title: "Tổng doanh thu bán vé",
      value: "450.800.000 ₫",
      change: "+18.2% so với tháng trước",
      icon: DollarSign,
      iconBg: "bg-emerald-500 text-white shadow-sm shadow-emerald-500/30",
      cardBorder: "border-t-4 border-t-emerald-500",
      trendColor: "text-emerald-600",
    },
    {
      title: "Vé đã bán / Tổng phát hành",
      value: `${soldTickets.toLocaleString("vi-VN")} / ${totalTickets.toLocaleString("vi-VN")}`,
      change: `Tỷ lệ lấp đầy ${fillRate}%`,
      icon: Ticket,
      iconBg: "bg-[#0F766E] text-white shadow-sm shadow-teal-600/30",
      cardBorder: "border-t-4 border-t-[#0F766E]",
      trendColor: "text-[#0F766E]",
    },
    {
      title: "Sự kiện đang mở bán",
      value: `${openEventsCount} / ${MOCK_EVENTS.length} Sự kiện`,
      change: "Đang hoạt động trên hệ thống",
      icon: Calendar,
      iconBg: "bg-blue-500 text-white shadow-sm shadow-blue-500/30",
      cardBorder: "border-t-4 border-t-blue-500",
      trendColor: "text-blue-600",
    },
    {
      title: "Khách hàng thành viên",
      value: "1.890 Khách hàng",
      change: "+125 tài khoản mới tuần này",
      icon: Users,
      iconBg: "bg-amber-500 text-white shadow-sm shadow-amber-500/30",
      cardBorder: "border-t-4 border-t-amber-500",
      trendColor: "text-amber-600",
    },
  ];

  // Top performing events for the performance widget
  const eventPerformance = MOCK_EVENTS.slice(0, 5).map((evt, idx) => {
    const total = evt.ticketTypes.reduce((s, t) => s + t.totalQuantity, 0);
    const sold = evt.ticketTypes.reduce((s, t) => s + t.soldQuantity, 0);
    const revenue = evt.ticketTypes.reduce((s, t) => s + t.soldQuantity * t.price, 0);
    const pct = total > 0 ? Math.min(100, Math.round((sold / total) * 100)) : 0;
    const barColors = [
      "from-[#0F766E] to-emerald-400",
      "from-blue-600 to-cyan-400",
      "from-amber-500 to-yellow-400",
      "from-violet-600 to-purple-400",
      "from-rose-500 to-pink-400",
    ];
    return {
      id: evt.id,
      title: evt.title,
      city: evt.city,
      sold,
      total,
      revenue,
      pct,
      gradient: barColors[idx % barColors.length],
    };
  });

  // SVG Donut calculation (radius = 58, circumference = 2 * pi * 58 ≈ 364.4)
  const radius = 58;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="space-y-6">
      {/* Top Executive Banner */}
      <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-r from-[#072623] via-[#0C4A43] to-[#0F766E] text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md relative overflow-hidden">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-amber-400/20 blur-2xl" />
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-1.5">
            <Badge className="bg-amber-400 text-slate-950 font-bold text-[11px]">
              Bảng Điều Khiển Trung Tâm
            </Badge>
            <span className="text-xs text-teal-100/85 font-medium flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Dữ liệu trực tuyến thời gian thực
            </span>
          </div>
          <h2 className="text-2xl font-extrabold text-white">
            Chào mừng trở lại, Ban Quản trị EzTicket!
          </h2>
          <p className="text-xs sm:text-sm text-teal-100/85 mt-1 max-w-2xl">
            Báo cáo trực quan về tăng trưởng doanh thu, cơ cấu danh mục sự kiện, tỷ lệ lấp đầy vé và dòng tiền thanh toán.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 relative z-10">
          <Link
            href="/admin/events"
            className={cn(
              buttonVariants(),
              "gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold shadow-sm border-0"
            )}
          >
            <PlusCircle className="h-4 w-4" /> Quản lý Sự kiện
          </Link>
          <Link
            href="/admin/scan"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "gap-2 bg-white/10 hover:bg-white/20 text-white border-white/25"
            )}
          >
            <QrCode className="h-4 w-4 text-amber-300" /> Soát vé QR
          </Link>
        </div>
      </div>

      {/* KPI Stats Grid with Colored Top Accent */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <Card
              key={i}
              className={cn(
                "hover:shadow-md transition-all border-slate-200/90",
                stat.cardBorder
              )}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-semibold text-slate-500">
                  {stat.title}
                </CardTitle>
                <div className={`p-2.5 rounded-xl ${stat.iconBg}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-extrabold text-slate-900">{stat.value}</div>
                <p className={`text-xs font-semibold mt-1.5 flex items-center gap-1 ${stat.trendColor}`}>
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>{stat.change}</span>
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* CHARTS ROW: Monthly Revenue Bar Chart (2/3) + Category Donut Chart (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 1. Interactive Revenue & Tickets Bar Chart */}
        <Card className="lg:col-span-2 border-slate-200/90 shadow-xs">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-teal-500/10 text-[#0F766E]">
                  <BarChart3 className="h-4 w-4" />
                </span>
                <CardTitle className="text-base font-bold text-slate-900">
                  Biểu đồ Tăng trưởng Doanh thu & Vé bán ra
                </CardTitle>
              </div>
              <CardDescription className="text-xs mt-0.5">
                Đơn vị tính: Triệu VNĐ (M ₫) · Rê chuột vào cột để xem chi tiết từng tháng
              </CardDescription>
            </div>

            <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 text-xs font-semibold self-start">
              <button
                type="button"
                onClick={() => setChartRange("6M")}
                className={cn(
                  "px-3 py-1 rounded-lg transition-all cursor-pointer",
                  chartRange === "6M"
                    ? "bg-white text-[#0F766E] shadow-xs font-bold"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                6 Tháng
              </button>
              <button
                type="button"
                onClick={() => setChartRange("8M")}
                className={cn(
                  "px-3 py-1 rounded-lg transition-all cursor-pointer",
                  chartRange === "8M"
                    ? "bg-white text-[#0F766E] shadow-xs font-bold"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                8 Tháng
              </button>
            </div>
          </CardHeader>

          <CardContent className="pt-4 space-y-5">
            {/* Highlight Info Strip for Hovered Month */}
            {hoveredBar !== null && displayedMonths[hoveredBar] && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-50 via-emerald-50/60 to-amber-50/50 border border-teal-200/70 text-xs">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#0F766E]" />
                  <span className="font-bold text-slate-800">
                    {displayedMonths[hoveredBar].label}:
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-slate-600">
                    Doanh thu:{" "}
                    <strong className="text-[#0F766E] font-mono text-sm">
                      {displayedMonths[hoveredBar].revenue},0 Triệu ₫
                    </strong>
                  </span>
                  <span className="text-slate-600">
                    Vé xuất ra:{" "}
                    <strong className="text-amber-600 font-mono text-sm">
                      {displayedMonths[hoveredBar].tickets.toLocaleString("vi-VN")} vé
                    </strong>
                  </span>
                </div>
              </div>
            )}

            {/* Bar Chart Canvas */}
            <div className="relative pt-6 pb-2 px-2">
              {/* Horizontal Grid Lines */}
              <div className="absolute inset-x-2 top-6 bottom-8 flex flex-col justify-between pointer-events-none">
                {[160, 120, 80, 40, 0].map((val) => (
                  <div
                    key={val}
                    className="w-full border-b border-dashed border-slate-200/80 flex items-center"
                  >
                    <span className="text-[10px] font-mono text-slate-400 -mt-4 bg-white pr-1">
                      {val}M
                    </span>
                  </div>
                ))}
              </div>

              {/* Bars Row */}
              <div className="relative z-10 h-52 flex items-end justify-between gap-2 sm:gap-4 pl-8 pr-2">
                {displayedMonths.map((item, idx) => {
                  const heightPct = Math.max(10, Math.round((item.revenue / maxRevenue) * 100));
                  const isActive = hoveredBar === idx;
                  const isForecast = item.month === "T12";
                  return (
                    <div
                      key={item.month}
                      onMouseEnter={() => setHoveredBar(idx)}
                      className="flex-1 flex flex-col items-center group cursor-pointer h-full justify-end"
                    >
                      {/* Value Pill Above Bar */}
                      <span
                        className={cn(
                          "mb-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-all",
                          isActive
                            ? "bg-slate-900 text-white scale-105 shadow-xs"
                            : "text-slate-600 group-hover:text-slate-900"
                        )}
                      >
                        {item.revenue}M
                      </span>

                      {/* Colored Bar */}
                      <div className="w-full max-w-[44px] h-40 flex items-end justify-center">
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={cn(
                            "w-full rounded-t-xl transition-all duration-300 relative overflow-hidden shadow-xs",
                            isForecast
                              ? "bg-gradient-to-t from-amber-500 via-amber-400 to-yellow-300"
                              : isActive
                                ? "bg-gradient-to-t from-[#0F766E] via-teal-500 to-emerald-400 shadow-md shadow-teal-500/25 scale-x-105"
                                : "bg-gradient-to-t from-[#0F766E]/85 to-teal-400/85 hover:from-[#0F766E] hover:to-emerald-400"
                          )}
                        >
                          <div className="absolute inset-x-0 top-0 h-1.5 bg-white/30" />
                        </div>
                      </div>

                      {/* Month Label */}
                      <span
                        className={cn(
                          "mt-2 text-xs font-bold transition-colors",
                          isActive ? "text-[#0F766E]" : "text-slate-500"
                        )}
                      >
                        {item.month}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chart Legend & Summary Footer */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                  <span className="h-3 w-3 rounded-sm bg-gradient-to-tr from-[#0F766E] to-emerald-400 inline-block" />
                  Doanh thu thực tế
                </span>
                <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                  <span className="h-3 w-3 rounded-sm bg-gradient-to-tr from-amber-500 to-yellow-300 inline-block" />
                  Dự báo tháng 12
                </span>
              </div>
              <span className="text-emerald-600 font-bold flex items-center gap-1">
                <TrendingUp className="h-3.5 w-3.5" />
                Tăng trưởng trung bình +22.4% / tháng
              </span>
            </div>
          </CardContent>
        </Card>

        {/* 2. Multi-Color SVG Donut Chart: Category Breakdown */}
        <Card className="border-slate-200/90 shadow-xs flex flex-col justify-between">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-violet-500/10 text-violet-600">
                <PieChart className="h-4 w-4" />
              </span>
              <CardTitle className="text-base font-bold text-slate-900">
                Cơ cấu Doanh thu theo Danh mục
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Tỷ trọng đóng góp của 4 nhóm sự kiện chính
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* SVG Donut Chart */}
            <div className="relative flex items-center justify-center py-2">
              <svg className="w-44 h-44 -rotate-90 transform" viewBox="0 0 140 140">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="transparent"
                  stroke="#F1F5F9"
                  strokeWidth="16"
                />
                {CATEGORY_SHARE.map((seg, index) => {
                  const strokeDasharray = `${(seg.percent / 100) * circumference} ${circumference}`;
                  const cumulativePercent = CATEGORY_SHARE.slice(0, index).reduce(
                    (total, previousSegment) => total + previousSegment.percent,
                    0
                  );
                  const strokeDashoffset = -((cumulativePercent / 100) * circumference);
                  return (
                    <circle
                      key={seg.name}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="transparent"
                      stroke={seg.color}
                      strokeWidth="16"
                      strokeDasharray={strokeDasharray}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="butt"
                      className="transition-all duration-500 hover:opacity-85"
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Tổng cộng
                </span>
                <span className="text-lg font-extrabold text-slate-900 font-mono">
                  450,8M ₫
                </span>
                <span className="text-[10px] font-semibold text-emerald-600">
                  100% hoàn thành
                </span>
              </div>
            </div>

            {/* Category Legend List */}
            <div className="space-y-2.5">
              {CATEGORY_SHARE.map((cat) => (
                <div
                  key={cat.name}
                  className="flex items-center justify-between text-xs p-2 rounded-xl bg-slate-50/80 border border-slate-100"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`h-3 w-3 rounded-full shrink-0 ${cat.dotClass}`} />
                    <span className="font-semibold text-slate-700 truncate">{cat.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold text-slate-900">{cat.amount}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${cat.badgeClass}`}>
                      {cat.percent}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* PAYMENT CHANNELS & TICKET TIER DISTRIBUTION BAR */}
      <Card className="border-slate-200/90 shadow-xs">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-blue-500/10 text-blue-600">
              <CreditCard className="h-4 w-4" />
            </span>
            <div>
              <CardTitle className="text-base font-bold text-slate-900">
                Tỷ trọng Kênh Thanh toán & Phương thức Giao dịch
              </CardTitle>
              <CardDescription className="text-xs">
                Thống kê dòng tiền thu về qua các cổng thanh toán điện tử
              </CardDescription>
            </div>
          </div>
          <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-700 text-xs self-start sm:self-auto">
            Tỷ lệ thanh toán thành công: 98.4%
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Multi-Segment Stacked Bar */}
          <div className="h-3.5 w-full rounded-full overflow-hidden flex gap-0.5 bg-slate-100 p-0.5">
            {PAYMENT_CHANNELS.map((ch) => (
              <div
                key={ch.name}
                style={{ width: `${ch.share}%` }}
                className={`${ch.barClass} h-full first:rounded-l-full last:rounded-r-full transition-all`}
                title={`${ch.name}: ${ch.share}%`}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {PAYMENT_CHANNELS.map((ch) => (
              <div
                key={ch.name}
                className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 flex items-center justify-between"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2.5 w-2.5 rounded-full ${ch.barClass}`} />
                    <span className="text-xs font-bold text-slate-800">{ch.name}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 pl-4">{ch.amount}</p>
                </div>
                <span className={`text-sm font-extrabold font-mono ${ch.textClass}`}>
                  {ch.share}%
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Quick Operational Modules */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="hover:border-[#0F766E]/50 transition-colors">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-teal-500/10 text-[#0F766E]">
                <Calendar className="h-5 w-5" />
              </div>
              <Badge variant="secondary" className="text-[10px]">Sự kiện</Badge>
            </div>
            <CardTitle className="text-sm font-bold mt-2">Quản lý Sự kiện</CardTitle>
            <CardDescription className="text-xs">
              Tạo mới, chỉnh sửa thông tin, lịch diễn và trạng thái mở bán sự kiện.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/admin/events"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full justify-between text-xs")}
            >
              <span>Danh sách sự kiện</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="hover:border-[#0F766E]/50 transition-colors">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600">
                <Layers className="h-5 w-5" />
              </div>
              <Badge variant="secondary" className="text-[10px]">Hạng vé</Badge>
            </div>
            <CardTitle className="text-sm font-bold mt-2">Cấu hình Hạng vé</CardTitle>
            <CardDescription className="text-xs">
              Thiết lập tên hạng vé, đơn giá, số lượng phát hành và khu vực khán đài.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/admin/tickets"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full justify-between text-xs")}
            >
              <span>Quản lý hạng vé</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="hover:border-[#0F766E]/50 transition-colors">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <Badge variant="secondary" className="text-[10px]">Giao dịch</Badge>
            </div>
            <CardTitle className="text-sm font-bold mt-2">Đơn hàng & Thanh toán</CardTitle>
            <CardDescription className="text-xs">
              Tra cứu đơn đặt vé, trạng thái thanh toán VNPay/QR và xuất báo cáo.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/admin/orders"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full justify-between text-xs")}
            >
              <span>Xem đơn hàng ({INITIAL_ADMIN_ORDERS.length})</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="hover:border-[#0F766E]/50 transition-colors">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600">
                <QrCode className="h-5 w-5" />
              </div>
              <Badge variant="secondary" className="text-[10px]">Check-in</Badge>
            </div>
            <CardTitle className="text-sm font-bold mt-2">Soát vé tại cổng</CardTitle>
            <CardDescription className="text-xs">
              Quét mã QR vé điện tử bằng camera hoặc nhập mã vé để xác thực vào cửa.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/admin/scan"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full justify-between text-xs")}
            >
              <span>Mở trình soát vé</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Grid: Recent Orders & Event Sales Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Orders Overview */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold">Giao dịch đặt vé mới nhất</CardTitle>
              <CardDescription className="text-xs">Các đơn hàng vừa phát sinh trên hệ thống</CardDescription>
            </div>
            <Link
              href="/admin/orders"
              className="text-xs text-[#0F766E] hover:underline font-semibold flex items-center gap-1"
            >
              Xem tất cả <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {INITIAL_ADMIN_ORDERS.slice(0, 5).map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between p-3 rounded-xl border border-border bg-card hover:bg-muted/30 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs">{order.orderCode}</span>
                    <Badge
                      className={cn(
                        "text-[10px]",
                        order.status === "PAID" && "bg-emerald-500 text-white",
                        order.status === "HOLDING" && "bg-teal-50 text-[#0F766E] border border-teal-200",
                        order.status === "EXPIRED" && "bg-slate-500 text-white",
                        order.status === "CANCELLED" && "bg-rose-500 text-white"
                      )}
                    >
                      {order.status === "PAID"
                        ? "Đã thanh toán"
                        : order.status === "HOLDING"
                          ? "Đang giữ chỗ"
                          : order.status === "EXPIRED"
                            ? "Hết hạn"
                            : "Đã hủy"}
                    </Badge>
                  </div>
                  <p className="text-xs font-semibold text-foreground mt-1 truncate max-w-[260px]">
                    {order.customerName} · {order.eventTitle}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{order.createdAt}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono font-bold text-xs text-[#0F766E]">
                    {order.totalAmount.toLocaleString("vi-VN")} ₫
                  </p>
                  <p className="text-[10px] text-muted-foreground font-semibold">
                    {order.paymentMethod}
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Top Event Sales & Occupancy Widget */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#0F766E]" />
                <span>Tỷ lệ lấp đầy & Doanh thu theo Sự kiện</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Thống kê lượng vé bán ra của các sự kiện tiêu biểu
              </CardDescription>
            </div>
            <Link
              href="/admin/tickets"
              className="text-xs text-[#0F766E] hover:underline font-semibold flex items-center gap-1"
            >
              Chi tiết vé <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-4">
            {eventPerformance.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl border border-border bg-card space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {item.city} · Đã bán{" "}
                      <strong className="text-slate-700">
                        {item.sold.toLocaleString("vi-VN")}/{item.total.toLocaleString("vi-VN")}
                      </strong>{" "}
                      vé
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-xs font-bold text-[#0F766E] block">
                      {(item.revenue / 1_000_000).toFixed(1)}M ₫
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {item.pct}% lấp đầy
                    </span>
                  </div>
                </div>

                {/* Colorful Gradient Progress Bar */}
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${item.gradient} transition-all`}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
