"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminSidebar } from "@/components/admin-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAuth } from "@/context/auth-context";
import { Menu, QrCode, ShieldAlert } from "lucide-react";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const isAdmin = user?.role === "ROLE_ADMIN" || user?.role === "ADMIN";

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-muted-foreground font-medium">Đang kiểm tra phiên đăng nhập…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <main className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-card p-8 rounded-3xl border border-border shadow-md max-w-md space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-extrabold text-foreground">Không có quyền truy cập</h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Tài khoản hiện tại không có vai trò Quản trị viên (ROLE_ADMIN) để truy cập trung tâm vận hành vé.
          </p>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 bg-[#0F766E] text-white text-xs font-bold rounded-xl hover:bg-[#115E59] transition-colors"
          >
            Về trang chủ EzTicket
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <AdminSidebar
        mobileOpen={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b border-border bg-card/95 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Mở menu quản trị"
              className="lg:hidden p-2 rounded-xl border border-border text-foreground hover:bg-muted cursor-pointer"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-foreground truncate">
                <span className="sm:hidden">Quản trị EzTicket</span>
                <span className="hidden sm:inline">Trung tâm Vận hành &amp; Quản trị Vé EzTicket</span>
              </h1>
              <p className="text-[11px] text-muted-foreground hidden sm:block truncate">
                Quản lý lịch diễn, hạn mức phát hành vé, đối soát đơn hàng và soát vé QR tại cổng
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <Link
              href="/admin/scan"
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 text-xs font-bold border border-teal-200/80 dark:border-teal-800/60 hover:bg-[#0F766E] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <QrCode className="h-3.5 w-3.5 shrink-0" />
              <span>Soát vé</span>
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
