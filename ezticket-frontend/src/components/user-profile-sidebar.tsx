"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { User, Lock, ShoppingBag, Ticket, LogOut, Compass } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function UserProfileSidebar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    toast.info("Đã đăng xuất tài khoản thành công");
    router.push("/");
  };

  const navItems = [
    { label: "Vé điện tử của tôi", href: "/my-tickets", icon: Ticket },
    { label: "Đơn hàng của tôi", href: "/orders", icon: ShoppingBag },
    { label: "Thông tin cá nhân", href: "/profile", icon: User },
    { label: "Đổi mật khẩu", href: "/profile#password", icon: Lock },
  ];

  const userInitials = user?.fullName
    ? user.fullName
        .trim()
        .split(/\s+/)
        .slice(-2)
        .map((w) => w[0]?.toUpperCase())
        .join("")
    : user?.email
      ? user.email.slice(0, 2).toUpperCase()
      : "KH";

  return (
    <aside className="w-full md:w-64 bg-white dark:bg-[#132220] rounded-2xl border border-border p-5 space-y-5 shrink-0 shadow-xs">
      {/* User Header */}
      <div className="flex items-center gap-3 pb-4 border-b border-border/70">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0F766E] to-[#134E4A] text-white font-bold text-sm shadow-xs">
          {userInitials}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
            {user?.fullName || "Khách hàng EzTicket"}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {user?.email || "Chưa đăng nhập"}
          </p>
        </div>
      </div>

      {/* Nav Menu */}
      <nav className="space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all",
                isActive
                  ? "bg-[#0F766E] text-white font-semibold shadow-xs shadow-[#0F766E]/20"
                  : "text-slate-600 dark:text-slate-300 hover:bg-[#F7F5F0] dark:hover:bg-slate-800/60 hover:text-[#0F766E] dark:hover:text-teal-300"
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-amber-300" : "text-slate-400")} />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="pt-3 mt-2 border-t border-border/70 space-y-1">
          <Link
            href="/events"
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#0F766E] dark:text-teal-400 hover:bg-[#E6F4F1]/60 dark:hover:bg-teal-950/40 transition-colors"
          >
            <Compass className="h-4 w-4 shrink-0" />
            <span>Săn thêm vé sự kiện</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors text-left cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </nav>
    </aside>
  );
}
