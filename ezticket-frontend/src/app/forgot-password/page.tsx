"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import { toast } from "sonner";
import { Mail, ArrowLeft, CheckCircle2, KeyRound } from "lucide-react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const sendResetEmail = async () => {
    if (!email.trim()) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const res = await apiClient("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      if (res.ok) {
        setIsSent(true);
        setCooldown(60);
        toast.success("Đã gửi hướng dẫn đặt lại mật khẩu");
      } else {
        setErrorMessage(
          res.message || "Không thể gửi email đặt lại mật khẩu lúc này. Vui lòng thử lại sau."
        );
      }
    } catch {
      setErrorMessage("Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối và thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendResetEmail();
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 py-12">
        <div className="w-full max-w-md bg-white dark:bg-[#132220] rounded-3xl border border-border p-7 sm:p-8 shadow-lg space-y-6">
          {!isSent ? (
            <>
              <div className="space-y-2 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400">
                  <KeyRound className="h-6 w-6" />
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Khôi phục mật khẩu
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Nhập địa chỉ email tài khoản EzTicket của bạn để nhận liên kết đặt lại mật khẩu.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-xl text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {errorMessage}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Email đã đăng ký <span className="text-red-500">*</span>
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

                <div className="pt-1 space-y-2.5">
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-11 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold rounded-xl shadow-sm cursor-pointer"
                  >
                    {isSubmitting ? "Đang gửi yêu cầu…" : "Gửi liên kết đặt lại mật khẩu"}
                  </Button>

                  <Link
                    href="/login"
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-border rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Quay lại đăng nhập</span>
                  </Link>
                </div>
              </form>
            </>
          ) : (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D1FAE5] text-[#065F46]">
                <CheckCircle2 className="h-6 w-6" />
              </div>

              <div className="space-y-2">
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#D1FAE5] text-[#065F46]">
                  Đã tiếp nhận yêu cầu
                </span>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Kiểm tra hộp thư của bạn
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Nếu <strong>{email}</strong> tồn tại trên hệ thống, EzTicket đã gửi hướng dẫn đặt lại mật khẩu tới hộp thư của bạn.
                </p>
              </div>

              <div className="p-4 bg-[#E6F4F1]/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 rounded-2xl space-y-1 text-xs text-left">
                <p className="font-bold text-[#0F766E] dark:text-teal-300">Chưa thấy email?</p>
                <p className="text-slate-600 dark:text-slate-300">
                  Hãy kiểm tra thêm mục Spam / Quảng cáo hoặc gửi lại sau khi hết thời gian chờ.
                </p>
              </div>

              <div className="space-y-2 pt-1">
                <Button
                  type="button"
                  disabled={cooldown > 0 || isSubmitting}
                  onClick={() => void sendResetEmail()}
                  variant="outline"
                  className="w-full h-10 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  {cooldown > 0
                    ? `Gửi lại sau ${cooldown} giây`
                    : "Gửi lại liên kết đặt lại mật khẩu"}
                </Button>

                <Link
                  href="/login"
                  className="w-full h-10 inline-flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-200 border border-border rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Quay lại đăng nhập
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
