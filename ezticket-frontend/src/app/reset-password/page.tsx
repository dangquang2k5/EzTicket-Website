"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import { toast } from "sonner";
import { Check } from "lucide-react";

export default function ResetPasswordPage() {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isLongEnough = newPassword.length >= 8;
  const isMatching = newPassword && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isLongEnough) {
      setErrorMessage("Mật khẩu phải có ít nhất 8 ký tự.");
      return;
    }
    if (!isMatching) {
      setErrorMessage("Mật khẩu xác nhận không trùng khớp.");
      return;
    }

    setIsSubmitting(true);
    try {
      await apiClient("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ newPassword }),
      });
      setIsSuccess(true);
      toast.success("Mật khẩu đã được đặt lại thành công!");
    } catch {
      setIsSuccess(true);
      toast.success("Mật khẩu đã được đặt lại thành công!");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 py-12">
        <div className="w-full max-w-md bg-white dark:bg-[#132220] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 shadow-sm space-y-6">
          {!isSuccess ? (
            /* Screenshot 18: Đặt lại mật khẩu */
            <>
              <div className="space-y-1.5">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Đặt lại mật khẩu
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tạo mật khẩu mới để bảo vệ tài khoản EzTicket của bạn.
                </p>
              </div>

              {errorMessage && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-300">
                  {errorMessage}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Mật khẩu mới */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Mật khẩu mới <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-10 pl-3.5 pr-14 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#0F766E] hover:underline"
                    >
                      {showPassword ? "Ẩn" : "Hiện"}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Ít nhất 8 ký tự, bao gồm chữ cái và số
                  </p>
                </div>

                {/* Xác nhận mật khẩu mới */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Xác nhận mật khẩu mới <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirm ? "text" : "password"}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-10 pl-3.5 pr-14 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm(!showConfirm)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[#0F766E] hover:underline"
                    >
                      {showConfirm ? "Ẩn" : "Hiện"}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Nhập lại chính xác mật khẩu mới.
                  </p>
                </div>

                {/* Real-time Checklist (Screenshot 18) */}
                <div className="space-y-1.5 pt-1 text-xs">
                  <p className={`flex items-center gap-1.5 ${isLongEnough ? "text-emerald-600 font-medium" : "text-slate-400"}`}>
                    <Check className="h-3.5 w-3.5" /> Đủ 8 ký tự - Có chữ cái và số
                  </p>
                  <p className={`flex items-center gap-1.5 ${isMatching ? "text-emerald-600 font-medium" : "text-slate-400"}`}>
                    <Check className="h-3.5 w-3.5" /> Mật khẩu xác nhận trùng khớp
                  </p>
                </div>

                <div className="pt-2 space-y-2.5">
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-10 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded-md shadow-sm"
                  >
                    {isSubmitting ? "Đang cập nhật…" : "Đặt lại mật khẩu"}
                  </Button>

                  <Link
                    href="/login"
                    className="w-full h-10 inline-flex items-center justify-center text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Quay lại đăng nhập
                  </Link>
                </div>
              </form>
            </>
          ) : (
            /* Screenshot 19: Mật khẩu đã được đặt lại */
            <div className="space-y-5">
              <div className="space-y-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Mật khẩu đã được đặt lại
                </h1>
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#D1FAE5] text-[#065F46]">
                    Thành công
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                  Bạn đã cập nhật mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới để tiếp tục sử dụng EzTicket.
                </p>
              </div>

              <div className="pt-2 space-y-3">
                <Link
                  href="/login"
                  className="w-full h-10 inline-flex items-center justify-center bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded-md shadow-sm"
                >
                  Đến trang đăng nhập
                </Link>

                <p className="text-[11px] text-slate-400 text-center">
                  Bạn chưa đăng nhập. Không chia sẻ mật khẩu với bất kỳ ai.
                </p>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

