"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { type AdminOrder } from "@/data/mock-admin-data";
import { apiClient, unwrapEnvelope } from "@/lib/api";
import { formatPaymentMethodLabel, normalizePaymentMethod } from "@/lib/payment-labels";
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

type Stock = { id: number; showingId?: number; totalQuantity: number; soldQuantity: number };
type ReportOrder = AdminOrder & {
  paidDay: string;
  lines: Array<{ ticketTypeId: number; quantity: number; unitPrice: number }>;
};

// LocalDateTime from the API is already in Vietnam time.
function paymentDay(value?: string) {
  if (!value) return "";
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(value)) return value.slice(0, 10);
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value));
}

interface DashboardEvent {
  id: number;
  title: string;
  city: string;
  categoryName: string;
  status: string;
  ticketTypes: Stock[];
}

function formatShortVnd(amount: number): string {
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}M ₫`;
  }
  return `${amount.toLocaleString("vi-VN")} ₫`;
}

export default function AdminPage() {
  const [chartRange, setChartRange] = useState<"6M" | "8M">("8M");
  const [hoveredBar, setHoveredBar] = useState<number | null>(null);

  const [events, setLiveEvents] = useState<DashboardEvent[]>([]);
  const [orders, setLiveOrders] = useState<ReportOrder[]>([]);
  const [day, setDay] = useState("");
  const [eventFilter, setEventFilter] = useState("");
  const liveOrders = useMemo(() => orders.filter(order => !day || order.paidDay === day), [orders, day]);
  const [userCount, setUserCount] = useState<number>(0);

  useEffect(() => {
    let active = true;

    apiClient<unknown>("/api/admin/events")
      .then((res) => {
        const list = unwrapEnvelope<Array<{
          id: number;
          title: string;
          city?: string;
          categoryName?: string;
          status: string;
          ticketTypes?: Stock[];
          showings?: Array<{ id: number; status: string; ticketTypes?: Stock[] }>;
        }>>(res.data);
        if (!active || !res.ok || !Array.isArray(list)) return;
        setLiveEvents(
          list.map((e) => ({
            id: e.id,
            title: e.title,
            city: e.city || "Hà Nội",
            categoryName: e.categoryName || "Sự kiện khác",
            status: e.status,
            ticketTypes: e.showings?.length
              ? e.showings.filter(s => s.status !== "CANCELLED").flatMap(s =>
                  s.ticketTypes ?? e.ticketTypes?.filter(tier => tier.showingId === s.id) ?? [])
              : e.ticketTypes ?? [],
          }))
        );
      })
      .catch(() => {});

    apiClient<unknown>("/api/admin/orders")
      .then((res) => {
        const list = unwrapEnvelope<Array<{
          id: number;
          orderCode: string;
          eventTitle?: string;
          userName?: string;
          userEmail?: string;
          userPhone?: string;
          totalAmount: number;
          paymentMethod?: string;
          status: string;
          createdAt?: string;
          paidAt?: string;
          paymentStatus?: string;
          items?: Array<{ ticketTypeId: number; ticketTypeName?: string; quantity: number; unitPrice: number }>;
        }>>(res.data);
        if (!active || !res.ok || !Array.isArray(list)) return;
        setLiveOrders(
          list.map((o) => ({
            id: String(o.id),
            orderCode: o.orderCode,
            eventTitle: o.eventTitle || o.items?.[0]?.ticketTypeName || "Sự kiện EzTicket",
            customerName: o.userName || (o.userEmail ? o.userEmail.split("@")[0] : "Khách hàng"),
            customerEmail: o.userEmail || "",
            customerPhone: o.userPhone || "",
            ticketDetails: (o.items || []).map((i) => ({
              tierName: i.ticketTypeName || "Vé",
              quantity: i.quantity,
              price: i.unitPrice,
            })),
            paidDay: paymentDay(o.paidAt),
            paymentStatus: o.paymentStatus,
            lines: o.items ?? [],
            totalAmount: o.items?.length
              ? o.items.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0)
              : Number(o.totalAmount || 0),
            paymentMethod: normalizePaymentMethod(o.paymentMethod),
            status: (["PAID", "HOLDING", "EXPIRED", "CANCELLED"].includes(o.status)
              ? o.status
              : "HOLDING") as AdminOrder["status"],
            createdAt: (o.createdAt || "").replace("T", " ").slice(0, 19),
          }))
        );
      })
      .catch(() => {});

    apiClient<unknown>("/api/admin/users")
      .then((res) => {
        const list = unwrapEnvelope<Array<{ id: number }>>(res.data);
        if (!active || !res.ok || !Array.isArray(list)) return;
        setUserCount(list.length);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const successful = useMemo(() => liveOrders.filter(order =>
    order.status === "PAID" && order.paymentStatus === "SUCCEEDED"), [liveOrders]);

  const liveEvents = useMemo(() => {
    const sales = new Map<number, { quantity: number; revenue: number }>();
    for (const order of successful) {
      for (const line of order.lines) {
        const entry = sales.get(line.ticketTypeId) ?? { quantity: 0, revenue: 0 };
        entry.quantity += line.quantity;
        entry.revenue += line.quantity * line.unitPrice;
        sales.set(line.ticketTypeId, entry);
      }
    }
    return events.map(event => ({
      ...event,
      ticketTypes: event.ticketTypes.map(tier => ({
        ...tier,
        soldQuantity: day ? sales.get(tier.id)?.quantity ?? 0 : tier.soldQuantity,
        revenue: sales.get(tier.id)?.revenue ?? 0,
      })),
    }));
  }, [events, successful, day]);

  const monthlySeries = useMemo(() => {
    const now = day ? new Date(day + "T00:00:00") : new Date();
    const buckets: Array<{ key: string; month: string; label: string; revenue: number; tickets: number }> = [];
    for (let offset = 7; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      buckets.push({
        key: `${y}-${m}`,
        month: `T${m}`,
        label: `Tháng ${m}/${y}`,
        revenue: 0,
        tickets: 0,
      });
    }
    for (const o of successful) {
      if (!o.paidDay) continue;
      const ym = o.paidDay.slice(0, 7);
      const found = buckets.find((b) => b.key === ym);
      if (found) {
        found.revenue += o.totalAmount / 1_000_000;
        found.tickets += o.ticketDetails.reduce((s, t) => s + t.quantity, 0);
      }
    }
    return buckets.map((b) => ({
      month: b.month,
      label: b.label,
      revenue: Number(b.revenue.toFixed(1)),
      tickets: b.tickets,
    }));
  }, [successful, day]);

  const displayedMonths =
    chartRange === "6M" ? monthlySeries.slice(2) : monthlySeries;
  const activeBarIdx =
    hoveredBar !== null && displayedMonths[hoveredBar]
      ? hoveredBar
      : Math.max(0, displayedMonths.length - 1);
  const maxRevenue = Math.max(...displayedMonths.map((d) => d.revenue), 4);
  const yAxisTicks = [1, 0.75, 0.5, 0.25, 0].map((ratio) =>
    Number((maxRevenue * ratio).toFixed(maxRevenue >= 20 ? 0 : 1))
  );

  const totalTickets = useMemo(
    () =>
      liveEvents.reduce(
        (sum, evt) => sum + evt.ticketTypes.reduce((s, t) => s + t.totalQuantity, 0),
        0
      ),
    [liveEvents]
  );

  const soldTickets = useMemo(
    () =>
      liveEvents.reduce(
        (sum, evt) => sum + evt.ticketTypes.reduce((s, t) => s + t.soldQuantity, 0),
        0
      ),
    [liveEvents]
  );

  const totalPaidRevenue = successful.reduce((sum, o) => sum + o.totalAmount, 0);

  const categoryShareData = useMemo(() => {
    const palette = [
      { color: "#0F766E", dotClass: "bg-[#0F766E]", badgeClass: "bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300" },
      { color: "#3B82F6", dotClass: "bg-blue-500", badgeClass: "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300" },
      { color: "#F59E0B", dotClass: "bg-amber-500", badgeClass: "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300" },
      { color: "#8B5CF6", dotClass: "bg-violet-500", badgeClass: "bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300" },
    ];
    const byCat = new Map<string, { rev: number; cap: number }>();
    for (const evt of liveEvents) {
      const prev = byCat.get(evt.categoryName) ?? { rev: 0, cap: 0 };
      for (const t of evt.ticketTypes) {
        prev.rev += t.revenue;
        prev.cap += t.totalQuantity;
      }
      byCat.set(evt.categoryName, prev);
    }
    const entries = [...byCat.entries()];
    if (entries.length === 0) {
      return [{ name: "Chưa có sự kiện", percent: 0, amount: "0 ₫", ...palette[0] }];
    }
    const totalRev = entries.reduce((s, [, v]) => s + v.rev, 0);
    const totalCap = entries.reduce((s, [, v]) => s + v.cap, 0);
    const useRev = totalRev > 0;
    const denom = useRev ? totalRev : Math.max(1, totalCap);
    return entries
      .sort((a, b) => (useRev ? b[1].rev - a[1].rev : b[1].cap - a[1].cap))
      .slice(0, 4)
      .map(([name, val], idx) => ({
        name,
        percent: Math.round(((useRev ? val.rev : val.cap) / denom) * 100),
        amount: formatShortVnd(val.rev),
        ...palette[idx % palette.length],
      }));
  }, [liveEvents]);

  const paymentChannelsData = useMemo(() => {
    const paidOrders = successful;
    const totalAmt = paidOrders.reduce((s, o) => s + o.totalAmount, 0);
    const defs: Array<{
      key: AdminOrder["paymentMethod"];
      name: string;
      barClass: string;
      textClass: string;
    }> = [
      { key: "PAYOS", name: "PayOS VietQR", barClass: "bg-[#0F766E]", textClass: "text-[#0F766E] dark:text-teal-400" },
      { key: "VNPAY", name: "Cổng VNPay", barClass: "bg-sky-500", textClass: "text-sky-600 dark:text-sky-400" },
      { key: "VIETQR", name: "VietQR Ngân hàng", barClass: "bg-indigo-500", textClass: "text-indigo-600 dark:text-indigo-400" },
      { key: "DIRECT", name: "Miễn phí / Đối soát", barClass: "bg-emerald-500", textClass: "text-emerald-600 dark:text-emerald-400" },
    ];
    return defs.map((d) => {
      const matching = paidOrders.filter((o) => o.paymentMethod === d.key);
      const amt = matching.reduce((s, o) => s + o.totalAmount, 0);
      const share =
        totalAmt > 0
          ? Math.round((amt / totalAmt) * 100)
          : paidOrders.length > 0
            ? Math.round((matching.length / paidOrders.length) * 100)
            : 0;
      return {
        name: d.name,
        share,
        amount: formatShortVnd(amt),
        barClass: d.barClass,
        textClass: d.textClass,
      };
    });
  }, [successful]);

  const fillRate = totalTickets > 0 ? ((soldTickets / totalTickets) * 100).toFixed(1) : "0";
  const openEventsCount = liveEvents.filter((e) => e.status === "OPEN").length;
  const displayedUserCount = userCount;

  const stats = [
    {
      title: "Tổng doanh thu bán vé",
      value: `${totalPaidRevenue.toLocaleString("vi-VN")} ₫`,
      change: `${successful.length} đơn thanh toán thành công`,
      icon: DollarSign,
      iconBg: "bg-emerald-600 text-white shadow-xs shadow-emerald-600/30",
      cardBorder: "border-t-4 border-t-emerald-600",
      trendColor: "text-emerald-600 dark:text-emerald-400",
    },
    {
      title: "Vé đã bán / Tổng phát hành",
      value: `${soldTickets.toLocaleString("vi-VN")} / ${totalTickets.toLocaleString("vi-VN")}`,
      change: `Tỷ lệ lấp đầy kho vé ${fillRate}%`,
      icon: Ticket,
      iconBg: "bg-[#0F766E] text-white shadow-xs shadow-teal-600/30",
      cardBorder: "border-t-4 border-t-[#0F766E]",
      trendColor: "text-[#0F766E] dark:text-teal-400",
    },
    {
      title: "Sự kiện đang mở bán",
      value: `${openEventsCount} / ${liveEvents.length} Sự kiện`,
      change: "Đang mở bán trực tuyến",
      icon: Calendar,
      iconBg: "bg-blue-600 text-white shadow-xs shadow-blue-600/30",
      cardBorder: "border-t-4 border-t-blue-600",
      trendColor: "text-blue-600 dark:text-blue-400",
    },
    {
      title: "Tài khoản trên hệ thống",
      value: `${displayedUserCount.toLocaleString("vi-VN")} Thành viên`,
      change: "Xác thực JWT & bảo mật",
      icon: Users,
      iconBg: "bg-amber-500 text-white shadow-xs shadow-amber-500/30",
      cardBorder: "border-t-4 border-t-amber-500",
      trendColor: "text-amber-600 dark:text-amber-400",
    },
  ];

  const eventPerformance = useMemo(() => {
    const barColors = [
      "from-[#0F766E] to-emerald-400",
      "from-blue-600 to-cyan-400",
      "from-amber-500 to-yellow-400",
      "from-violet-600 to-purple-400",
      "from-rose-500 to-pink-400",
    ];
    return liveEvents.filter(evt => !eventFilter || String(evt.id) === eventFilter)
      .map((evt) => {
        const total = evt.ticketTypes.reduce((s, t) => s + t.totalQuantity, 0);
        const sold = evt.ticketTypes.reduce((s, t) => s + t.soldQuantity, 0);
        const revenue = evt.ticketTypes.reduce((s, t) => s + t.revenue, 0);
        const pct = total > 0 ? Math.min(100, Math.round((sold / total) * 100)) : 0;
        return { id: evt.id, title: evt.title, city: evt.city, sold, total, revenue, pct };
      })
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)
      .map((item, idx) => ({
        ...item,
        gradient: barColors[idx % barColors.length],
      }));
  }, [liveEvents, eventFilter]);

  const radius = 58;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="space-y-6">
      {/* Executive Header Banner */}
      <div className="rounded-2xl border border-teal-800/40 bg-gradient-to-r from-[#06221F] via-[#0B3B36] to-[#0F766E] text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md relative overflow-hidden">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-amber-400/20 blur-2xl" />
        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Badge className="bg-amber-400 text-slate-950 font-bold text-[11px]">
              Bảng Điều Khiển Bán Vé
            </Badge>
            <span className="text-xs text-teal-100/85 font-medium flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Đồng bộ kho vé &amp; đơn hàng
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white">
            Tổng quan Doanh thu &amp; Vận hành Sự kiện
          </h2>
          <p className="text-xs sm:text-sm text-teal-100/85 mt-1 max-w-2xl">
            Theo dõi trực quan tốc độ tiêu thụ vé, tỷ lệ lấp đầy khán đài, trạng thái giữ chỗ và đối soát thanh toán.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 relative z-10">
          <Link href="/admin/attendees" className="rounded-lg border px-4 py-2 text-sm font-medium hover:bg-muted">
            Khách tham dự · Excel
          </Link>
          <Link
            href="/admin/events"
            className={cn(
              buttonVariants(),
              "gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold shadow-xs border-0 rounded-xl"
            )}
          >
            <PlusCircle className="h-4 w-4" /> Quản lý Sự kiện
          </Link>
          <Link
            href="/admin/scan"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "gap-2 bg-white/10 hover:bg-white/20 text-white border-white/25 rounded-xl"
            )}
          >
            <QrCode className="h-4 w-4 text-amber-300" /> Trình Soát vé QR
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label htmlFor="paid-day" className="font-semibold">Ngày thanh toán (giờ Việt Nam)</label>
        <input id="paid-day" type="date" className="rounded-lg border border-border bg-card px-3 py-2"
          value={day} onChange={e => { setDay(e.target.value); setHoveredBar(null); }} />
        {day && <button type="button" className="text-primary underline" onClick={() => setDay("")}>Tất cả ngày</button>}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <Card
              key={i}
              className={cn("hover:shadow-md transition-all border-border rounded-2xl", stat.cardBorder)}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-semibold text-muted-foreground">
                  {stat.title}
                </CardTitle>
                <div className={`p-2.5 rounded-xl ${stat.iconBg}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-xl sm:text-2xl font-extrabold text-foreground font-mono">
                  {stat.value}
                </div>
                <p className={`text-xs font-semibold mt-1.5 flex items-start gap-1 ${stat.trendColor}`}>
                  <TrendingUp className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span className="leading-snug">{stat.change}</span>
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Bar Chart */}
        <Card className="lg:col-span-2 border-border shadow-xs rounded-2xl">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-teal-500/10 text-[#0F766E] dark:text-teal-400">
                  <BarChart3 className="h-4 w-4" />
                </span>
                <CardTitle className="text-base font-bold text-foreground">
                  Biểu đồ Tăng trưởng Doanh thu &amp; Lượng vé
                </CardTitle>
              </div>
              <CardDescription className="text-xs mt-0.5">
                Đơn vị: Triệu VNĐ (M ₫) · Di chuột lên từng cột để xem chi tiết
              </CardDescription>
            </div>

            <div className="inline-flex items-center rounded-xl bg-muted p-1 text-xs font-semibold self-start">
              {(["6M", "8M"] as const).map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => {
                    setChartRange(range);
                    setHoveredBar(0);
                  }}
                  className={cn(
                    "px-3 py-1 rounded-lg transition-all cursor-pointer",
                    chartRange === range
                      ? "bg-card text-[#0F766E] dark:text-teal-400 shadow-2xs font-bold"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {range === "6M" ? "6 Tháng" : "8 Tháng"}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="pt-4 space-y-5">
            {displayedMonths[activeBarIdx] && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[#E6F4F1]/70 dark:bg-teal-950/35 border border-teal-200/70 dark:border-teal-800/60 text-xs">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                  <span className="font-bold text-foreground">
                    {displayedMonths[activeBarIdx].label}:
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-muted-foreground">
                    Doanh thu:{" "}
                    <strong className="text-[#0F766E] dark:text-teal-400 font-mono text-sm">
                      {displayedMonths[activeBarIdx].revenue.toLocaleString("vi-VN")} Triệu ₫
                    </strong>
                  </span>
                  <span className="text-muted-foreground">
                    Vé xuất ra:{" "}
                    <strong className="text-amber-600 dark:text-amber-400 font-mono text-sm">
                      {displayedMonths[activeBarIdx].tickets.toLocaleString("vi-VN")} vé
                    </strong>
                  </span>
                </div>
              </div>
            )}

            <div className="relative pt-6 pb-2 px-2">
              <div className="absolute inset-x-2 top-6 bottom-8 flex flex-col justify-between pointer-events-none">
                {yAxisTicks.map((val, idx) => (
                  <div
                    key={`${val}-${idx}`}
                    className="w-full border-b border-dashed border-border flex items-center"
                  >
                    <span className="text-[10px] font-mono text-muted-foreground -mt-4 bg-card pr-1">
                      {val}M
                    </span>
                  </div>
                ))}
              </div>

              <div className="relative z-10 h-52 flex items-end justify-between gap-2 sm:gap-4 pl-8 pr-2">
                {displayedMonths.map((item, idx) => {
                  const heightPct =
                    item.revenue <= 0 ? 4 : Math.max(10, Math.round((item.revenue / maxRevenue) * 100));
                  const isActive = activeBarIdx === idx;
                  const isForecast = false;
                  return (
                    <div
                      key={`${item.month}-${idx}`}
                      onMouseEnter={() => setHoveredBar(idx)}
                      className="flex-1 flex flex-col items-center group cursor-pointer h-full justify-end"
                    >
                      <span
                        className={cn(
                          "mb-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-all",
                          isActive
                            ? "bg-[#0F766E] text-white scale-105 shadow-2xs"
                            : "text-muted-foreground group-hover:text-foreground"
                        )}
                      >
                        {item.revenue}M
                      </span>

                      <div className="w-full max-w-[44px] h-40 flex items-end justify-center">
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={cn(
                            "w-full rounded-t-xl transition-all duration-300 relative overflow-hidden shadow-2xs",
                            isForecast
                              ? "bg-gradient-to-t from-amber-500 via-amber-400 to-yellow-300"
                              : isActive
                                ? "bg-gradient-to-t from-[#0F766E] via-teal-500 to-emerald-400 shadow-md shadow-teal-500/25 scale-x-105"
                                : "bg-gradient-to-t from-[#0F766E]/85 to-teal-400/85 hover:from-[#0F766E] hover:to-emerald-400"
                          )}
                        >
                          <div className="absolute inset-x-0 top-0 h-1.5 bg-white/25" />
                        </div>
                      </div>

                      <span
                        className={cn(
                          "mt-2 text-xs font-bold transition-colors",
                          isActive ? "text-[#0F766E] dark:text-teal-400" : "text-muted-foreground"
                        )}
                      >
                        {item.month}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Category Donut Chart */}
        <Card className="border-border shadow-xs rounded-2xl flex flex-col justify-between">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600">
                <PieChart className="h-4 w-4" />
              </span>
              <CardTitle className="text-base font-bold text-foreground">
                Tỷ trọng theo Danh mục
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Cơ cấu doanh thu &amp; quy mô theo nhóm sự kiện
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="relative flex items-center justify-center py-2">
              <svg className="w-44 h-44 -rotate-90 transform" viewBox="0 0 140 140">
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="transparent"
                  stroke="currentColor"
                  className="text-muted"
                  strokeWidth="16"
                />
                {categoryShareData.map((seg, index) => {
                  const strokeDasharray = `${(seg.percent / 100) * circumference} ${circumference}`;
                  const cumulativePercent = categoryShareData.slice(0, index).reduce(
                    (total, prev) => total + prev.percent,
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
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Cơ cấu vé
                </span>
                <span className="text-lg font-extrabold text-foreground font-mono">100%</span>
                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {categoryShareData.length} nhóm ngành
                </span>
              </div>
            </div>

            <div className="space-y-2">
              {categoryShareData.map((cat) => (
                <div
                  key={cat.name}
                  className="flex items-center justify-between text-xs p-2 rounded-xl bg-background/70 border border-border/60"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${cat.dotClass}`} />
                    <span className="font-semibold text-foreground truncate">{cat.name}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${cat.badgeClass}`}>
                    {cat.percent}%
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Payment Channels */}
      <Card className="border-border shadow-xs rounded-2xl">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400">
              <CreditCard className="h-4 w-4" />
            </span>
            <div>
              <CardTitle className="text-base font-bold text-foreground">
                Phân bổ Kênh Thanh toán Vé
              </CardTitle>
              <CardDescription className="text-xs">
                Tỷ trọng giao dịch thực tế qua PayOS VietQR, VNPay và đối soát trực tiếp
              </CardDescription>
            </div>
          </div>
          <Badge variant="outline" className="border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs self-start sm:self-auto">
            {`${successful.length} giao dịch PAID`}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="h-3 w-full rounded-full overflow-hidden flex gap-0.5 bg-muted p-0.5">
            {paymentChannelsData.map((ch) => (
              <div
                key={ch.name}
                style={{ width: `${ch.share}%` }}
                className={`${ch.barClass} h-full first:rounded-l-full last:rounded-r-full transition-all`}
                title={`${ch.name}: ${ch.share}%`}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {paymentChannelsData.map((ch) => (
              <div
                key={ch.name}
                className="p-3 rounded-xl border border-border bg-background/60 flex items-center justify-between"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2.5 w-2.5 rounded-full ${ch.barClass}`} />
                    <span className="text-xs font-bold text-foreground">{ch.name}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground pl-4">{ch.amount}</p>
                </div>
                <span className={`text-sm font-extrabold font-mono ${ch.textClass}`}>
                  {ch.share}%
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Bottom Grid: Recent Orders & Event Occupancy */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="rounded-2xl border-border">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                <span>Giao dịch đặt vé gần đây</span>
              </CardTitle>
              <CardDescription className="text-xs">
                5 đơn đặt vé mới nhất trên hệ thống
              </CardDescription>
            </div>
            <Link
              href="/admin/orders"
              className="text-xs text-[#0F766E] dark:text-teal-400 hover:underline font-semibold flex items-center gap-1"
            >
              Tất cả ({liveOrders.length}) <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {liveOrders.slice(0, 5).map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-background/50 hover:bg-muted/40 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-xs text-foreground">
                      {order.orderCode}
                    </span>
                    <Badge
                      className={cn(
                        "text-[10px]",
                        order.status === "PAID" && "bg-[#D1FAE5] text-[#065F46]",
                        order.status === "HOLDING" && "bg-[#FEF3C7] text-[#92400E]",
                        order.status === "EXPIRED" && "bg-slate-200 text-slate-700",
                        order.status === "CANCELLED" && "bg-rose-100 text-rose-800"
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
                  <p className="text-xs font-semibold text-foreground mt-1 truncate">
                    {order.customerName} · {order.eventTitle}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{order.createdAt}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono font-bold text-xs text-[#0F766E] dark:text-teal-400">
                    {order.totalAmount.toLocaleString("vi-VN")} ₫
                  </p>
                  <p className="text-[10px] text-muted-foreground font-semibold">
                    {formatPaymentMethodLabel(order.paymentMethod, "Miễn phí / Đối soát")}
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                <span>Tỷ lệ lấp đầy &amp; Doanh thu Sự kiện</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Hiệu suất tiêu thụ vé của các chương trình dẫn đầu
              </CardDescription>
            </div>
            <Link
              href="/admin/tickets"
              className="text-xs text-[#0F766E] dark:text-teal-400 hover:underline font-semibold flex items-center gap-1"
            >
              Kho vé <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3.5">
            <select aria-label="Lọc hiệu suất theo sự kiện" value={eventFilter}
              onChange={e => setEventFilter(e.target.value)}
              className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm">
              <option value="">Tất cả sự kiện</option>
              {events.map(event => <option key={event.id} value={event.id}>{event.title}</option>)}
            </select>
            {eventPerformance.map((item) => (
              <div
                key={item.id}
                data-testid="event-performance"
                className="p-3 rounded-xl border border-border bg-background/50 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{item.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.city} · Đã bán{" "}
                      <strong className="text-foreground">
                        {item.sold.toLocaleString("vi-VN")}/{item.total.toLocaleString("vi-VN")}
                      </strong>{" "}
                      vé
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-xs font-bold text-[#0F766E] dark:text-teal-400 block">
                      {item.revenue.toLocaleString("vi-VN")} ₫
                    </span>
                    <span className="text-[10px] font-semibold text-muted-foreground">
                      {item.pct}% lấp đầy
                    </span>
                  </div>
                </div>

                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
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
