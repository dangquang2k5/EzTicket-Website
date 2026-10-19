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

  if (!isAuthenticated || !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 text-center shadow-xl space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-bold">Yêu cầu quyền Quản trị viên (Admin)</h2>
          <p className="text-sm text-muted-foreground">
            Trang này dành riêng cho tài khoản quản trị hệ thống EzTicket. Vui lòng đăng nhập với tài khoản Admin để truy cập.
          </p>
          <div className="pt-2 flex flex-col gap-2">
            <Button
              className="w-full gap-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold"
              onClick={() => setDemoUser("ROLE_ADMIN")}
            >
              <ShieldCheck className="h-4 w-4" />
              Kích hoạt phiên Admin Demo ngay
            </Button>
            <Link
              href="/login"
              className={cn(buttonVariants({ variant: "outline" }), "w-full text-center")}
            >
              Đăng nhập bằng tài khoản khác
            </Link>
          </div>
        </div>
      </div>
    );
  }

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
        <main className="flex-1 p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
