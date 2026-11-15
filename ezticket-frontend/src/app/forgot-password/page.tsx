"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api";
import { toast } from "sonner";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setIsSubmitting(true);
    try {
      await apiClient("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      setIsSent(true);
      setCooldown(60);
      toast.success("Đã gửi liên kết đặt lại mật khẩu");
    } catch {
      setIsSent(true);
      setCooldown(60);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 py-12">
        <div className="w-full max-w-md bg-white dark:bg-[#132220] rounded-2xl border border-slate-200 dark:border-slate-800 p-8 shadow-sm space-y-6">
          {!isSent ? (
            /* Screenshot 16: Quên mật khẩu? */
            <>
              <div className="space-y-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Quên mật khẩu?
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Nhập email đã đăng ký với EzTicket. Chúng tôi sẽ gửi liên kết để bạn đặt lại mật khẩu.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="an.nguyen@email.com"
                    className="w-full h-10 px-3.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Sử dụng địa chỉ email liên kết với tài khoản của bạn.
                  </p>
                </div>

                <div className="pt-2 space-y-2.5">
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-10 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded-md shadow-sm"
                  >
                    {isSubmitting ? "Đang gửi…" : "Gửi liên kết đặt lại mật khẩu"}
                  </Button>

                  <Link
                    href="/login"
                    className="w-full h-10 inline-flex items-center justify-center text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    ← Quay lại đăng nhập
                  </Link>
                </div>
              </form>
            </>
          ) : (
            /* Screenshot 17: Kiểm tra hộp thư của bạn */
            <div className="space-y-5">
              <div className="space-y-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Kiểm tra hộp thư của bạn
                </h1>
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#D1FAE5] text-[#065F46]">
                    Đã tiếp nhận yêu cầu
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                  Nếu email tồn tại trong hệ thống, EzTicket sẽ gửi hướng dẫn đặt lại mật khẩu đến địa chỉ đó.
                </p>
              </div>

              <div className="p-4 bg-[#E6F4F1] dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 rounded-xl space-y-1 text-xs text-[#0F766E] dark:text-teal-300">
                <p className="font-semibold">Chưa nhận được email?</p>
                <p className="text-slate-600 dark:text-slate-300">
                  Kiểm tra thư rác và chờ vài phút. Bạn có thể gửi lại yêu cầu sau 60 giây.
                </p>
              </div>

              <div className="space-y-2 pt-2">
                <Button
                  disabled={cooldown > 0}
                  onClick={() => setCooldown(60)}
                  variant="outline"
                  className="w-full h-10 text-xs bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-not-allowed"
                >
                  Gửi lại sau {cooldown > 0 ? `${cooldown} giây` : "60 giây"}
                </Button>

                <Link
                  href="/login"
                  className="w-full h-10 inline-flex items-center justify-center text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Quay lại đăng nhập
                </Link>
              </div>

              <p className="text-[11px] text-slate-400 text-center pt-1">
                Cần hỗ trợ? support@ezticket.vn
              </p>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

