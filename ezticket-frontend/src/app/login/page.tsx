"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export default function LoginPage() {
  return (
    <React.Suspense fallback={<div className="min-h-screen bg-[#F7F5F0]" />}>
      <LoginForm />
    </React.Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/";
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);

    if (!email.trim() || !password) {
      setGeneralError("Vui lòng nhập đầy đủ email và mật khẩu");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await login(email.trim(), password);
      if (result.success) {
        toast.success("Đăng nhập thành công!");
        if (result.role === "ROLE_ADMIN" || result.role === "ADMIN") {
          router.push("/admin");
        } else {
          router.push(nextUrl);
        }
      } else {
        setGeneralError(result.message || "Email hoặc mật khẩu không đúng. Vui lòng kiểm tra thông tin và thử lại.");
        toast.error("Đăng nhập thất bại");
      }
    } catch {
      setGeneralError("Email hoặc mật khẩu không đúng. Vui lòng kiểm tra thông tin và thử lại.");
      toast.error("Đăng nhập thất bại");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 py-12">
        <div className="w-full max-w-md bg-white dark:bg-[#132220] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 shadow-sm space-y-6">
          {/* Header (Screenshot 8) */}
          <div className="text-center space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Chào mừng trở lại
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Đăng nhập để đặt vé và quản lý vé của bạn
            </p>
          </div>

          {/* Error Alert (S2) */}
          {generalError && (
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg text-xs text-rose-700 dark:text-rose-300">
              <p className="font-semibold">Email hoặc mật khẩu không đúng</p>
              <p className="mt-0.5 opacity-90">{generalError}</p>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Email <span className="text-red-500">*</span>{" "}
                <span className="text-[11px] text-slate-400 font-normal">
                  Vui lòng nhập email đã đăng ký
                </span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Nhập email của bạn"
                className="w-full h-10 px-3.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
              />
            </div>

            {/* Password */}
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Mật khẩu <span className="text-red-500">*</span>{" "}
                <span className="text-[11px] text-slate-400 font-normal">
                  Ít nhất 8 ký tự
                </span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-10 pl-3.5 pr-14 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#0F766E] hover:underline"
                >
                  {showPassword ? "Ẩn" : "Hiện"}
                </button>
              </div>
            </div>

            {/* Remember & Forgot */}
            <div className="flex items-center justify-between text-xs pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                />
                <span>Ghi nhớ đăng nhập</span>
              </label>

              <Link
                href="/forgot-password"
                className="font-medium text-[#0F766E] hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>

            {/* Submit */}
            <div className="pt-2">
              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-10 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded-md shadow-sm"
              >
                {isSubmitting ? "Đang đăng nhập…" : "Đăng nhập"}
              </Button>
            </div>
          </form>

          {/* Footer note */}
          <div className="text-center text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
            Chưa có tài khoản?{" "}
            <Link
              href="/register"
              className="font-semibold text-[#0F766E] hover:underline ml-1"
            >
              Đăng ký ngay
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
