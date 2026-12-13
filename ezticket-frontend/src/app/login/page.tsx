"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Ticket, Mail, Lock, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  return (
    <React.Suspense fallback={<div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615]" />}>
      <LoginForm />
    </React.Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next") || "/";
  const nextUrl = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);

    if (!email.trim() || !password) {
      setGeneralError("Vui lòng nhập đầy đủ email và mật khẩu.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await login(email.trim(), password);
      if (result.success) {
        toast.success("Đăng nhập thành công!");
        if ((result.role === "ROLE_ADMIN" || result.role === "ADMIN") && nextUrl === "/") {
          router.push("/admin");
        } else {
          router.push(nextUrl);
        }
      } else {
        setGeneralError(
          result.message || "Email hoặc mật khẩu không đúng. Vui lòng kiểm tra lại."
        );
        toast.error("Đăng nhập thất bại");
      }
    } catch {
      setGeneralError("Email hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.");
      toast.error("Đăng nhập thất bại");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 py-10">
        <div className="w-full max-w-md bg-white dark:bg-[#132220] rounded-3xl border border-border overflow-hidden shadow-lg">
          {/* Ticket Top Emblem */}
          <div className="bg-gradient-to-br from-[#062623] via-[#0B3B36] to-[#0F766E] px-8 py-6 text-center text-white space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 border border-white/20 shadow-sm">
              <Ticket className="h-6 w-6 text-amber-300 -rotate-12" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">Chào mừng trở lại</h1>
            <p className="text-xs text-teal-100/85">
              Đăng nhập để đặt chỗ sự kiện và truy cập kho vé điện tử QR
            </p>
          </div>

          <div className="p-7 sm:p-8 space-y-5">
            {generalError && (
              <div
                role="alert"
                className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {generalError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Email tài khoản <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@domain.com"
                    className="w-full h-11 sm:h-10 pl-10 pr-3.5 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  />
                </div>
              </div>

              {/* Password */}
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
                    className="w-full h-11 sm:h-10 pl-10 pr-14 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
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

              {/* Forgot Password */}
              <div className="flex items-center justify-end text-xs pt-0.5">
                <Link
                  href="/forgot-password"
                  className="font-semibold text-[#0F766E] dark:text-teal-400 hover:underline"
                >
                  Quên mật khẩu?
                </Link>
              </div>

              {/* Submit */}
              <div className="pt-1">
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold rounded-xl shadow-sm cursor-pointer"
                >
                  {isSubmitting ? "Đang xác thực…" : "Đăng nhập"}
                </Button>
              </div>
            </form>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-1">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>Phiên đăng nhập bảo vệ bởi JWT &amp; Refresh Cookie</span>
            </div>

            {/* Footer note */}
            <div className="text-center text-xs text-slate-600 dark:text-slate-400 pt-3 border-t border-dashed border-border">
              Chưa có tài khoản EzTicket?{" "}
              <Link
                href={nextUrl !== "/" ? `/register?next=${encodeURIComponent(nextUrl)}` : "/register"}
                className="font-bold text-[#0F766E] dark:text-teal-400 hover:underline ml-1"
              >
                Đăng ký miễn phí
              </Link>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
