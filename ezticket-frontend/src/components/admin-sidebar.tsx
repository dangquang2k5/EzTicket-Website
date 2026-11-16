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
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function AdminSidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const menuItems = [
    { label: "Tổng quan", href: "/admin", icon: LayoutDashboard },
    { label: "Danh mục", href: "/admin/categories", icon: Layers },
    { label: "Sự kiện", href: "/admin/events", icon: Calendar },
    { label: "Hạng vé", href: "/admin/tickets", icon: Ticket },
    { label: "Đơn hàng", href: "/admin/orders", icon: ShoppingBag },
    { label: "Soát vé (Check-in)", href: "/admin/scan", icon: QrCode },
    { label: "Người dùng", href: "/admin/users", icon: Users },
    { label: "Cài đặt hệ thống", href: "/admin/settings", icon: Settings },
  ];

  return (
    <aside className="w-64 border-r border-[#E2DDD5] bg-white text-slate-800 flex flex-col min-h-screen shrink-0 shadow-sm">
      {/* Brand Header */}
      <div className="p-5 border-b border-[#E2DDD5] flex items-center justify-between">
        <Link href="/admin" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E] text-white shadow-sm font-black text-lg">
            E
          </div>
          <div>
            <span className="font-bold text-base tracking-tight text-slate-900">EzTicket</span>
            <span className="block text-[11px] font-medium text-slate-500">
              Cổng Quản trị viên
            </span>
          </div>
        </Link>
        <span className="bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-[10px] font-bold px-2 py-0.5 rounded-full">
          ADMIN
        </span>
      </div>

      {/* Admin User Info Card */}
      <div className="p-3.5 mx-3.5 my-3.5 rounded-xl border border-[#E2DDD5] bg-[#F7F5F0] flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0F766E] text-white font-bold text-sm shadow-sm">
          {user?.fullName?.slice(0, 2)?.toUpperCase() || "AD"}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-slate-900 truncate">
            {user?.fullName || "Admin EzTicket"}
          </p>
          <p className="text-[11px] text-slate-500 truncate">{user?.email || "admin@ezticket.vn"}</p>
        </div>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 px-3 space-y-1 py-2">
        <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          QUẢN LÝ HỆ THỐNG
        </p>
        {menuItems.map((item) => {
          const isActive =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? "bg-[#0F766E] text-white font-semibold shadow-sm shadow-[#0F766E]/20"
                  : "text-slate-600 hover:bg-[#F7F5F0] hover:text-[#0F766E]"
              }`}
            >
              <Icon className={`h-4 w-4 ${isActive ? "text-white" : "text-slate-500"}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom Actions */}
      <div className="p-3.5 border-t border-[#E2DDD5] space-y-1 bg-white">
        <Link
          href="/"
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "w-full justify-start gap-2 text-xs text-slate-600 hover:text-[#0F766E] hover:bg-[#F7F5F0]")}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Xem trang khách hàng
        </Link>
        <Button
          variant="ghost"
          size="sm"
          onClick={logout}
          className="w-full justify-start gap-2 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          Đăng xuất tài khoản
        </Button>
      </div>
    </aside>
  );
}
