"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import { toast } from "sonner";
import { Check, Lock, CheckCircle2 } from "lucide-react";

export default function ResetPasswordPage() {
  return (
    <React.Suspense fallback={<div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615]" />}>
      <ResetPasswordForm />
    </React.Suspense>
  );
}

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const resetToken = searchParams.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isLongEnough = newPassword.length >= 8;
  const hasLetterAndDigit = /[a-zA-Z]/.test(newPassword) && /\d/.test(newPassword);
  const isMatching = Boolean(newPassword && newPassword === confirmPassword);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!resetToken.trim()) {
      setErrorMessage(
        "Thiếu mã xác thực đặt lại mật khẩu. Vui lòng mở đúng liên kết trong email hoặc gửi lại yêu cầu mới."
      );
      return;
    }
    if (!isLongEnough || newPassword.length > 72) {
      setErrorMessage("Mật khẩu phải từ 8 đến 72 ký tự.");
      return;
    }
    if (!hasLetterAndDigit) {
      setErrorMessage("Mật khẩu mới cần bao gồm cả chữ cái và chữ số.");
      return;
    }
    if (!isMatching) {
      setErrorMessage("Mật khẩu xác nhận không trùng khớp.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiClient("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token: resetToken.trim(), newPassword }),
      });
      if (res.ok) {
        setIsSuccess(true);
        toast.success("Mật khẩu đã được đặt lại thành công!");
      } else {
        setErrorMessage(
          res.message || "Liên kết đặt lại mật khẩu không hợp lệ, đã hết hạn hoặc đã được sử dụng."
        );
      }
    } catch {
      setErrorMessage("Không thể kết nối máy chủ để đặt lại mật khẩu. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 py-12">
        <div className="w-full max-w-md bg-white dark:bg-[#132220] rounded-3xl border border-border p-7 sm:p-8 shadow-lg space-y-6">
          {!isSuccess ? (
            <>
              <div className="space-y-1.5 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400">
                  <Lock className="h-6 w-6" />
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Tạo mật khẩu mới
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Thiết lập mật khẩu an toàn mới cho tài khoản EzTicket của bạn.
                </p>
              </div>

              {!resetToken.trim() && !errorMessage && (
                <div
                  role="alert"
                  className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-xl text-xs font-medium text-amber-800 dark:text-amber-300"
                >
                  Chưa có mã xác thực trong đường dẫn. Vui lòng truy cập từ liên kết trong email hoặc{" "}
                  <Link href="/forgot-password" className="underline font-bold">
                    gửi yêu cầu khôi phục mới
                  </Link>
                  .
                </div>
              )}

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
                    Mật khẩu mới <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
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
                    Xác nhận mật khẩu mới <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showConfirm ? "text" : "password"}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 sm:h-10 pl-10 pr-14 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm(!showConfirm)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-lg text-xs font-semibold text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      {showConfirm ? "Ẩn" : "Hiện"}
                    </button>
                  </div>
                </div>

                {/* Live Checklist */}
                <div className="bg-[#F7F5F0] dark:bg-[#0B1615]/70 rounded-xl p-3 text-xs space-y-1.5 border border-border/60">
                  <p
                    className={`flex items-center gap-1.5 ${
                      isLongEnough ? "text-emerald-600 dark:text-emerald-400 font-semibold" : "text-slate-400"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" /> Tối thiểu 8 ký tự
                  </p>
                  <p
                    className={`flex items-center gap-1.5 ${
                      hasLetterAndDigit ? "text-emerald-600 dark:text-emerald-400 font-semibold" : "text-slate-400"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" /> Gồm cả chữ cái và chữ số
                  </p>
                  <p
                    className={`flex items-center gap-1.5 ${
                      isMatching ? "text-emerald-600 dark:text-emerald-400 font-semibold" : "text-slate-400"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" /> Mật khẩu xác nhận trùng khớp
                  </p>
                </div>

                <div className="pt-1 space-y-2.5">
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-11 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold rounded-xl shadow-sm cursor-pointer"
                  >
                    {isSubmitting ? "Đang cập nhật…" : "Lưu mật khẩu mới"}
                  </Button>

                  <Link
                    href="/login"
                    className="w-full h-10 inline-flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-200 border border-border rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Quay lại đăng nhập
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
                  Hoàn tất
                </span>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Mật khẩu đã được cập nhật
                </h1>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Bạn có thể đăng nhập ngay bằng mật khẩu mới để tiếp tục đặt vé và quản lý vé QR.
                </p>
              </div>

              <Link
                href="/login"
                className="w-full h-11 inline-flex items-center justify-center bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold rounded-xl shadow-sm"
              >
                Đến trang đăng nhập
              </Link>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
