"use client";

import React from "react";
import Link from "next/link";
import { AdminSidebar } from "@/components/admin-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAuth } from "@/context/auth-context";
import { Button, buttonVariants } from "@/components/ui/button";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, setDemoUser } = useAuth();
  const isAdmin = user?.role === "ROLE_ADMIN" || user?.role === "ADMIN";

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-border bg-background/80 backdrop-blur-md px-6 flex items-center justify-between">
          <div>
            <h1 className="text-base font-bold text-foreground">Bảng điều khiển Quản trị EzTicket</h1>
            <p className="text-xs text-muted-foreground">Theo dõi thời gian thực hệ thống bán vé</p>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
          </div>
        </header>

        {/* Admin Permission Notice Banner (if not logged in as Admin) */}
        {(!isAuthenticated || !isAdmin) && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-medium">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
              <span>
                Bạn đang xem ở chế độ <strong>Khách thử nghiệm</strong>. Nhấn kích hoạt quyền Admin để chỉnh sửa và quản lý dữ liệu thực tế.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                className="h-7 text-xs bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold gap-1.5 shadow-sm"
                onClick={() => setDemoUser("ROLE_ADMIN")}
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Kích hoạt Admin Demo ngay
              </Button>
              <Link
                href="/login"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 text-xs")}
              >
                Đăng nhập
              </Link>
            </div>
          </div>
        )}

        <main className="flex-1 p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
