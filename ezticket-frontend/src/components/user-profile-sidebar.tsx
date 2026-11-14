"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { User, Lock, ShoppingBag, Ticket } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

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
    { label: "Thông tin cá nhân", href: "/profile", icon: User },
    { label: "Đổi mật khẩu", href: "/profile#password", icon: Lock },
    { label: "Đơn hàng của tôi", href: "/orders", icon: ShoppingBag },
    { label: "Vé của tôi", href: "/my-tickets", icon: Ticket },
  ];

  const userInitials = user?.fullName
    ? user.fullName
        .trim()
        .split(" ")
        .slice(-2)
        .map((w) => w[0]?.toUpperCase())
        .join("")
    : user?.email ? user.email.slice(0, 2).toUpperCase() : "AN";

  return (
    <aside className="w-full md:w-64 bg-white dark:bg-[#132220] rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-6 shrink-0 shadow-xs">
      {/* User Header */}
      <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800/80">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D1FAE5] text-[#065F46] font-bold text-sm">
          {userInitials}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
            {user?.fullName || "Nguyễn Văn An"}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {user?.email || "an.nguyen@email.com"}
          </p>
        </div>
      </div>

      {/* Nav Menu */}
      <nav className="space-y-1">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                isActive
                  ? "bg-[#E6F4F1] dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300 font-semibold"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
              }`}
            >
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors text-left"
          >
            <span>Đăng xuất</span>
          </button>
        </div>
      </nav>
    </aside>
  );
}

