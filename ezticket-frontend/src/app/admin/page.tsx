"use client";

import React from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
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
          <Badge className="bg-amber-500 text-slate-950 font-bold mb-2">
            SCRUM-18: Admin Sidebar & Khung giao diện
          </Badge>
          <h2 className="text-2xl font-bold">Chào mừng trở lại, Ban Quản trị EzTicket!</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Hệ thống quản trị sẵn sàng cho các chức năng CRUD Sự kiện & Cấu hình hạng vé (SCRUM-26).
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/admin/events" className={cn(buttonVariants(), "gap-2")}>
            <PlusCircle className="h-4 w-4" /> Tạo sự kiện mới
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

      {/* Quick Summary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sự kiện bán chạy nhất</CardTitle>
            <CardDescription>Top sự kiện có lượng đặt vé cao nhất tuần này</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-xl border border-border">
              <div>
                <p className="font-semibold text-sm">Symphony of the Future 2026</p>
                <p className="text-xs text-muted-foreground">VIP: 200/200 • Standard: 850/1000</p>
              </div>
              <Badge className="bg-emerald-500 text-white">92% Đã bán</Badge>
            </div>
            <div className="flex items-center justify-between p-3 rounded-xl border border-border">
              <div>
                <p className="font-semibold text-sm">Tech Innovators Summit 2026</p>
                <p className="text-xs text-muted-foreground">VIP: 80/100 • Standard: 400/500</p>
              </div>
              <Badge className="bg-blue-500 text-white">80% Đã bán</Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tiến độ Sprint Frontend</CardTitle>
            <CardDescription>Trạng thái các nhánh tính năng</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between text-sm p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
              <span className="font-medium">SCRUM-17: Setup Next.js, Tailwind, shadcn, Palette</span>
              <Badge className="bg-emerald-500 text-white">Hoàn thành</Badge>
            </div>
            <div className="flex items-center justify-between text-sm p-2 rounded-lg bg-primary/10 border border-primary/20 text-primary">
              <span className="font-medium">SCRUM-18: Login, Register, Navbar, Footer, Admin Sidebar</span>
              <Badge className="bg-primary text-white">Hoàn thành</Badge>
            </div>
            <div className="flex items-center justify-between text-sm p-2 rounded-lg bg-muted text-muted-foreground">
              <span>SCRUM-24: Event Filter & Event Detail</span>
              <Badge variant="outline">Tiếp theo</Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
