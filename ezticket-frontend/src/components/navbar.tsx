"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/custom-select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Search,
  Menu,
  X,
  User,
  Ticket,
  Lock,
  ShoppingBag,
  Shield,
  LogOut,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

function NavbarInner() {
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [keyword, setKeyword] = useState(searchParams?.get("q") || "");
  const [selectedCity, setSelectedCity] = useState(searchParams?.get("city") || "ALL");

  const isAdmin = user?.role === "ROLE_ADMIN" || user?.role === "ADMIN";

  const handleLogout = () => {
    logout();
    toast.info("Đã đăng xuất tài khoản thành công");
    router.push("/");
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set("q", keyword.trim());
    if (selectedCity && selectedCity !== "ALL") params.set("city", selectedCity);
    router.push(`/events?${params.toString()}`);
  };

  const userInitials = user?.fullName
    ? user.fullName
        .trim()
        .split(" ")
        .slice(-2)
        .map((w) => w[0]?.toUpperCase())
        .join("")
    : user?.email ? user.email.slice(0, 2).toUpperCase() : "U";

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/80 bg-white dark:bg-[#132220] transition-colors">
      <div className="container mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Brand Logo & Explore Link */}
        <div className="flex items-center gap-6 shrink-0">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0F766E] text-white font-bold text-lg shadow-sm transition-transform group-hover:scale-105">
              E
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              EzTicket
            </span>
          </Link>

          <Link
            href="/events"
            className={cn(
              "text-sm font-medium transition-colors hover:text-[#0F766E]",
              pathname === "/events" ? "text-[#0F766E] font-semibold" : "text-slate-600 dark:text-slate-300"
            )}
          >
            Khám phá sự kiện
          </Link>
        </div>

        {/* Search & City Filter Bar (UI Screenshot Match) */}
        <form
          onSubmit={handleSearchSubmit}
          className="hidden md:flex items-center gap-2 flex-1 max-w-md mx-4"
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm kiếm sự kiện, địa điểm..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-[#EFECE6] dark:bg-slate-800/80 border-0 rounded-xl placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-[#0F766E]"
            />
          </div>

          <CustomSelect
            value={selectedCity}
            onChange={(val) => {
              setSelectedCity(val);
              const params = new URLSearchParams();
              if (keyword.trim()) params.set("q", keyword.trim());
              if (val !== "ALL") params.set("city", val);
              router.push(`/events?${params.toString()}`);
            }}
            ariaLabel="Chọn thành phố"
            align="right"
            options={[
              { value: "ALL", label: "Thành phố: Tất cả" },
              { value: "Hà Nội", label: "Hà Nội" },
              { value: "TP. Hồ Chí Minh", label: "TP. Hồ Chí Minh" },
              { value: "Đà Nẵng", label: "Đà Nẵng" },
            ]}
            triggerClassName="h-9 bg-[#EFECE6] dark:bg-slate-800/80 border-0 rounded-xl min-w-[150px]"
          />
        </form>

        {/* Right Action: Auth Buttons or User Profile */}
        <div className="flex items-center gap-3 shrink-0">
          {isAuthenticated && user ? (
            <div className="flex items-center gap-3">
              <Link
                href="/my-tickets"
                className="hidden sm:inline-flex text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-[#0F766E] transition-colors"
              >
                Vé của tôi
              </Link>

              {isAdmin && (
                <Link
                  href="/admin"
                  className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/20"
                >
                  <Shield className="h-3 w-3" />
                  Quản trị
                </Link>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      className="gap-2 h-9 px-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#D1FAE5] text-[#065F46] text-xs font-bold">
                        {userInitials || "AN"}
                      </div>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 hidden sm:inline-block">
                        {user.fullName || user.email}
                      </span>
                    </Button>
                  }
                />
                <DropdownMenuContent align="end" className="w-56 p-1.5 bg-white dark:bg-[#132220] border border-border shadow-lg rounded-lg">
                  <DropdownMenuLabel className="font-normal px-2.5 py-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                      {user.fullName || "Khách hàng"}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {user.email}
                    </p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    render={
                      <Link href="/profile" className="cursor-pointer flex items-center gap-2 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200">
                        <User className="h-3.5 w-3.5 text-slate-500" />
                        <span>Thông tin cá nhân</span>
                      </Link>
                    }
                  />
                  <DropdownMenuItem
                    render={
                      <Link href="/profile#password" className="cursor-pointer flex items-center gap-2 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200">
                        <Lock className="h-3.5 w-3.5 text-slate-500" />
                        <span>Đổi mật khẩu</span>
                      </Link>
                    }
                  />
                  <DropdownMenuItem
                    render={
                      <Link href="/orders" className="cursor-pointer flex items-center gap-2 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200">
                        <ShoppingBag className="h-3.5 w-3.5 text-slate-500" />
                        <span>Đơn hàng của tôi</span>
                      </Link>
                    }
                  />
                  <DropdownMenuItem
                    render={
                      <Link href="/my-tickets" className="cursor-pointer flex items-center gap-2 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200">
                        <Ticket className="h-3.5 w-3.5 text-slate-500" />
                        <span>Vé của tôi</span>
                      </Link>
                    }
                  />
                  {isAdmin && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        render={
                          <Link href="/admin" className="cursor-pointer flex items-center gap-2 px-2.5 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                            <Shield className="h-3.5 w-3.5 text-amber-600" />
                            <span>Quản trị hệ thống</span>
                          </Link>
                        }
                      />
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleLogout}
                    className="cursor-pointer flex items-center gap-2 px-2.5 py-1.5 text-xs text-red-600 dark:text-red-400 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/30"
                  >
                    <LogOut className="h-3.5 w-3.5 text-red-500" />
                    <span>Đăng xuất</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="h-9 px-3.5 inline-flex items-center justify-center text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="h-9 px-3.5 inline-flex items-center justify-center text-xs font-medium bg-[#0F766E] hover:bg-[#115E59] text-white rounded-md shadow-sm transition-colors"
              >
                Đăng ký
              </Link>
            </div>
          )}

          {/* Mobile hamburger */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 rounded-md"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-border bg-white dark:bg-[#132220] px-4 py-4 space-y-3">
          <form onSubmit={handleSearchSubmit} className="space-y-2">
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm kiếm sự kiện, địa điểm..."
              className="w-full h-9 px-3 text-xs bg-[#EFECE6] dark:bg-slate-800 border-0 rounded-md"
            />
            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-[#EFECE6] dark:bg-slate-800 border-0 rounded-md"
            >
              <option value="ALL">Thành phố: Tất cả</option>
              <option value="Hà Nội">Hà Nội</option>
              <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
              <option value="Đà Nẵng">Đà Nẵng</option>
            </select>
            <Button type="submit" size="sm" className="w-full bg-[#0F766E] hover:bg-[#115E59] text-white">
              Tìm kiếm
            </Button>
          </form>

          <div className="pt-2 border-t border-border flex flex-col space-y-2 text-xs">
            <Link
              href="/events"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1.5 font-medium text-slate-800 dark:text-slate-200"
            >
              Khám phá sự kiện
            </Link>
            {isAuthenticated && (
              <>
                <Link
                  href="/my-tickets"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5 font-medium text-slate-800 dark:text-slate-200"
                >
                  Vé của tôi
                </Link>
                <Link
                  href="/orders"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5 font-medium text-slate-800 dark:text-slate-200"
                >
                  Đơn hàng của tôi
                </Link>
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5 font-medium text-slate-800 dark:text-slate-200"
                >
                  Hồ sơ cá nhân
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export function Navbar() {
  return (
    <React.Suspense fallback={<header className="sticky top-0 z-50 w-full border-b border-[#E2DDD5] bg-white h-16" />}>
      <NavbarInner />
    </React.Suspense>
  );
}
