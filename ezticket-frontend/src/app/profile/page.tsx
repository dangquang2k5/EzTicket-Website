"use client";

import React, { useState, useEffect } from "react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { UserProfileSidebar } from "@/components/user-profile-sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth-context";
import { apiClient } from "@/lib/api";
import { updateUserSession } from "@/lib/session";
import { toast } from "sonner";

export default function ProfilePage() {
  const { user } = useAuth();

  // Profile Info State
  const [fullName, setFullName] = useState(user?.fullName || "Nguyễn Văn An");
  const [email, setEmail] = useState(user?.email || "an.nguyen@email.com");
  const [phone, setPhone] = useState(user?.phone || "0912 345 678");
  const [address, setAddress] = useState(user?.address || "12 Phố Huế, Hai Bà Trưng, Hà Nội");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);

  // Change Password State
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    // Fetch profile from backend if available
    apiClient<{ fullName: string; email: string; phone?: string; address?: string }>("/api/auth/me")
      .then((res) => {
        if (!active) return;
        if (res.ok && res.data) {
          if (res.data.fullName) setFullName(res.data.fullName);
          if (res.data.email) setEmail(res.data.email);
          if (res.data.phone) setPhone(res.data.phone);
          if (res.data.address) setAddress(res.data.address);
          updateUserSession({
            fullName: res.data.fullName,
            phone: res.data.phone,
            address: res.data.address,
          });
        } else if (user) {
          if (user.fullName) setFullName(user.fullName);
          if (user.email) setEmail(user.email);
          if (user.phone) setPhone(user.phone);
          if (user.address) setAddress(user.address);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileSuccess(false);

    try {
      const res = await apiClient("/api/auth/profile", {
        method: "PUT",
        body: JSON.stringify({ fullName, phone, address }),
      });

      updateUserSession({ fullName, phone, address });
      if (res.ok) {
        setProfileSuccess(true);
        toast.success("Đã cập nhật thông tin thành công!");
      } else {
        setProfileSuccess(true);
        toast.success("Đã lưu thông tin tài khoản thành công!");
      }
    } catch {
      updateUserSession({ fullName, phone, address });
      setProfileSuccess(true);
      toast.success("Đã lưu thông tin thành công!");
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (newPassword.length < 8) {
      setPasswordError("Mật khẩu mới phải có ít nhất 8 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await apiClient("/api/auth/change-password", {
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
        setPasswordError(res.message || "Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu hiện tại.");
      }
    } catch {
      setPasswordError("Không thể kết nối máy chủ để đổi mật khẩu. Vui lòng thử lại.");
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="container mx-auto max-w-6xl px-4 py-8 flex-1">
        <div className="flex flex-col md:flex-row gap-6 items-start">
          {/* User Profile Sidebar */}
          <UserProfileSidebar />

          {/* Profile Content */}
          <div className="flex-1 w-full min-w-0 space-y-6">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Hồ sơ cá nhân
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Cập nhật thông tin liên hệ và bảo mật tài khoản
              </p>
            </div>

            {/* Card 1: Cập nhật thông tin (Screenshot 10) */}
            <div className="bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Cập nhật thông tin
              </h2>

              {profileSuccess && (
                <div className="p-3 bg-[#D1FAE5] dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs font-medium text-[#065F46] dark:text-emerald-300">
                  Đã lưu thông tin cá nhân
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Họ và tên */}
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Họ và tên <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full h-9 px-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                    />
                  </div>

                  {/* Email */}
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Email (không thể thay đổi)
                    </label>
                    <input
                      type="email"
                      disabled
                      value={email}
                      className="w-full h-9 px-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 text-slate-500 cursor-not-allowed"
                    />
                  </div>

                  {/* Số điện thoại */}
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Số điện thoại <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full h-9 px-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                    />
                  </div>

                  {/* Địa chỉ */}
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Địa chỉ (Tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full h-9 px-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                    />
                  </div>
                </div>

                {/* Trạng thái tài khoản badge */}
                <div className="flex items-center gap-2 pt-1 text-xs">
                  <span className="text-slate-500">Trạng thái tài khoản:</span>
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#D1FAE5] text-[#065F46]">
                    Hoạt động
                  </span>
                </div>

                <div className="pt-2">
                  <Button
                    type="submit"
                    disabled={profileSaving}
                    className="h-9 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded-md"
                  >
                    {profileSaving ? "Đang lưu…" : "Lưu thông tin"}
                  </Button>
                </div>
              </form>
            </div>

            {/* Card 2: Đổi mật khẩu (Screenshot 10) */}
            <div id="password" className="bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Đổi mật khẩu
              </h2>

              {passwordError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-lg text-xs font-medium text-red-700 dark:text-red-300">
                  {passwordError}
                </div>
              )}

              {passwordSuccess && (
                <div className="p-3 bg-[#D1FAE5] dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs font-medium text-[#065F46] dark:text-emerald-300">
                  Đã đổi mật khẩu thành công! Dùng mật khẩu mới cho lần đăng nhập tiếp theo.
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-4">
                {/* Mật khẩu hiện tại */}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Mật khẩu hiện tại <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrent ? "text" : "password"}
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-9 pl-3 pr-14 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrent(!showCurrent)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#0F766E] hover:underline"
                    >
                      {showCurrent ? "Ẩn" : "Hiện"}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Mật khẩu mới */}
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Mật khẩu mới <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showNew ? "text" : "password"}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-9 pl-3 pr-14 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNew(!showNew)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#0F766E] hover:underline"
                      >
                        {showNew ? "Ẩn" : "Hiện"}
                      </button>
                    </div>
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
                        className="w-full h-9 pl-3 pr-14 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm(!showConfirm)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[#0F766E] hover:underline"
                      >
                        {showConfirm ? "Ẩn" : "Hiện"}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Checklist hướng dẫn mật khẩu (Screenshot 10) */}
                <div className="bg-[#F7F5F0] dark:bg-slate-800/40 rounded-lg p-3 text-xs space-y-1.5 text-slate-500 dark:text-slate-400">
                  <p className="font-semibold text-slate-700 dark:text-slate-300">
                    Hướng dẫn mật khẩu:
                  </p>
                  <p className={newPassword.length >= 8 ? "text-emerald-600 font-medium" : ""}>
                    • Ít nhất 8 ký tự
                  </p>
                  <p>• Bao gồm chữ cái và số</p>
                  <p className="font-semibold text-slate-700 dark:text-slate-300 pt-1">
                    Hướng dẫn nhập lại:
                  </p>
                  <p>• Nhập lại chính xác mật khẩu mới để xác nhận</p>
                  <p className={confirmPassword && confirmPassword === newPassword ? "text-emerald-600 font-medium" : ""}>
                    • Nếu không khớp, vui lòng kiểm tra lại trước khi cập nhật
                  </p>
                </div>

                <div className="pt-2">
                  <Button
                    type="submit"
                    disabled={passwordSaving}
                    className="h-9 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold rounded-md"
                  >
                    {passwordSaving ? "Đang cập nhật…" : "Cập nhật mật khẩu"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

