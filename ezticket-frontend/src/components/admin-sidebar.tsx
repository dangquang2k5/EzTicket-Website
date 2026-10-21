"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import {
  LayoutDashboard,
  Calendar,
  Ticket,
  ShoppingBag,
  QrCode,
  Users,
  Settings,
  ArrowLeft,
  LogOut,
  Shield,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function AdminSidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const menuItems = [
    { label: "Tổng quan", href: "/admin", icon: LayoutDashboard },
    { label: "Quản lý Sự kiện", href: "/admin/events", icon: Calendar, badge: "Scrum 26" },
    { label: "Cấu hình Hạng vé", href: "/admin/tickets", icon: Ticket, badge: "Scrum 26" },
    { label: "Đơn hàng & Vé bán", href: "/admin/orders", icon: ShoppingBag },
    { label: "Soát vé QR Scanner", href: "/admin/scanner", icon: QrCode },
    { label: "Cài đặt cổng bán vé", href: "/admin/settings", icon: Settings },
  ];

  return (
    <aside className="w-64 border-r border-border bg-sidebar text-sidebar-foreground flex flex-col min-h-screen shrink-0">
      {/* Brand Header */}
      <div className="p-5 border-b border-sidebar-border flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Ticket className="h-4 w-4" />
          </div>
          <div>
            <span className="font-bold text-base tracking-tight text-foreground">EzTicket</span>
            <span className="block text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              Admin Portal
            </span>
          </div>
        </Link>
        <Badge className="bg-amber-500 text-slate-950 text-[10px] font-bold">PRO</Badge>
      </div>

      {/* Admin User Info Card */}
      <div className="p-4 mx-3 my-3 rounded-xl border border-sidebar-border bg-sidebar-accent/50 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold">
          <Shield className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-foreground truncate">
            {user?.fullName || "Admin"}
          </p>
          <p className="text-[11px] text-muted-foreground truncate">{user?.email || "admin@ezticket.vn"}</p>
        </div>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 px-3 space-y-1 py-2">
        <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Quản lý nền tảng
        </p>
        {menuItems.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                isActive
                  ? "bg-primary text-primary-foreground font-semibold shadow-sm shadow-primary/20"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </div>
              {item.badge && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Actions */}
      <div className="p-3 border-t border-sidebar-border space-y-1">
        <Link
          href="/"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "w-full justify-start gap-2 text-xs")}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Về trang mua vé Client
        </Link>
        <Button
          variant="ghost"
          size="sm"
          onClick={logout}
          className="w-full justify-start gap-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
        >
          <LogOut className="h-3.5 w-3.5" />
          Đăng xuất quyền Admin
        </Button>
      </div>
    </aside>
  );
}
