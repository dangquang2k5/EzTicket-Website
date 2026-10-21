"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { MOCK_EVENTS, MockEvent, MockTicketType } from "@/data/mock-events";
import { CountdownTimer } from "@/components/booking/countdown-timer";
import { useAuth } from "@/context/auth-context";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Ticket,
  Calendar,
  MapPin,
  Clock,
  User,
  Mail,
  Phone,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Plus,
  Minus,
  CreditCard,
  QrCode,
  Download,
  Flame,
  Wallet,
  Building2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export default function BookingClient({ slug }: { slug: string }) {
  const searchParams = useSearchParams();
  const initialTierId = searchParams ? Number(searchParams.get("tier")) : null;
  return <BookingForm key={`${slug}-${initialTierId}`} slug={slug} initialTierId={initialTierId} />;
}

function BookingForm({ slug, initialTierId }: { slug: string; initialTierId: number | null }) {
  const router = useRouter();

  const { user } = useAuth();
  const event = MOCK_EVENTS.find((e) => e.slug === slug);

  // Booking Flow Steps: 1 (Select Tickets) -> 2 (Recipient Info & Payment) -> 3 (Success)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  // Multi-tier Ticket Quantities: { [ticketTypeId]: quantity }
  const [ticketQuantities, setTicketQuantities] = useState<Record<number, number>>(() => {
    const tier = event?.ticketTypes.find((t) => t.id === initialTierId);
    return tier && tier.status !== "SOLD_OUT" ? { [tier.id]: 1 } : {};
  });

  // Recipient Form State
  const [recipient, setRecipient] = useState({
    fullName: user?.fullName || "",
    email: user?.email || "",
    phone: user?.phone || "",
    notes: "",
  });

  // Selected Payment Method
  const [paymentMethod, setPaymentMethod] = useState<"VNPAY" | "MOMO" | "CREDIT_CARD" | "VIETQR">("VNPAY");

  // Countdown & Timeout State (Tiêu chuẩn 2 & 3)
  const [isExpired, setIsExpired] = useState(false);
  const [showTimeoutModal, setShowTimeoutModal] = useState(false);
  const [orderCode, setOrderCode] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);

  // Form Validation Errors
  const [formErrors, setFormErrors] = useState<Record<string, string | undefined>>({});

  if (!event) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center p-6 text-center">
          <p className="text-muted-foreground">Sự kiện không tồn tại.</p>
        </div>
        <Footer />
      </div>
    );
  }

  // Adjust Quantity for a Ticket Tier (Tiêu chuẩn 1: Cho phép chọn đồng thời nhiều loại vé)
  const handleUpdateQuantity = (tier: MockTicketType, delta: number) => {
    const currentQty = ticketQuantities[tier.id] || 0;
    const newQty = Math.max(0, currentQty + delta);

    const maxAllowed = Math.min(tier.maxPerOrder, tier.totalQuantity - tier.soldQuantity);

    if (newQty > maxAllowed) {
      toast.warning(`Hạng vé ${tier.name} cho phép tối đa ${maxAllowed} vé mỗi đơn hàng`);
      return;
    }

    setTicketQuantities((prev) => ({
      ...prev,
      [tier.id]: newQty,
    }));
  };

  // Calculations
  const totalTickets = Object.values(ticketQuantities).reduce((acc, q) => acc + q, 0);

  const totalAmount = event.ticketTypes.reduce((acc, tier) => {
    const qty = ticketQuantities[tier.id] || 0;
    return acc + qty * tier.price;
  }, 0);

  // Proceed to Step 2 (Information & 10-Minute Hold Countdown)
  const handleProceedToStep2 = () => {
    if (totalTickets === 0) {
      toast.error("Vui lòng chọn ít nhất 1 vé để tiếp tục");
      return;
    }
    setIsExpired(false);
    setShowTimeoutModal(false);
    setCurrentStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Recipient Form Validation
  const validateRecipientForm = () => {
    const errors: Record<string, string | undefined> = {};
    if (!recipient.fullName.trim()) errors.fullName = "Vui lòng nhập họ và tên người nhận vé";
    if (!recipient.email.trim()) {
      errors.email = "Vui lòng nhập email để nhận vé điện tử";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.email)) {
      errors.email = "Địa chỉ email không đúng định dạng";
    }
    if (!recipient.phone.trim()) {
      errors.phone = "Vui lòng nhập số điện thoại liên hệ";
    } else if (!/(84|0[3|5|7|8|9])+([0-9]{8})\b/.test(recipient.phone.trim())) {
      errors.phone = "Số điện thoại không hợp lệ (10 chữ số)";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Submit Order & Payment
  const handleConfirmPayment = () => {
    if (isExpired) {
      setShowTimeoutModal(true);
      return;
    }

    if (!validateRecipientForm()) {
      toast.error("Vui lòng điền đầy đủ và chính xác thông tin người nhận");
      return;
    }

    setIsProcessing(true);
    // Simulate Backend API order creation & payment
    setTimeout(() => {
      setIsProcessing(false);
      const generatedCode = `EZ-ORD-${Math.floor(100000 + Math.random() * 900000)}`;
      setOrderCode(generatedCode);
      setCurrentStep(3);
      toast.success("Thanh toán thành công! Vé điện tử đã được phát hành.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, 1200);
  };

  // Timeout handler when 10:00 reaches 00:00 (Tiêu chuẩn 3)
  const handleTimerExpire = () => {
    setIsExpired(true);
    setShowTimeoutModal(true);
  };

  // Re-start Booking after Expiration
  const handleResetBooking = () => {
    setIsExpired(false);
    setShowTimeoutModal(false);
    setCurrentStep(1);
    toast.info("Phiên giữ chỗ đã được làm mới. Vui lòng chọn lại vé.");
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      {/* Booking Breadcrumbs & Header */}
      <section className="border-b border-border bg-card/60 py-6">
        <div className="container mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <Link
                href={`/events/${event.slug}`}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-2"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Quay lại trang thông tin sự kiện
              </Link>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                Đặt vé: {event.title}
              </h1>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mt-1">
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  {new Date(event.startTime).toLocaleDateString("vi-VN")}
                </span>
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  {event.venue}, {event.city}
                </span>
              </div>
            </div>

            {/* Stepper Indicator */}
            <div className="flex items-center gap-2 text-xs">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full font-bold ${
                  currentStep >= 1 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}
              >
                1
              </span>
              <span className="font-medium hidden sm:inline">Chọn vé</span>
              <span className="text-muted-foreground">→</span>
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full font-bold ${
                  currentStep >= 2 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}
              >
                2
              </span>
              <span className="font-medium hidden sm:inline">Thanh toán</span>
              <span className="text-muted-foreground">→</span>
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full font-bold ${
                  currentStep === 3 ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground"
                }`}
              >
                3
              </span>
              <span className="font-medium hidden sm:inline">Xác nhận</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Booking Container */}
      <main className="container mx-auto max-w-6xl px-4 py-8 sm:px-6 flex-1">
        {/* STEP 1: SELECT MULTIPLE TICKET TIERS (Tiêu chuẩn 1) */}
        {currentStep === 1 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Column: Multi-tier selector list */}
            <div className="lg:col-span-8 space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h2 className="text-lg font-bold text-foreground">Chọn số lượng theo từng hạng vé</h2>
                  <p className="text-xs text-muted-foreground">
                    Bạn có thể chọn đồng thời nhiều loại vé (VIP, Standard) trong cùng một đơn hàng
                  </p>
                </div>
                <Badge variant="outline" className="border-primary/40 text-primary text-xs">
                  SCRUM-25
                </Badge>
              </div>

              {/* Ticket Tier Selection Cards */}
              <div className="space-y-4">
                {event.ticketTypes.map((tier) => {
                  const qty = ticketQuantities[tier.id] || 0;
                  const remaining = tier.totalQuantity - tier.soldQuantity;
                  const isSoldOut = tier.status === "SOLD_OUT" || remaining <= 0;

                  return (
                    <Card
                      key={tier.id}
                      className={`overflow-hidden border transition-all ${
                        qty > 0
                          ? "border-primary/50 shadow-md ring-1 ring-primary/20 bg-primary/5"
                          : "border-border hover:border-border/80"
                      } ${isSoldOut ? "opacity-60 bg-muted/40" : ""}`}
                    >
                      <CardContent className="p-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          {/* Tier Info */}
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              {tier.color === "amber" && (
                                <Badge className="bg-amber-500 text-slate-950 font-bold text-[10px]">
                                  <Flame className="h-3 w-3 mr-1" /> VIP
                                </Badge>
                              )}
                              {tier.color === "blue" && (
                                <Badge className="bg-blue-500 text-white font-bold text-[10px]">
                                  STANDARD
                                </Badge>
                              )}
                              {tier.color === "emerald" && (
                                <Badge className="bg-emerald-500 text-white font-bold text-[10px]">
                                  ECONOMY
                                </Badge>
                              )}
                              <h3 className="font-bold text-base text-foreground">{tier.name}</h3>
                            </div>
                            <p className="text-xs text-muted-foreground">Vị trí: {tier.zone}</p>
                            <p className="text-xs text-muted-foreground">
                              {isSoldOut ? (
                                <span className="text-rose-500 font-semibold">Đã bán hết</span>
                              ) : (
                                `Còn lại: ${remaining} vé (Tối đa ${tier.maxPerOrder} vé/đơn)`
                              )}
                            </p>
                          </div>

                          {/* Price & Quantity Stepper */}
                          <div className="flex items-center justify-between sm:justify-end gap-6 pt-2 sm:pt-0 border-t sm:border-t-0 border-border">
                            <div className="text-right">
                              <span className="font-mono text-lg font-bold text-primary block">
                                {tier.price.toLocaleString("vi-VN")} ₫
                              </span>
                              <span className="text-[11px] text-muted-foreground">/ 1 vé</span>
                            </div>

                            {/* Plus / Minus Stepper */}
                            <div className="flex items-center gap-2 rounded-xl border border-border bg-background p-1 shadow-inner">
                              <button
                                type="button"
                                disabled={qty === 0 || isSoldOut}
                                onClick={() => handleUpdateQuantity(tier, -1)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-foreground transition-colors hover:bg-primary/20 disabled:opacity-40"
                                aria-label="Giảm vé"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>

                              <span className="w-8 text-center font-mono text-sm font-bold">
                                {qty}
                              </span>

                              <button
                                type="button"
                                disabled={qty >= tier.maxPerOrder || isSoldOut}
                                onClick={() => handleUpdateQuantity(tier, 1)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-40 shadow-sm"
                                aria-label="Tăng vé"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Subtotal line if selected */}
                        {qty > 0 && (
                          <div className="mt-3 pt-3 border-t border-border/60 flex items-center justify-between text-xs font-semibold text-primary">
                            <span>Thành tiền ({qty} vé):</span>
                            <span className="font-mono text-sm">
                              {(qty * tier.price).toLocaleString("vi-VN")} ₫
                            </span>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Order Summary (Step 1) */}
            <div className="lg:col-span-4">
              <div className="sticky top-20 rounded-2xl border border-border bg-card p-5 shadow-xl space-y-4">
                <h3 className="font-bold text-base border-b border-border pb-3">Tóm tắt đơn hàng</h3>

                {totalTickets === 0 ? (
                  <p className="text-xs text-muted-foreground py-6 text-center">
                    Chưa có vé nào được chọn. Vui lòng bấm dấu (+) để chọn số lượng vé.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {event.ticketTypes.map((tier) => {
                      const qty = ticketQuantities[tier.id] || 0;
                      if (qty === 0) return null;
                      return (
                        <div key={tier.id} className="flex items-center justify-between text-xs">
                          <div>
                            <p className="font-semibold text-foreground">{tier.name}</p>
                            <p className="text-muted-foreground">
                              {qty} x {tier.price.toLocaleString("vi-VN")} ₫
                            </p>
                          </div>
                          <span className="font-mono font-bold">
                            {(qty * tier.price).toLocaleString("vi-VN")} ₫
                          </span>
                        </div>
                      );
                    })}

                    <div className="border-t border-border pt-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Tổng số lượng:</span>
                        <span className="font-semibold text-foreground">{totalTickets} vé</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Phí dịch vụ & VAT:</span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">Miễn phí</span>
                      </div>
                      <div className="flex items-center justify-between border-t border-border pt-3">
                        <span className="font-bold text-sm text-foreground">Tổng thanh toán:</span>
                        <span className="font-mono text-xl font-black text-primary">
                          {totalAmount.toLocaleString("vi-VN")} ₫
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <Button
                  size="lg"
                  disabled={totalTickets === 0}
                  onClick={handleProceedToStep2}
                  className="w-full gap-2 shadow-lg shadow-primary/25 mt-2"
                >
                  Tiếp tục đặt chỗ <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: RECIPIENT FORM & 10:00 COUNTDOWN (Tiêu chuẩn 2 & 3) */}
        {currentStep === 2 && (
          <div className="space-y-6">
            {/* Countdown Hold Timer Banner (Tiêu chuẩn 2: Đếm ngược 10:00 -> 00:00) */}
            <CountdownTimer
              initialSeconds={600} // 10 minutes
              onExpire={handleTimerExpire}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              {/* Left Column: Form Người nhận vé & Phương thức thanh toán */}
              <div className="lg:col-span-8 space-y-6">
                {/* 1. Form Người Nhận Vé */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <User className="h-4 w-4 text-primary" />
                      Thông tin người nhận vé điện tử
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Vé điện tử có mã QR và hóa đơn sẽ được gửi trực tiếp đến địa chỉ email này
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Full Name */}
                      <div className="space-y-1.5">
                        <Label htmlFor="rec-name" className="text-xs font-semibold">
                          Họ và tên người nhận <span className="text-destructive">*</span>
                        </Label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="rec-name"
                            placeholder="Nguyễn Văn A"
                            value={recipient.fullName}
                            onChange={(e) => setRecipient({ ...recipient, fullName: e.target.value })}
                            className={`pl-9 ${formErrors.fullName ? "border-destructive" : ""}`}
                          />
                        </div>
                        {formErrors.fullName && (
                          <p className="text-[11px] text-destructive mt-1">{formErrors.fullName}</p>
                        )}
                      </div>

                      {/* Phone */}
                      <div className="space-y-1.5">
                        <Label htmlFor="rec-phone" className="text-xs font-semibold">
                          Số điện thoại liên hệ <span className="text-destructive">*</span>
                        </Label>
                        <div className="relative">
                          <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="rec-phone"
                            placeholder="0912345678"
                            value={recipient.phone}
                            onChange={(e) => setRecipient({ ...recipient, phone: e.target.value })}
                            className={`pl-9 ${formErrors.phone ? "border-destructive" : ""}`}
                          />
                        </div>
                        {formErrors.phone && (
                          <p className="text-[11px] text-destructive mt-1">{formErrors.phone}</p>
                        )}
                      </div>
                    </div>

                    {/* Email */}
                    <div className="space-y-1.5">
                      <Label htmlFor="rec-email" className="text-xs font-semibold">
                        Địa chỉ Email nhận vé (Mã QR & PDF) <span className="text-destructive">*</span>
                      </Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="rec-email"
                          type="email"
                          placeholder="nguyenvana@gmail.com"
                          value={recipient.email}
                          onChange={(e) => setRecipient({ ...recipient, email: e.target.value })}
                          className={`pl-9 ${formErrors.email ? "border-destructive" : ""}`}
                        />
                      </div>
                      {formErrors.email && (
                        <p className="text-[11px] text-destructive mt-1">{formErrors.email}</p>
                      )}
                    </div>

                    {/* Notes */}
                    <div className="space-y-1.5">
                      <Label htmlFor="rec-notes" className="text-xs font-semibold">
                        Ghi chú yêu cầu đặc biệt (Tùy chọn)
                      </Label>
                      <Input
                        id="rec-notes"
                        placeholder="Yêu cầu hỗ trợ xe lăn, lối đi đặc biệt..."
                        value={recipient.notes}
                        onChange={(e) => setRecipient({ ...recipient, notes: e.target.value })}
                      />
                    </div>
                  </CardContent>
                </Card>

                {/* 2. Phương thức thanh toán */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-primary" />
                      Chọn phương thức thanh toán an toàn
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Tất cả các giao dịch được bảo mật và mã hóa chuẩn SSL 256-bit
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* VNPAY */}
                    <div
                      onClick={() => setPaymentMethod("VNPAY")}
                      className={`flex items-center gap-3 rounded-xl border p-3.5 cursor-pointer transition-all ${
                        paymentMethod === "VNPAY"
                          ? "border-primary bg-primary/10 ring-1 ring-primary shadow-sm"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/15 text-blue-600 font-bold text-xs shrink-0">
                        VNPAY
                      </div>
                      <div>
                        <p className="text-xs font-bold text-foreground">Cổng VNPAY / Thẻ ATM</p>
                        <p className="text-[11px] text-muted-foreground">Hỗ trợ 40+ ngân hàng Việt Nam</p>
                      </div>
                    </div>

                    {/* MoMo */}
                    <div
                      onClick={() => setPaymentMethod("MOMO")}
                      className={`flex items-center gap-3 rounded-xl border p-3.5 cursor-pointer transition-all ${
                        paymentMethod === "MOMO"
                          ? "border-primary bg-primary/10 ring-1 ring-primary shadow-sm"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-pink-500/15 text-pink-600 font-bold text-xs shrink-0">
                        MoMo
                      </div>
                      <div>
                        <p className="text-xs font-bold text-foreground">Ví điện tử MoMo</p>
                        <p className="text-[11px] text-muted-foreground">Quét mã thanh toán tức thì</p>
                      </div>
                    </div>

                    {/* VietQR */}
                    <div
                      onClick={() => setPaymentMethod("VIETQR")}
                      className={`flex items-center gap-3 rounded-xl border p-3.5 cursor-pointer transition-all ${
                        paymentMethod === "VIETQR"
                          ? "border-primary bg-primary/10 ring-1 ring-primary shadow-sm"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 font-bold text-xs shrink-0">
                        <QrCode className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-foreground">Chuyển khoản VietQR</p>
                        <p className="text-[11px] text-muted-foreground">Tự động xác nhận trong 5 giây</p>
                      </div>
                    </div>

                    {/* Credit Card */}
                    <div
                      onClick={() => setPaymentMethod("CREDIT_CARD")}
                      className={`flex items-center gap-3 rounded-xl border p-3.5 cursor-pointer transition-all ${
                        paymentMethod === "CREDIT_CARD"
                          ? "border-primary bg-primary/10 ring-1 ring-primary shadow-sm"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 font-bold text-xs shrink-0">
                        VISA
                      </div>
                      <div>
                        <p className="text-xs font-bold text-foreground">Thẻ Quốc Tế</p>
                        <p className="text-[11px] text-muted-foreground">Visa, Mastercard, JCB</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Right Column: Order Summary & Checkout Action */}
              <div className="lg:col-span-4">
                <div className="sticky top-20 rounded-2xl border border-border bg-card p-5 shadow-xl space-y-4">
                  <div className="flex items-center justify-between border-b border-border pb-3">
                    <h3 className="font-bold text-base">Chi tiết thanh toán</h3>
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="text-xs text-primary hover:underline"
                    >
                      Sửa số lượng
                    </button>
                  </div>

                  {/* Selected items list */}
                  <div className="space-y-2.5 text-xs">
                    {event.ticketTypes.map((tier) => {
                      const qty = ticketQuantities[tier.id] || 0;
                      if (qty === 0) return null;
                      return (
                        <div key={tier.id} className="flex justify-between items-center">
                          <span>
                            {tier.name} <strong className="text-foreground">x{qty}</strong>
                          </span>
                          <span className="font-mono font-semibold">
                            {(qty * tier.price).toLocaleString("vi-VN")} ₫
                          </span>
                        </div>
                      );
                    })}

                    <div className="border-t border-border pt-3 space-y-1.5">
                      <div className="flex justify-between text-muted-foreground">
                        <span>Số lượng vé:</span>
                        <span className="font-bold text-foreground">{totalTickets} vé</span>
                      </div>
                      <div className="flex justify-between text-muted-foreground">
                        <span>Phương thức:</span>
                        <span className="font-bold text-foreground">{paymentMethod}</span>
                      </div>
                      <div className="flex justify-between border-t border-border pt-3">
                        <span className="font-bold text-sm text-foreground">Tổng cần trả:</span>
                        <span className="font-mono text-xl font-black text-primary">
                          {totalAmount.toLocaleString("vi-VN")} ₫
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Payment Button */}
                  <Button
                    size="lg"
                    disabled={isProcessing || isExpired}
                    onClick={handleConfirmPayment}
                    className="w-full gap-2 shadow-lg shadow-primary/25 mt-2 bg-gradient-to-r from-primary to-indigo-600"
                  >
                    {isProcessing ? (
                      "Đang xử lý giao dịch..."
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4" /> Thanh toán & Nhận vé ngay
                      </>
                    )}
                  </Button>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCurrentStep(1)}
                    className="w-full text-xs"
                  >
                    <ArrowLeft className="h-3 w-3 mr-1" /> Quay lại chọn lại vé
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: BOOKING CONFIRMATION & QR TICKET SCREEN */}
        {currentStep === 3 && (
          <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in-50 duration-300">
            {/* Success Banner */}
            <div className="text-center space-y-2">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500 shadow-lg shadow-emerald-500/10">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Đặt vé thành công!
              </h2>
              <p className="text-sm text-muted-foreground">
                Cảm ơn bạn đã lựa chọn EzTicket. Thông tin vé và mã QR đã được gửi về email{" "}
                <strong className="text-foreground">{recipient.email}</strong>.
              </p>
            </div>

            {/* Electronic Ticket Card */}
            <div className="rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
              {/* Header */}
              <div className="bg-gradient-to-r from-primary via-indigo-600 to-purple-600 p-6 text-white">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase font-bold tracking-wider bg-white/20 px-2.5 py-1 rounded-full">
                    Vé điện tử EzTicket
                  </span>
                  <Badge className="bg-emerald-400 text-slate-950 font-bold">ĐÃ XÁC THỰC</Badge>
                </div>
                <h3 className="mt-3 text-2xl font-bold">{event.title}</h3>
                <div className="mt-2 text-xs text-white/90 space-y-0.5">
                  <p>
                    {new Date(event.startTime).toLocaleDateString("vi-VN", {
                      weekday: "long",
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                    })}{" "}
                    - {new Date(event.startTime).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                  </p>
                  <p>{event.venue}, {event.city}</p>
                </div>
              </div>

              {/* QR Code and Order Code Section */}
              <div className="p-6 flex flex-col sm:flex-row items-center justify-between gap-6 border-b border-dashed border-border bg-muted/20">
                <div className="text-center sm:text-left space-y-1">
                  <p className="text-xs text-muted-foreground">Mã đơn hàng</p>
                  <p className="font-mono text-xl font-bold text-primary">{orderCode}</p>
                  <p className="text-xs text-muted-foreground">Người nhận: {recipient.fullName}</p>
                  <p className="text-xs text-muted-foreground">SĐT: {recipient.phone}</p>
                </div>

                {/* Simulated QR Code box */}
                <div className="p-3 rounded-xl border border-border bg-white text-slate-950 flex flex-col items-center shadow-md">
                  <QrCode className="h-28 w-28 text-slate-950" />
                  <span className="text-[10px] font-mono font-bold mt-1 text-slate-700">HMAC-SHA256 SECURE</span>
                </div>
              </div>

              {/* Ticket list breakdown */}
              <div className="p-6 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Danh sách vé trong đơn
                </h4>
                <div className="space-y-2">
                  {event.ticketTypes.map((tier) => {
                    const qty = ticketQuantities[tier.id] || 0;
                    if (qty === 0) return null;
                    return (
                      <div
                        key={tier.id}
                        className="flex items-center justify-between rounded-lg border border-border p-3 text-xs bg-background"
                      >
                        <div className="flex items-center gap-2">
                          <Ticket className="h-4 w-4 text-primary" />
                          <div>
                            <span className="font-bold text-foreground">{tier.name}</span>
                            <span className="text-muted-foreground ml-2">({tier.zone})</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-foreground">Số lượng: {qty} vé</span>
                          <p className="font-mono text-primary font-semibold">
                            {(qty * tier.price).toLocaleString("vi-VN")} ₫
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-border pt-4 flex items-center justify-between font-bold text-sm">
                  <span>Tổng tiền thanh toán ({totalTickets} vé):</span>
                  <span className="font-mono text-lg text-primary">
                    {totalAmount.toLocaleString("vi-VN")} ₫
                  </span>
                </div>
              </div>

              {/* Action buttons */}
              <div className="p-6 bg-muted/30 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3">
                <Button
                  variant="outline"
                  onClick={() => toast.success("Đang tạo và tải file vé PDF về máy...")}
                  className="w-full sm:w-auto gap-2"
                >
                  <Download className="h-4 w-4" /> Tải vé PDF
                </Button>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Link href="/events" className={cn(buttonVariants({ variant: "outline" }), "flex-1")}>
                    Khám phá thêm
                  </Link>
                  <Link href="/" className={cn(buttonVariants(), "flex-1")}>
                    Về trang chủ
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TIMEOUT MODAL (Tiêu chuẩn 3: Tự động hiển thị cảnh báo và hủy phiên giao dịch) */}
        <Dialog open={showTimeoutModal} onOpenChange={setShowTimeoutModal}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/15 text-destructive mb-2">
                <AlertTriangle className="h-8 w-8" />
              </div>
              <DialogTitle className="text-center text-lg font-bold">
                Phiên giữ chỗ của bạn đã hết hạn!
              </DialogTitle>
              <DialogDescription className="text-center text-xs text-muted-foreground">
                Đồng hồ đếm ngược 10:00 đã kết thúc. Để đảm bảo tính công bằng cho các khách hàng khác, các vé bạn chọn đã được hệ thống tự động giải phóng.
              </DialogDescription>
            </DialogHeader>

            <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs space-y-1 text-center">
              <p className="font-semibold text-foreground">Bạn có muốn tiếp tục đặt vé không?</p>
              <p className="text-muted-foreground">
                Nhấn &quot;Đặt vé lại&quot; để chọn lại số lượng vé và khởi động phiên giữ chỗ 10 phút mới.
              </p>
            </div>

            <DialogFooter className="flex flex-col sm:flex-row gap-2 mt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setShowTimeoutModal(false);
                  router.push(`/events/${event.slug}`);
                }}
                className="w-full sm:w-auto"
              >
                Về trang sự kiện
              </Button>
              <Button
                onClick={handleResetBooking}
                className="w-full sm:w-auto gap-2 bg-primary"
              >
                Đặt vé lại ngay <ArrowRight className="h-4 w-4" />
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>

      <Footer />
    </div>
  );
}
