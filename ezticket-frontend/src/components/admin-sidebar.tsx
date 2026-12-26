"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import {
  LayoutDashboard,
  Layers,
  Calendar,
  Ticket,
  ShoppingBag,
  QrCode,
  Users,
  Settings,
  ArrowLeft,
  LogOut,
  X,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AdminSidebarProps {
  mobileOpen?: boolean;
  onClose?: () => void;
}

export function AdminSidebar({ mobileOpen = false, onClose }: AdminSidebarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const sections = [
    {
      title: "VẬN HÀNH SỰ KIỆN",
      items: [
        { label: "Tổng quan", href: "/admin", icon: LayoutDashboard },
        { label: "Danh mục", href: "/admin/categories", icon: Layers },
        { label: "Sự kiện", href: "/admin/events", icon: Calendar },
        { label: "Hạng vé & Kho", href: "/admin/tickets", icon: Ticket },
      ],
    },
    {
      title: "GIAO DỊCH & SOÁT VÉ",
      items: [
        { label: "Khách tham dự", href: "/admin/attendees", icon: Users },
        { label: "Đơn hàng", href: "/admin/orders", icon: ShoppingBag },
        { label: "Soát vé (Check-in)", href: "/admin/scan", icon: QrCode },
      ],
    },
    {
      title: "HỆ THỐNG",
      items: [
        { label: "Người dùng", href: "/admin/users", icon: Users },
        { label: "Cài đặt cổng vé", href: "/admin/settings", icon: Settings },
      ],
    },
  ];

  return (
    <>
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/55 backdrop-blur-xs"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={cn(
          "w-64 border-r border-border bg-card text-card-foreground flex-col shrink-0 shadow-xs",
          mobileOpen
            ? "fixed inset-y-0 left-0 z-50 h-screen flex lg:sticky lg:top-0 lg:z-auto"
            : "hidden lg:flex lg:sticky lg:top-0 lg:h-screen"
        )}
      >
        {/* Brand Header */}
        <div className="p-4 border-b border-border flex items-center justify-between gap-2">
          <Link href="/admin" onClick={onClose} className="flex items-center gap-2 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0F766E] to-[#134E4A] text-white shadow-xs">
              <Ticket className="h-4.5 w-4.5 -rotate-12 text-amber-300" />
            </div>
            <div className="min-w-0">
              <span className="font-extrabold text-base tracking-tight text-foreground">
                Ez<span className="text-[#0F766E] dark:text-teal-400">Ticket</span>
              </span>
              <span className="block text-[10px] font-semibold text-muted-foreground whitespace-nowrap">
                Cổng Quản trị Bán vé
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-1 shrink-0">
            <span className="bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-[10px] font-bold px-2 py-0.5 rounded-full">
              ADMIN
            </span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng menu"
                className="lg:hidden p-1.5 rounded-lg text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Admin User Info Card */}
        <div className="p-3 mx-3.5 my-3 rounded-xl border border-border bg-background/80 flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F766E] text-white font-bold text-xs shadow-2xs">
            {user?.fullName?.slice(0, 2)?.toUpperCase() || "AD"}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-foreground truncate">
              {user?.fullName || "Admin EzTicket"}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {user?.email || "admin@ezticket.vn"}
            </p>
          </div>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 px-3 space-y-4 py-2 overflow-y-auto">
          {sections.map((section) => (
            <div key={section.title} className="space-y-1">
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {section.title}
              </p>
              {section.items.map((item) => {
                const isActive =
                  item.href === "/admin"
                    ? pathname === "/admin"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={cn(
                      "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all",
                      isActive
                        ? "bg-[#0F766E] text-white shadow-xs shadow-[#0F766E]/20"
                        : "text-muted-foreground hover:bg-background hover:text-[#0F766E] dark:hover:text-teal-400"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        isActive ? "text-amber-300" : "text-muted-foreground"
                      )}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Actions */}
        <div className="p-3.5 border-t border-border space-y-1 bg-card">
          <Link
            href="/"
            onClick={onClose}
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "w-full justify-start gap-2 text-xs text-muted-foreground hover:text-[#0F766E] rounded-xl"
            )}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Trang bán vé khách hàng
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            className="w-full justify-start gap-2 text-xs text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất tài khoản
          </Button>
        </div>
      </aside>
    </>
  );
}
