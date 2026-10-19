"use client";

import React from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { INITIAL_ADMIN_ORDERS } from "@/data/mock-admin-data";
import {
  Calendar,
  Ticket,
  Users,
  DollarSign,
  TrendingUp,
  ArrowUpRight,
  PlusCircle,
  Clock,
  Sparkles,
  ShoppingBag,
  CheckCircle2,
  Layers,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";

export default function AdminPage() {
  const stats = [
    {
      title: "Tổng doanh thu bán vé",
      value: "450.800.000 ₫",
      change: "+18.2% tuần này",
      icon: DollarSign,
      color: "text-emerald-500",
    },
    {
      title: "Vé đã phát hành",
      value: "3.420 / 5.000",
      change: "Tỷ lệ lấp đầy 68.4%",
      icon: Ticket,
      color: "text-primary",
    },
    {
      title: "Sự kiện đang mở bán",
      value: "12 Sự kiện",
      change: "4 sự kiện nổi bật",
      icon: Calendar,
      color: "text-blue-500",
    },
    {
      title: "Khách hàng đăng ký",
      value: "1.890 Users",
      change: "+125 tài khoản mới",
      icon: Users,
      color: "text-purple-500",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/10 via-background to-amber-500/10 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Badge className="bg-amber-500 text-slate-950 font-bold">
              Admin Portal
            </Badge>
            <Badge variant="outline" className="border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-semibold text-xs">
              SCRUM-26: CRUD Sự kiện & Cấu hình Hạng vé
            </Badge>
          </div>
          <h2 className="text-2xl font-bold">Chào mừng trở lại, Ban Quản trị EzTicket!</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Cổng quản trị sự kiện, thiết lập giá và hạn mức phát hành từng hạng vé, cùng theo dõi trạng thái thanh toán người mua.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/admin/events" className={cn(buttonVariants(), "gap-2 shadow-sm shadow-primary/25")}>
            <PlusCircle className="h-4 w-4" /> Quản lý Sự kiện
          </Link>
          <Link href="/admin/orders" className={cn(buttonVariants({ variant: "outline" }), "gap-2")}>
            <ShoppingBag className="h-4 w-4" /> Đơn hàng ({INITIAL_ADMIN_ORDERS.length})
          </Link>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <Card key={i} className="hover:shadow-md transition-shadow">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  {stat.title}
                </CardTitle>
                <div className={`p-2 rounded-lg bg-muted ${stat.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stat.value}</div>
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                  <TrendingUp className="h-3 w-3 text-emerald-500" />
                  {stat.change}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Feature Modules Cards (Scrum-26 Core) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                <Calendar className="h-5 w-5" />
              </div>
              <Badge variant="secondary" className="text-[10px]">Tiêu chuẩn 1</Badge>
            </div>
            <CardTitle className="text-base mt-2">Quản lý Sự kiện (CRUD)</CardTitle>
            <CardDescription className="text-xs">
              Tạo mới, sửa sự kiện, tải ảnh bìa, chọn ngày bắt đầu & kết thúc.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/admin/events"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full justify-between text-xs")}
            >
              <span>Vào quản lý sự kiện</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600">
                <Layers className="h-5 w-5" />
              </div>
              <Badge variant="secondary" className="text-[10px]">Tiêu chuẩn 2</Badge>
            </div>
            <CardTitle className="text-base mt-2">Cấu hình Hạng vé</CardTitle>
            <CardDescription className="text-xs">
              Thiết lập tên vé, đơn giá, tổng số lượng phát hành và khu vực.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/admin/tickets"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full justify-between text-xs")}
            >
              <span>Vào cấu hình hạng vé</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="hover:border-primary/50 transition-colors">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <Badge variant="secondary" className="text-[10px]">Tiêu chuẩn 3</Badge>
            </div>
            <CardTitle className="text-base mt-2">Đơn hàng & Trạng thái</CardTitle>
            <CardDescription className="text-xs">
              Theo dõi người mua, cổng thanh toán và trạng thái vé (Paid, Holding...).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/admin/orders"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full justify-between text-xs")}
            >
              <span>Xem danh sách đơn</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Recent Orders & Sprint Progress Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Orders Overview */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Giao dịch đặt vé mới nhất</CardTitle>
              <CardDescription>Các đơn hàng gần đây của khách mua vé</CardDescription>
            </div>
            <Link
              href="/admin/orders"
              className="text-xs text-primary hover:underline font-medium flex items-center gap-1"
            >
              Xem tất cả <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {INITIAL_ADMIN_ORDERS.slice(0, 4).map((order) => (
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
                        order.status === "HOLDING" && "bg-amber-500 text-slate-950",
                        order.status === "EXPIRED" && "bg-slate-500 text-white",
                        order.status === "CANCELLED" && "bg-rose-500 text-white"
                      )}
                    >
                      {order.status}
                    </Badge>
                  </div>
                  <p className="text-xs font-semibold text-foreground mt-0.5 truncate max-w-[240px]">
                    {order.customerName} - {order.eventTitle}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{order.createdAt}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono font-bold text-xs text-primary">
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

        {/* Sprint Frontend Status */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tiến độ Sprint Frontend (5 Scrums)</CardTitle>
            <CardDescription>Tổng quan 5 nhánh tính năng theo yêu cầu đồ án</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              <span className="font-medium">SCRUM-17: Next.js + Tailwind v4 + shadcn/ui + Palette</span>
              <Badge className="bg-emerald-500 text-white text-[10px]">Hoàn thành</Badge>
            </div>
            <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              <span className="font-medium">SCRUM-18: Login, Register, Navbar, Footer, Admin Layout</span>
              <Badge className="bg-emerald-500 text-white text-[10px]">Hoàn thành</Badge>
            </div>
            <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              <span className="font-medium">SCRUM-24: Event Filter & Interactive Seat Map Detail</span>
              <Badge className="bg-emerald-500 text-white text-[10px]">Hoàn thành</Badge>
            </div>
            <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              <span className="font-medium">SCRUM-25: Multi-Tier Booking, 10:00 Countdown & E-Ticket</span>
              <Badge className="bg-emerald-500 text-white text-[10px]">Hoàn thành</Badge>
            </div>
            <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-primary/10 border border-primary/20 text-primary">
              <span className="font-medium">SCRUM-26: CRUD Sự kiện, Cấu hình Hạng vé & Quản lý Đơn hàng</span>
              <Badge className="bg-primary text-white text-[10px]">Hoàn thành</Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
