"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/custom-select";
import { ThemeToggle } from "@/components/theme-toggle";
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
  MapPin,
  Compass,
  Home,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

function NavbarInner() {
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const urlQuery = searchParams?.get("q") || "";
  const urlCity = searchParams?.get("city") || "ALL";
  const [keyword, setKeyword] = useState(urlQuery);
  const [selectedCity, setSelectedCity] = useState(urlCity);
  const [prevUrlKey, setPrevUrlKey] = useState(`${urlQuery}::${urlCity}`);

  const currentUrlKey = `${urlQuery}::${urlCity}`;
  if (currentUrlKey !== prevUrlKey) {
    setPrevUrlKey(currentUrlKey);
    setKeyword(urlQuery);
    setSelectedCity(urlCity);
  }

  const isAdmin = user?.role === "ROLE_ADMIN" || user?.role === "ADMIN";

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
    toast.info("Đã đăng xuất tài khoản thành công");
    router.push("/");
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set("q", keyword.trim());
    if (selectedCity && selectedCity !== "ALL") params.set("city", selectedCity);
    const qs = params.toString();
    setMobileMenuOpen(false);
    router.push(qs ? `/events?${qs}` : "/events");
  };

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
    <header className="sticky top-0 z-50 w-full border-b border-border/80 bg-white/95 dark:bg-[#132220]/95 backdrop-blur-md transition-colors">
      <div className="container mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand Logo & Primary Links */}
        <div className="flex items-center gap-6 shrink-0">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0F766E] to-[#134E4A] text-white shadow-sm shadow-[#0F766E]/25 transition-transform group-hover:scale-105">
              <Ticket className="h-4.5 w-4.5 -rotate-12 text-amber-300" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                Ez<span className="text-[#0F766E] dark:text-teal-400">Ticket</span>
                <span className="text-amber-500">.</span>
              </span>
              <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 hidden sm:block">
                Vé sự kiện trực tuyến
              </span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            <Link
              href="/"
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                pathname === "/"
                  ? "bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300"
                  : "text-slate-600 dark:text-slate-300 hover:text-[#0F766E] hover:bg-slate-100/70 dark:hover:bg-slate-800/50"
              )}
            >
              Trang chủ
            </Link>
            <Link
              href="/events"
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors",
                pathname === "/events" || pathname.startsWith("/events/")
                  ? "bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300"
                  : "text-slate-600 dark:text-slate-300 hover:text-[#0F766E] hover:bg-slate-100/70 dark:hover:bg-slate-800/50"
              )}
            >
              Khám phá sự kiện
            </Link>
          </nav>
        </div>

        {/* Search & City Filter Bar */}
        <form
          onSubmit={handleSearchSubmit}
          className="hidden md:flex items-center flex-1 max-w-md mx-2 rounded-xl border border-border bg-[#F7F5F0]/80 dark:bg-[#0B1615]/80 p-1 focus-within:border-[#0F766E] focus-within:ring-2 focus-within:ring-[#0F766E]/15 transition-all"
        >
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm sự kiện, nghệ sĩ, địa điểm..."
              className="w-full h-7 pl-8 pr-2 text-xs bg-transparent border-0 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <div className="h-4 w-px bg-border mx-1" />

          <CustomSelect
            value={selectedCity}
            onChange={(val) => {
              setSelectedCity(val);
              const params = new URLSearchParams();
              if (keyword.trim()) params.set("q", keyword.trim());
              if (val !== "ALL") params.set("city", val);
              const qs = params.toString();
              router.push(qs ? `/events?${qs}` : "/events");
            }}
            ariaLabel="Chọn thành phố"
            align="right"
            icon={<MapPin className="h-3 w-3" />}
            options={[
              { value: "ALL", label: "Toàn quốc" },
              { value: "Hà Nội", label: "Hà Nội" },
              { value: "TP. Hồ Chí Minh", label: "TP. Hồ Chí Minh" },
              { value: "Đà Nẵng", label: "Đà Nẵng" },
              { value: "Cần Thơ", label: "Cần Thơ" },
            ]}
            triggerClassName="h-7 bg-transparent dark:bg-transparent border-0 rounded-lg px-2.5 py-1 text-xs min-w-[120px] hover:bg-white dark:hover:bg-[#132220]"
          />
        </form>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />

          {isAuthenticated && user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/my-tickets"
                className={cn(
                  "hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold border transition-all",
                  pathname === "/my-tickets"
                    ? "bg-[#0F766E] text-white border-[#0F766E] shadow-xs"
                    : "bg-[#E6F4F1]/70 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300 border-teal-200/80 dark:border-teal-800/60 hover:bg-[#E6F4F1] dark:hover:bg-teal-950/70"
                )}
              >
                <Ticket className="h-3.5 w-3.5" />
                <span>Vé của tôi</span>
              </Link>

              {isAdmin && (
                <Link
                  href="/admin"
                  className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 transition-colors"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>Quản trị</span>
                </Link>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      className="gap-2 h-9 pl-1.5 pr-2.5 rounded-full border border-border/80 bg-white dark:bg-[#0B1615] hover:bg-slate-50 dark:hover:bg-slate-800/80"
                    >
                      <div className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-[#0F766E] text-white text-[11px] font-bold">
                        {userInitials}
                      </div>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 hidden sm:inline-block max-w-[120px] truncate">
                        {user.fullName || user.email}
                      </span>
                      <ChevronDown className="h-3.5 w-3.5 text-slate-400 hidden sm:block" />
                    </Button>
                  }
                />
                <DropdownMenuContent
                  align="end"
                  className="w-60 p-1.5 bg-white dark:bg-[#132220] border border-border shadow-xl rounded-xl"
                >
                  <DropdownMenuLabel className="font-normal px-3 py-2.5 bg-[#F7F5F0]/70 dark:bg-[#0B1615]/60 rounded-lg mb-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                      {user.fullName || "Khách hàng EzTicket"}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {user.email}
                    </p>
                  </DropdownMenuLabel>

                  <DropdownMenuItem
                    render={
                      <Link
                        href="/my-tickets"
                        className="cursor-pointer flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200"
                      >
                        <Ticket className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
                        <span>Vé điện tử của tôi</span>
                      </Link>
                    }
                  />
                  <DropdownMenuItem
                    render={
                      <Link
                        href="/orders"
                        className="cursor-pointer flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200"
                      >
                        <ShoppingBag className="h-3.5 w-3.5 text-slate-500" />
                        <span>Đơn hàng của tôi</span>
                      </Link>
                    }
                  />
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    render={
                      <Link
                        href="/profile"
                        className="cursor-pointer flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200"
                      >
                        <User className="h-3.5 w-3.5 text-slate-500" />
                        <span>Thông tin cá nhân</span>
                      </Link>
                    }
                  />
                  <DropdownMenuItem
                    render={
                      <Link
                        href="/profile#password"
                        className="cursor-pointer flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200"
                      >
                        <Lock className="h-3.5 w-3.5 text-slate-500" />
                        <span>Đổi mật khẩu</span>
                      </Link>
                    }
                  />
                  {isAdmin && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        render={
                          <Link
                            href="/admin"
                            className="cursor-pointer flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-400"
                          >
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
                    className="cursor-pointer flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/30"
                  >
                    <LogOut className="h-3.5 w-3.5 text-red-500" />
                    <span>Đăng xuất</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                href="/login"
                className="h-9 px-3.5 inline-flex items-center justify-center text-xs font-semibold border border-border bg-white dark:bg-[#0B1615] text-slate-800 dark:text-slate-200 rounded-xl hover:border-[#0F766E]/50 hover:text-[#0F766E] dark:hover:text-teal-400 transition-colors"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="h-9 px-4 inline-flex items-center justify-center text-xs font-semibold bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl shadow-xs shadow-[#0F766E]/20 transition-colors"
              >
                Đăng ký
              </Link>
            </div>
          )}

          {/* Mobile & Tablet Portrait hamburger (matches hidden lg:flex desktop nav) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden p-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Menu Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-border bg-white dark:bg-[#132220] px-4 py-4 space-y-4 shadow-lg max-h-[calc(100dvh-4rem)] overflow-y-auto">
          <form onSubmit={handleSearchSubmit} className="space-y-2 md:hidden">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Tìm sự kiện, nghệ sĩ, địa điểm..."
                className="w-full h-11 pl-9 pr-3 text-base sm:text-xs bg-[#F7F5F0] dark:bg-[#0B1615] border border-border rounded-xl focus:outline-none focus:border-[#0F766E]"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                aria-label="Chọn thành phố trên di động"
                className="flex-1 h-11 px-3 text-base sm:text-xs bg-[#F7F5F0] dark:bg-[#0B1615] border border-border rounded-xl"
              >
                <option value="ALL">Toàn quốc</option>
                <option value="Hà Nội">Hà Nội</option>
                <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
                <option value="Đà Nẵng">Đà Nẵng</option>
                <option value="Cần Thơ">Cần Thơ</option>
              </select>
              <Button type="submit" size="sm" className="h-11 px-5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold">
                Tìm kiếm
              </Button>
            </div>
          </form>

          <div className="pt-2 md:pt-0 md:border-t-0 border-t border-border flex flex-col space-y-1 text-sm sm:text-xs">
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2.5 min-h-11 rounded-xl font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#F7F5F0] dark:hover:bg-slate-800/60"
            >
              <Home className="h-4 w-4 text-[#0F766E]" />
              <span>Trang chủ</span>
            </Link>
            <Link
              href="/events"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2.5 min-h-11 rounded-xl font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#F7F5F0] dark:hover:bg-slate-800/60"
            >
              <Compass className="h-4 w-4 text-[#0F766E]" />
              <span>Khám phá sự kiện</span>
            </Link>

            {isAuthenticated ? (
              <>
                <Link
                  href="/my-tickets"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 min-h-11 rounded-xl font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#F7F5F0] dark:hover:bg-slate-800/60"
                >
                  <Ticket className="h-4 w-4 text-[#0F766E]" />
                  <span>Vé của tôi</span>
                </Link>
                <Link
                  href="/orders"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 min-h-11 rounded-xl font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#F7F5F0] dark:hover:bg-slate-800/60"
                >
                  <ShoppingBag className="h-4 w-4 text-[#0F766E]" />
                  <span>Đơn hàng của tôi</span>
                </Link>
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 min-h-11 rounded-xl font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#F7F5F0] dark:hover:bg-slate-800/60"
                >
                  <User className="h-4 w-4 text-[#0F766E]" />
                  <span>Hồ sơ cá nhân</span>
                </Link>
                {isAdmin && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 min-h-11 rounded-xl font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  >
                    <Shield className="h-4 w-4" />
                    <span>Quản trị hệ thống</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-2.5 px-3 py-2.5 min-h-11 rounded-xl font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-left"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Đăng xuất</span>
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-11 inline-flex items-center justify-center rounded-xl border border-border font-semibold text-slate-800 dark:text-slate-200"
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-11 inline-flex items-center justify-center rounded-xl bg-[#0F766E] text-white font-semibold"
                >
                  Đăng ký
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export function Navbar() {
  return (
    <React.Suspense
      fallback={
        <header className="sticky top-0 z-50 w-full border-b border-border bg-white dark:bg-[#132220] h-16" />
      }
    >
      <NavbarInner />
    </React.Suspense>
  );
}
