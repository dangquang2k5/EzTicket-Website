"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminSidebar } from "@/components/admin-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAuth } from "@/context/auth-context";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const isAdmin = user?.role === "ROLE_ADMIN" || user?.role === "ADMIN";
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isLoading, isAuthenticated, router]);
  if (isLoading || !isAuthenticated) return <p className="p-6">Đang kiểm tra phiên đăng nhập…</p>;
  if (!isAdmin) return <main className="p-6"><p>Bạn không có quyền truy cập trang quản trị.</p><Link href="/">Về trang chủ</Link></main>;
  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-border bg-background/80 backdrop-blur-md px-6 flex items-center justify-between">
          <div>
            <h1 className="text-base font-bold text-foreground">Bảng điều khiển Quản trị EzTicket</h1>
            <p className="text-xs text-muted-foreground">Theo dõi thời gian thực hệ thống bán vé</p>
          </div>
          <ThemeToggle />
        </header>
        <main className="flex-1 p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
