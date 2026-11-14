"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminSidebar } from "@/components/admin-sidebar";
import { useAuth } from "@/context/auth-context";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const isAdmin = user?.role === "ROLE_ADMIN" || user?.role === "ADMIN";

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center">
        <p className="text-sm text-slate-500 font-medium">Đang kiểm tra phiên đăng nhập…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <main className="min-h-screen bg-[#F7F5F0] flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-white p-8 rounded-2xl border border-[#E2DDD5] shadow-sm max-w-md space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto text-xl font-bold">
            !
          </div>
          <h2 className="text-lg font-bold text-slate-900">Không có quyền truy cập</h2>
          <p className="text-sm text-slate-600">
            Tài khoản của bạn không có vai trò Quản trị viên (ROLE_ADMIN) để vào trang này.
          </p>
          <Link
            href="/"
            className="inline-block px-4 py-2 bg-[#0F766E] text-white text-sm font-semibold rounded-lg hover:bg-[#115E59] transition-colors"
          >
            Về trang chủ EzTicket
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F7F5F0] text-slate-900">
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-[#E2DDD5] bg-white px-6 flex items-center justify-between shadow-xs">
          <div>
            <h1 className="text-base font-bold text-slate-900">Hệ thống Quản trị EzTicket</h1>
            <p className="text-xs text-slate-500">Giám sát sự kiện, vé bán và kiểm soát ra vào theo thời gian thực</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-emerald-500"></span>
            <span className="text-xs font-medium text-slate-600">Hệ thống hoạt động bình thường</span>
          </div>
        </header>
        <main className="flex-1 p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
