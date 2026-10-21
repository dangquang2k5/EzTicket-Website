"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Ticket,
  Sparkles,
  Calendar,
  MapPin,
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Flame,
  Layers,
  Palette,
  Type,
  Component,
} from "lucide-react";
import { toast } from "sonner";
import { EZ_THEME } from "@/constants/theme";

export default function Home() {
  const [demoInput, setDemoInput] = useState("");

  const handleTestToast = () => {
    toast.success("Hệ thống thông báo hoạt động hoàn hảo!", {
      description: "Sonner Toast đã được tích hợp thành công vào EzTicket.",
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors duration-300 flex flex-col">
      {/* Top Navbar */}
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border/40 py-16 sm:py-24">
        {/* Glow Effects */}
        <div className="pointer-events-none absolute -top-40 left-1/2 -z-10 h-96 w-[700px] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
        <div className="pointer-events-none absolute top-1/2 right-10 -z-10 h-72 w-72 rounded-full bg-amber-500/10 blur-3xl" />

        <div className="container mx-auto max-w-5xl px-4 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            Nền tảng giao diện chuẩn mực cho EzTicket
          </div>

          <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-6xl">
            Hệ thống Bảng màu & Design Base{" "}
            <span className="bg-gradient-to-r from-primary via-indigo-500 to-purple-500 bg-clip-text text-transparent">
              Toàn diện
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Xây dựng trên nền tảng <strong className="text-foreground">Next.js 16 (App Router)</strong>,{" "}
            <strong className="text-foreground">Tailwind CSS v4</strong> và{" "}
            <strong className="text-foreground">shadcn/ui</strong>. Định hình bảng màu, kiểu chữ và các token dùng chung cho toàn bộ dự án.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button
              size="lg"
              className="gap-2 shadow-lg shadow-primary/25"
              onClick={handleTestToast}
            >
              <Sparkles className="h-4 w-4" />
              Test Toast Notification
            </Button>
            <Dialog>
              <DialogTrigger
                render={
                  <Button size="lg" variant="outline" className="gap-2">
                    <ShieldCheck className="h-4 w-4" />
                    Xem nghiệm thu SCRUM-17
                  </Button>
                }
              />
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                    Tiêu chuẩn nghiệm thu SCRUM-17
                  </DialogTitle>
                  <DialogDescription>
                    Kiểm tra các hạng mục đã hoàn thành cho nhánh thiết lập nền tảng.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 py-4 text-sm">
                  <div className="flex items-start gap-2.5 rounded-lg border border-border p-3">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-foreground">1. Khởi tạo Next.js 16 + TypeScript</p>
                      <p className="text-xs text-muted-foreground">App Router, Turbopack, Tailwind CSS v4 và shadcn/ui đã cài đặt thành công.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 rounded-lg border border-border p-3">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-foreground">2. Bảng màu & Kiểu chữ dùng chung</p>
                      <p className="text-xs text-muted-foreground">Thiết lập token màu cho Brand (Indigo), Hạng vé (VIP Gold, Standard Blue, Economy Green), Trạng thái và chế độ Dark/Light.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 rounded-lg border border-border p-3">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-foreground">3. Tích hợp components & utilities</p>
                      <p className="text-xs text-muted-foreground">Button, Input, Card, Badge, Dialog, Tabs, Sonner Toast, ThemeToggle.</p>
                    </div>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </section>

      {/* Main Content Tabs */}
      <main className="container mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <Tabs defaultValue="palette" className="w-full">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <TabsList className="grid grid-cols-4 w-full max-w-md">
              <TabsTrigger value="palette" className="gap-1.5">
                <Palette className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Bảng màu</span>
              </TabsTrigger>
              <TabsTrigger value="typography" className="gap-1.5">
                <Type className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Kiểu chữ</span>
              </TabsTrigger>
              <TabsTrigger value="components" className="gap-1.5">
                <Component className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Thành phần</span>
              </TabsTrigger>
              <TabsTrigger value="tickets" className="gap-1.5">
                <Ticket className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Vé mẫu</span>
              </TabsTrigger>
            </TabsList>

            <span className="text-xs text-muted-foreground hidden md:inline">
              Base token chuẩn cho Scrum 18, 24, 25, 26
            </span>
          </div>

          {/* Tab 1: Color Palette */}
          <TabsContent value="palette" className="mt-8 space-y-10">
            {/* Brand Colors */}
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="h-2.5 w-2.5 rounded-full bg-primary" />
                <h3 className="text-lg font-bold">1. Màu thương hiệu chủ đạo (Brand Primary)</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                Tông màu Indigo / Electric Violet đại diện cho sự hiện đại, công nghệ và năng lượng của các sự kiện giải trí.
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-border p-4 bg-card">
                  <div className="h-16 w-full rounded-lg bg-primary flex items-center justify-center text-primary-foreground font-bold shadow-md">
                    Primary
                  </div>
                  <p className="mt-2 text-xs font-semibold">Primary Brand</p>
                  <p className="text-[11px] text-muted-foreground">oklch(0.52 0.24 275)</p>
                </div>
                <div className="rounded-xl border border-border p-4 bg-card">
                  <div className="h-16 w-full rounded-lg bg-primary/80 flex items-center justify-center text-primary-foreground font-bold">
                    Hover
                  </div>
                  <p className="mt-2 text-xs font-semibold">Primary Hover</p>
                  <p className="text-[11px] text-muted-foreground">Opacity 80% / Darkened</p>
                </div>
                <div className="rounded-xl border border-border p-4 bg-card">
                  <div className="h-16 w-full rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center text-primary font-bold">
                    Light Tint
                  </div>
                  <p className="mt-2 text-xs font-semibold">Primary Soft</p>
                  <p className="text-[11px] text-muted-foreground">Dùng cho Badge, Tag nền</p>
                </div>
                <div className="rounded-xl border border-border p-4 bg-card">
                  <div className="h-16 w-full rounded-lg bg-gradient-to-r from-primary to-purple-600 flex items-center justify-center text-white font-bold shadow-md">
                    Gradient
                  </div>
                  <p className="mt-2 text-xs font-semibold">Hero Accent Gradient</p>
                  <p className="text-[11px] text-muted-foreground">Dùng cho tiêu đề nổi bật</p>
                </div>
              </div>
            </div>

            {/* Ticket Tiers Semantic Colors */}
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                <h3 className="text-lg font-bold">2. Màu sắc định danh hạng vé (Ticket Tiers)</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                Các hạng vé được phân định màu sắc rõ ràng xuyên suốt từ trang chi tiết, bộ lọc, giỏ hàng đến vé điện tử.
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {/* VIP */}
                <Card className="border-amber-500/40 bg-gradient-to-b from-amber-500/10 via-card to-card">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <Badge className="bg-amber-500 text-slate-950 font-bold hover:bg-amber-400">
                        <Flame className="h-3 w-3 mr-1" />
                        HẠNG VIP
                      </Badge>
                      <span className="text-xs font-mono text-muted-foreground">--ticket-vip</span>
                    </div>
                    <CardTitle className="text-base mt-2">Vàng Hoàng Gia (Gold / Amber)</CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground">
                    Áp dụng cho vé VIP cao cấp, quà tặng kèm, khu vực đứng gần sân khấu, dịch vụ ưu tiên.
                  </CardContent>
                </Card>

                {/* Standard */}
                <Card className="border-blue-500/40 bg-gradient-to-b from-blue-500/10 via-card to-card">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <Badge className="bg-blue-500 text-white font-bold hover:bg-blue-400">
                        HẠNG STANDARD
                      </Badge>
                      <span className="text-xs font-mono text-muted-foreground">--ticket-standard</span>
                    </div>
                    <CardTitle className="text-base mt-2">Xanh Tiêu Chuẩn (Electric Blue)</CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground">
                    Áp dụng cho vé khán đài phổ thông, vé tiêu chuẩn tham gia hội thảo, triển lãm.
                  </CardContent>
                </Card>

                {/* Economy */}
                <Card className="border-emerald-500/40 bg-gradient-to-b from-emerald-500/10 via-card to-card">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <Badge className="bg-emerald-500 text-white font-bold hover:bg-emerald-400">
                        HẠNG ECONOMY / EARLY BIRD
                      </Badge>
                      <span className="text-xs font-mono text-muted-foreground">--ticket-economy</span>
                    </div>
                    <CardTitle className="text-base mt-2">Xanh Ngọc (Emerald Green)</CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground">
                    Áp dụng cho vé mở bán sớm (Early Bird), vé sinh viên, vé tiết kiệm.
                  </CardContent>
                </Card>
              </div>
            </div>

            {/* Status & Countdown Colors */}
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                <h3 className="text-lg font-bold">3. Màu trạng thái & Bộ đếm ngược (Status & Countdown)</h3>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">ĐANG MỞ BÁN / THÀNH CÔNG</span>
                  <p className="mt-1 text-xs text-muted-foreground">Thanh toán hoàn tất, vé có hiệu lực</p>
                </div>
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                  <span className="text-xs font-bold text-amber-600 dark:text-amber-400">CẢNH BÁO GIỮ CHỖ (&lt; 3 PHÚT)</span>
                  <p className="mt-1 text-xs text-muted-foreground">Thời gian đếm ngược sắp hết hạn</p>
                </div>
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
                  <span className="text-xs font-bold text-rose-600 dark:text-rose-400">HẾT VÉ / HẾT HẠN GIỮ CHỖ</span>
                  <p className="mt-1 text-xs text-muted-foreground">Đã bán hết hoặc phiên quá thời gian</p>
                </div>
                <div className="rounded-xl border border-border bg-muted/40 p-4">
                  <span className="text-xs font-bold text-muted-foreground">SỰ KIỆN ĐÃ KẾT THÚC / DRAFT</span>
                  <p className="mt-1 text-xs text-muted-foreground">Trạng thái lưu trữ hoặc bản nháp</p>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* Tab 2: Typography */}
          <TabsContent value="typography" className="mt-8 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Hệ thống kiểu chữ (Typography - Plus Jakarta Sans)</CardTitle>
                <CardDescription>
                  Phông chữ hiện đại, rõ ràng với độ tương phản cao, tối ưu hiển thị tiếng Việt và số tiền / mã vé.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="border-b border-border pb-4">
                  <p className="text-xs font-mono text-muted-foreground mb-1">Heading 1 - text-4xl sm:text-5xl font-extrabold</p>
                  <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight">
                    Đại Nhạc Hội EDM Festival 2026
                  </h1>
                </div>

                <div className="border-b border-border pb-4">
                  <p className="text-xs font-mono text-muted-foreground mb-1">Heading 2 - text-2xl sm:text-3xl font-bold</p>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    Thông tin sự kiện & Bảng giá vé
                  </h2>
                </div>

                <div className="border-b border-border pb-4">
                  <p className="text-xs font-mono text-muted-foreground mb-1">Heading 3 - text-xl font-semibold</p>
                  <h3 className="text-xl font-semibold">
                    Khu vực ghế ngồi VIP & Vé Standard
                  </h3>
                </div>

                <div className="border-b border-border pb-4">
                  <p className="text-xs font-mono text-muted-foreground mb-1">Body Text - text-base text-muted-foreground</p>
                  <p className="text-base text-muted-foreground leading-relaxed">
                    EzTicket mang đến trải nghiệm mua vé trực tuyến mượt mà và an toàn. Bạn có thể dễ dàng lọc sự kiện theo thể loại, ngày tổ chức, vị trí ghế ngồi và thanh toán chỉ trong vài bước đơn giản.
                  </p>
                </div>

                <div>
                  <p className="text-xs font-mono text-muted-foreground mb-1">Price & Countdown Font - font-mono font-bold</p>
                  <div className="flex items-center gap-6">
                    <span className="font-mono text-2xl font-bold text-primary">1.500.000 ₫</span>
                    <span className="font-mono text-2xl font-bold text-amber-500">09:59</span>
                    <span className="font-mono text-sm bg-muted px-2 py-1 rounded">EZ-TKT-2026-9871</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 3: Components Showcase */}
          <TabsContent value="components" className="mt-8 space-y-8">
            {/* Buttons */}
            <div>
              <h3 className="text-base font-bold mb-3">Nút bấm (Buttons)</h3>
              <div className="flex flex-wrap items-center gap-3">
                <Button>Nút chính (Primary)</Button>
                <Button variant="secondary">Nút phụ (Secondary)</Button>
                <Button variant="outline">Nút viền (Outline)</Button>
                <Button variant="ghost">Nút ẩn (Ghost)</Button>
                <Button variant="destructive">Nút nguy hiểm (Destructive)</Button>
                <Button className="gap-2 bg-gradient-to-r from-primary to-indigo-600">
                  <Sparkles className="h-4 w-4" /> Gradient CTA
                </Button>
              </div>
            </div>

            {/* Inputs & Form Controls */}
            <div>
              <h3 className="text-base font-bold mb-3">Biểu mẫu (Input Controls)</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 max-w-2xl">
                <div className="space-y-1.5">
                  <Label htmlFor="demo-name">Họ và tên người nhận vé</Label>
                  <Input
                    id="demo-name"
                    placeholder="Nguyễn Văn A"
                    value={demoInput}
                    onChange={(e) => setDemoInput(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="demo-email">Địa chỉ Email xác nhận</Label>
                  <Input id="demo-email" type="email" placeholder="nguyenvana@gmail.com" />
                </div>
              </div>
            </div>

            {/* Badges */}
            <div>
              <h3 className="text-base font-bold mb-3">Huy hiệu (Badges)</h3>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>Mặc định</Badge>
                <Badge variant="secondary">Thứ cấp</Badge>
                <Badge variant="outline">Viền mảnh</Badge>
                <Badge variant="destructive">Hết vé</Badge>
                <Badge className="bg-amber-500 text-slate-950 font-bold">VIP PASS</Badge>
                <Badge className="bg-emerald-500 text-white font-bold">ĐANG MỞ BÁN</Badge>
              </div>
            </div>
          </TabsContent>

          {/* Tab 4: Sample Ticket Component */}
          <TabsContent value="tickets" className="mt-8 space-y-6">
            <div className="max-w-xl mx-auto">
              <p className="text-xs text-muted-foreground text-center mb-4">
                Minh họa áp dụng Base Design System vào thẻ vé điện tử EzTicket:
              </p>

              {/* Ticket Card */}
              <div className="relative rounded-2xl border border-border bg-card shadow-xl overflow-hidden transition-all duration-300 hover:shadow-2xl hover:shadow-primary/10">
                {/* Header Banner */}
                <div className="bg-gradient-to-r from-primary via-indigo-600 to-purple-600 p-6 text-white">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider bg-white/20 backdrop-blur-sm px-2.5 py-1 rounded-full">
                      Hòa nhạc trực tiếp
                    </span>
                    <Badge className="bg-amber-400 text-slate-950 font-bold hover:bg-amber-300">
                      HẠNG VIP
                    </Badge>
                  </div>
                  <h3 className="mt-3 text-2xl font-bold tracking-tight">
                    Symphony of the Future 2026
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-white/90">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" /> 20:00, 25 Tháng 12, 2026
                    </span>
                    <span className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" /> Trung tâm Hội nghị Quốc gia
                    </span>
                  </div>
                </div>

                {/* Perforated Line with notches */}
                <div className="relative flex items-center justify-between px-6 py-2 bg-muted/40 border-y border-dashed border-border">
                  <div className="absolute -left-3 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-background border-r border-border" />
                  <div className="absolute -right-3 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-background border-l border-border" />
                  <span className="text-xs font-mono text-muted-foreground">MÃ ĐƠN: #EZ-883921</span>
                  <span className="text-xs font-mono text-amber-600 dark:text-amber-400 font-bold">10:00 GIỮ CHỖ</span>
                </div>

                {/* Ticket Details */}
                <div className="p-6">
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">Khu vực / Cổng</p>
                      <p className="font-semibold text-foreground">Khu A - Gate 01</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Số ghế</p>
                      <p className="font-semibold text-foreground">A-12, A-14</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Giá mỗi vé</p>
                      <p className="font-semibold text-foreground">1.200.000 ₫</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Tổng thanh toán</p>
                      <p className="font-bold text-primary text-base">2.400.000 ₫</p>
                    </div>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-amber-500" />
                      <span className="text-xs text-muted-foreground">Đang trong thời gian thanh toán</span>
                    </div>
                    <Button size="sm" className="gap-1.5">
                      Tiến hành <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        {/* Roadmap Banner */}
        <div className="mt-16 rounded-2xl border border-primary/20 bg-primary/5 p-6 sm:p-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                <Layers className="h-4 w-4" /> Kế hoạch triển khai Frontend 5 Scrum
              </div>
              <h3 className="mt-1 text-xl font-bold">
                SCRUM-26: Đã hoàn thiện Admin CRUD Sự kiện, Cấu hình linh hoạt Hạng vé & Quản lý Đơn hàng!
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Toàn bộ 3 tiêu chuẩn nghiệm thu của SCRUM-26 đã sẵn sàng: Tạo/sửa sự kiện có upload ảnh bìa & lịch bắt đầu/kết thúc; Cấu hình nhiều hạng vé linh hoạt (tên, giá bán, tổng quota); Màn hình quản lý đơn hàng & trạng thái thanh toán người mua.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href="/admin/events"
                  className={buttonVariants({ size: "sm" })}
                >
                  Admin: CRUD Sự kiện
                </Link>
                <Link
                  href="/admin/tickets"
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  Admin: Cấu hình Hạng vé
                </Link>
                <Link
                  href="/admin/orders"
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  Admin: Quản lý Đơn hàng
                </Link>
                <Link
                  href="/events"
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  Trang Sự kiện Client
                </Link>
                <Link
                  href="/booking/symphony-of-the-future-2026"
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  Luồng Đặt vé & Đếm ngược
                </Link>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge className="bg-emerald-500 text-white font-bold">5/5 Scrums Hoàn thành</Badge>
              <Badge className="bg-primary text-white font-bold">SCRUM-26 Live</Badge>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
