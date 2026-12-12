"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { UserProfileSidebar } from "@/components/user-profile-sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import { apiClient } from "@/lib/api";
import { updateUserSession } from "@/lib/session";
import { toast } from "sonner";
import { User, KeyRound, CheckCircle2, ShieldCheck } from "lucide-react";

export default function ProfilePage() {
  const { user, isLoading } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [address, setAddress] = useState(user?.address || "");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  const userEmail = user?.email ?? "";

  useEffect(() => {
    if (!userEmail) return;
    let active = true;
    apiClient<{ fullName: string; email: string; phone?: string; address?: string }>("/api/users/me")
      .then((res) => {
        if (!active) return;
        if (res.ok && res.data) {
          setFullName(res.data.fullName ?? "");
          setEmail(res.data.email ?? "");
          setPhone(res.data.phone ?? "");
          setAddress(res.data.address ?? "");
          updateUserSession({
            fullName: res.data.fullName,
            phone: res.data.phone,
            address: res.data.address,
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userEmail]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error("Họ và tên không được để trống.");
      return;
    }
    setProfileSaving(true);
    setProfileSuccess(false);

    try {
      const res = await apiClient("/api/users/profile", {
        method: "PUT",
        body: JSON.stringify({ fullName: fullName.trim(), phone: phone.trim(), address: address.trim() }),
      });

      if (res.ok) {
        updateUserSession({ fullName: fullName.trim(), phone: phone.trim(), address: address.trim() });
        setProfileSuccess(true);
        toast.success("Đã cập nhật thông tin cá nhân thành công!");
      } else {
        toast.error(res.message || "Cập nhật hồ sơ thất bại. Vui lòng thử lại.");
      }
    } catch {
      toast.error("Không thể kết nối máy chủ để lưu hồ sơ. Vui lòng thử lại.");
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (newPassword.length < 8 || newPassword.length > 72) {
      setPasswordError("Mật khẩu mới phải từ 8 đến 72 ký tự.");
      return;
    }
    if (!(/[a-zA-Z]/.test(newPassword) && /\d/.test(newPassword))) {
      setPasswordError("Mật khẩu mới cần bao gồm cả chữ cái và chữ số.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await apiClient("/api/users/change-password", {
        method: "PUT",
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      if (res.ok) {
        setPasswordSuccess(true);
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        toast.success("Đã đổi mật khẩu thành công!");
      } else {
        setPasswordError(
          res.message || "Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu hiện tại."
        );
      }
    } catch {
      setPasswordError("Không thể kết nối máy chủ để đổi mật khẩu. Vui lòng thử lại.");
    } finally {
      setPasswordSaving(false);
    }
  };

  const hasLettersAndNumbers = /[a-zA-Z]/.test(newPassword) && /\d/.test(newPassword);

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="container mx-auto max-w-6xl px-4 sm:px-6 py-8 flex-1">
        {isLoading ? (
          <p role="status" className="text-center py-12 text-sm text-slate-500">
            Đang kiểm tra phiên đăng nhập…
          </p>
        ) : !user ? (
          <div className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-8 text-center max-w-md mx-auto my-12 space-y-4 shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400">
              <User className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Đăng nhập để quản lý hồ sơ
            </h2>
            <p className="text-xs text-slate-500">
              Vui lòng{" "}
              <Link
                className="text-[#0F766E] dark:text-teal-400 font-semibold underline"
                href="/login?next=%2Fprofile"
              >
                đăng nhập
              </Link>{" "}
              để cập nhật thông tin nhận vé và bảo mật tài khoản.
            </p>
          </div>
        ) : (
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <UserProfileSidebar />

            <div className="flex-1 w-full min-w-0 space-y-6">
              <div className="border-b border-border pb-4">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                  <User className="h-5 w-5 text-[#0F766E] dark:text-teal-400" />
                  <span>Hồ sơ cá nhân</span>
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Thông tin này được tự động điền sẵn khi bạn đặt vé sự kiện
                </p>
              </div>

              {/* Card 1: Profile Info */}
              <div className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-6 space-y-5 shadow-xs">
                <div className="flex items-center justify-between pb-3 border-b border-border">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                    Thông tin người mua vé
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#D1FAE5] text-[#065F46]">
                    Hoạt động
                  </span>
                </div>

                {profileSuccess && (
                  <div className="p-3 bg-[#D1FAE5] dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-semibold text-[#065F46] dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Đã lưu thông tin cá nhân thành công!
                  </div>
                )}

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Họ và tên <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nhập họ và tên"
                        className="w-full h-10 px-3 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Email nhận vé (định danh tài khoản)
                      </label>
                      <input
                        type="email"
                        disabled
                        value={email}
                        className="w-full h-10 px-3 text-base sm:text-xs rounded-xl border border-border bg-muted text-muted-foreground cursor-not-allowed"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Số điện thoại liên hệ
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="VD: 0901 234 567"
                        className="w-full h-10 px-3 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Địa chỉ (Tùy chọn)
                      </label>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Số nhà, đường, quận/huyện, tỉnh/thành"
                        className="w-full h-10 px-3 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                      />
                    </div>
                  </div>

                  <div className="pt-1">
                    <Button
                      type="submit"
                      disabled={profileSaving}
                      className="h-10 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      {profileSaving ? "Đang lưu…" : "Lưu thông tin"}
                    </Button>
                  </div>
                </form>
              </div>

              {/* Card 2: Change Password */}
              <div
                id="password"
                className="scroll-mt-20 bg-white dark:bg-[#132220] rounded-2xl border border-border p-6 space-y-5 shadow-xs"
              >
                <div className="pb-3 border-b border-border">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                    Đổi mật khẩu bảo mật
                  </h2>
                </div>

                {passwordError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-medium text-rose-700 dark:text-rose-300">
                    {passwordError}
                  </div>
                )}

                {passwordSuccess && (
                  <div className="p-3 bg-[#D1FAE5] dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-semibold text-[#065F46] dark:text-emerald-300">
                    Đã đổi mật khẩu thành công! Sử dụng mật khẩu mới cho các phiên đăng nhập tiếp theo.
                  </div>
                )}

                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Mật khẩu hiện tại <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showCurrent ? "text" : "password"}
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-10 pl-3 pr-14 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrent(!showCurrent)}
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-lg text-xs font-semibold text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        {showCurrent ? "Ẩn" : "Hiện"}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Mật khẩu mới <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showNew ? "text" : "password"}
                          required
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full h-10 pl-3 pr-14 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNew(!showNew)}
                          className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center rounded-lg text-xs font-semibold text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          {showNew ? "Ẩn" : "Hiện"}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Xác nhận mật khẩu mới <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showConfirm ? "text" : "password"}
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full h-10 pl-3 pr-14 text-base sm:text-xs rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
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
                  </div>

                  {/* Password Requirements Checklist */}
                  <div className="bg-[#F7F5F0] dark:bg-[#0B1615]/70 rounded-xl p-3.5 text-xs space-y-1.5 text-slate-500 dark:text-slate-400 border border-border/60">
                    <p
                      className={
                        newPassword.length >= 8 ? "text-emerald-600 dark:text-emerald-400 font-semibold" : ""
                      }
                    >
                      • Tối thiểu 8 ký tự
                    </p>
                    <p
                      className={
                        hasLettersAndNumbers ? "text-emerald-600 dark:text-emerald-400 font-semibold" : ""
                      }
                    >
                      • Kết hợp cả chữ cái và chữ số
                    </p>
                    <p
                      className={
                        confirmPassword && confirmPassword === newPassword
                          ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                          : ""
                      }
                    >
                      • Mật khẩu xác nhận trùng khớp
                    </p>
                  </div>

                  <div className="pt-1">
                    <Button
                      type="submit"
                      disabled={passwordSaving}
                      className="h-10 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      {passwordSaving ? "Đang cập nhật…" : "Cập nhật mật khẩu"}
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
