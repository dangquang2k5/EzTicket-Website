"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Ticket, User, Mail, Phone, MapPin, Lock } from "lucide-react";

export default function RegisterPage() {
  return (
    <React.Suspense fallback={<div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615]" />}>
      <RegisterForm />
    </React.Suspense>
  );
}

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next") || "";
  const nextUrl = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "";
  const { register } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!agreeTerms) {
      setErrorMessage("Bạn cần đồng ý với Điều khoản sử dụng để tạo tài khoản.");
      return;
    }
    if (password.length < 8 || password.length > 72) {
      setErrorMessage("Mật khẩu phải từ 8 đến 72 ký tự.");
      return;
    }
    if (!(/[a-zA-Z]/.test(password) && /\d/.test(password))) {
      setErrorMessage("Mật khẩu cần bao gồm cả chữ cái và chữ số.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Mật khẩu xác nhận không khớp.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
      });

      if (result.success) {
        toast.success("Tạo tài khoản thành công!", {
          description: "Vui lòng đăng nhập bằng tài khoản vừa đăng ký.",
        });
        router.push(nextUrl ? `/login?next=${encodeURIComponent(nextUrl)}` : "/login");
      } else {
        setErrorMessage(result.message || "Đăng ký không thành công. Vui lòng thử lại.");
        toast.error("Đăng ký thất bại");
      }
    } catch {
      setErrorMessage("Không thể kết nối đến máy chủ. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 py-10">
        <div className="w-full max-w-lg bg-white dark:bg-[#132220] rounded-3xl border border-border overflow-hidden shadow-lg">
          {/* Header */}
          <div className="bg-gradient-to-br from-[#062623] via-[#0B3B36] to-[#0F766E] px-8 py-6 text-center text-white space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 border border-white/20 shadow-sm">
              <Ticket className="h-6 w-6 text-amber-300 -rotate-12" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">Tạo tài khoản EzTicket</h1>
            <p className="text-xs text-teal-100/85">
              Lưu trữ vé điện tử QR tập trung và đặt chỗ nhanh hơn trong 1 phút
            </p>
          </div>

          <div className="p-7 sm:p-8 space-y-5">
            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Full Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Họ và tên <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nhập họ tên đầy đủ có dấu"
                    className="w-full h-11 sm:h-10 pl-10 pr-3.5 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  />
                </div>
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Email nhận vé điện tử <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@domain.com"
                    className="w-full h-11 sm:h-10 pl-10 pr-3.5 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  />
                </div>
              </div>

              {/* Phone & Address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Số điện thoại (Tùy chọn)
                  </label>
                  <div className="relative">
                    <Phone className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0901 234 567"
                      className="w-full h-11 sm:h-10 pl-10 pr-3.5 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Tỉnh / Thành phố (Tùy chọn)
                  </label>
                  <div className="relative">
                    <MapPin className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Hà Nội, TP.HCM..."
                      className="w-full h-11 sm:h-10 pl-10 pr-3.5 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                    />
                  </div>
                </div>
              </div>

              {/* Passwords */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Mật khẩu <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 sm:h-10 pl-10 pr-14 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-lg text-xs font-semibold text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      {showPassword ? "Ẩn" : "Hiện"}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Xác nhận mật khẩu <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 sm:h-10 pl-10 pr-14 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-lg text-xs font-semibold text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      {showConfirmPassword ? "Ẩn" : "Hiện"}
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-400">
                Mật khẩu từ 8–72 ký tự, bao gồm cả chữ cái và chữ số.
              </p>

              {/* Terms checkbox */}
              <div className="pt-0.5">
                <label className="flex items-start gap-2.5 text-xs cursor-pointer select-none text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    required
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                  />
                  <span>
                    Tôi đồng ý với{" "}
                    <Link href="/#terms" className="text-[#0F766E] dark:text-teal-400 font-semibold underline">
                      Điều khoản sử dụng
                    </Link>{" "}
                    và{" "}
                    <Link href="/#privacy" className="text-[#0F766E] dark:text-teal-400 font-semibold underline">
                      Chính sách bảo mật vé QR
                    </Link>
                  </span>
                </label>
              </div>

              <div className="pt-1">
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold rounded-xl shadow-sm cursor-pointer"
                >
                  {isSubmitting ? "Đang tạo tài khoản…" : "Tạo tài khoản"}
                </Button>
              </div>
            </form>

            <div className="text-center text-xs text-slate-600 dark:text-slate-400 pt-3 border-t border-dashed border-border">
              Đã có tài khoản?{" "}
              <Link
                href={nextUrl ? `/login?next=${encodeURIComponent(nextUrl)}` : "/login"}
                className="font-bold text-[#0F766E] dark:text-teal-400 hover:underline ml-1"
              >
                Đăng nhập
              </Link>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
