"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Ticket,
  User,
  Shield,
  LogOut,
  Calendar,
  Compass,
  Info,
  Menu,
  X,
  CreditCard,
  Settings,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  const isAdmin = user?.role === "ROLE_ADMIN" || user?.role === "ADMIN";

  const handleLogout = () => {
    logout();
    toast.info("Đã đăng xuất tài khoản thành công");
    router.push("/");
  };

  const navLinks = [
    { label: "Trang chủ", href: "/" },
    { label: "Sự kiện", href: "/#events" },
    { label: "Khám phá", href: "/#explore" },
    { label: "Giới thiệu", href: "/#about" },
  ];

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-border/60 bg-background/85 backdrop-blur-lg transition-colors">
      <div className="container mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        {/* Brand Logo */}
        <Link href="/" className="flex items-center gap-2.5 transition-opacity hover:opacity-90">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/25">
            <Ticket className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-primary via-indigo-500 to-purple-500 bg-clip-text text-transparent">
              EzTicket
            </span>
            <span className="text-[10px] font-medium text-muted-foreground leading-none">
              Đặt vé trực tuyến
            </span>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <div className="hidden md:flex items-center gap-6">
          {navLinks.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.label}
                href={link.href}
                className={`text-sm font-medium transition-colors hover:text-primary ${
                  isActive ? "text-primary font-semibold" : "text-muted-foreground"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        {/* Right Action Items */}
        <div className="flex items-center gap-3">
          <ThemeToggle />

          {/* User Auth Section */}
          {isAuthenticated && user ? (
            <div className="flex items-center gap-2">
              {/* Admin Portal Quick Access */}
              {isAdmin && (
                <Link
                  href="/admin"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "hidden sm:inline-flex border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20"
                  )}
                >
                  <Shield className="h-3.5 w-3.5 mr-1.5" />
                  Quản trị Admin
                </Link>
              )}

              {/* User Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline"
                      className="gap-2 rounded-full pl-2 pr-3 border-border hover:border-primary/50"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                        {user.fullName ? user.fullName.charAt(0).toUpperCase() : "U"}
                      </div>
                      <span className="max-w-[100px] truncate text-xs font-semibold hidden sm:inline-block">
                        {user.fullName || user.email}
                      </span>
                      <ChevronDown className="h-3 w-3 text-muted-foreground" />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end" className="w-56 p-2">
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-semibold text-foreground leading-none">
                        {user.fullName}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                      <div className="pt-1">
                        {isAdmin ? (
                          <Badge className="bg-amber-500 text-slate-950 text-[10px] font-bold">
                            QUẢN TRỊ VIÊN
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">
                            KHÁCH HÀNG
                          </Badge>
                        )}
                      </div>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {isAdmin && (
                    <DropdownMenuItem
                      render={
                        <Link
                          href="/admin"
                          className="cursor-pointer flex items-center gap-2 font-medium text-amber-600 dark:text-amber-400"
                        />
                      }
                    >
                      <Shield className="h-4 w-4" />
                      Trang quản trị (Admin)
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    render={<Link href="/#my-tickets" className="cursor-pointer flex items-center gap-2" />}
                  >
                    <Ticket className="h-4 w-4" />
                    Vé của tôi
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    render={<Link href="/#orders" className="cursor-pointer flex items-center gap-2" />}
                  >
                    <CreditCard className="h-4 w-4" />
                    Lịch sử giao dịch
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleLogout}
                    className="cursor-pointer text-destructive focus:text-destructive flex items-center gap-2"
                  >
                    <LogOut className="h-4 w-4" />
                    Đăng xuất
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Đăng nhập
              </Link>
              <Link href="/register" className={cn(buttonVariants({ size: "sm" }), "shadow-sm shadow-primary/25")}>
                Đăng ký
              </Link>
            </div>
          )}

          {/* Mobile Menu Button */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle mobile menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="border-b border-border bg-background px-4 py-4 md:hidden animate-in slide-in-from-top duration-200">
          <div className="flex flex-col space-y-3">
            {navLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="text-sm font-medium py-1.5 px-2 rounded-md hover:bg-muted"
              >
                {link.label}
              </Link>
            ))}

            <div className="border-t border-border pt-3">
              {isAuthenticated && user ? (
                <div className="space-y-2">
                  <div className="px-2 py-1">
                    <p className="text-xs text-muted-foreground">Đang đăng nhập với:</p>
                    <p className="font-semibold text-sm">{user.fullName || user.email}</p>
                    {isAdmin && (
                      <Badge className="mt-1 bg-amber-500 text-slate-950 text-[10px]">Admin</Badge>
                    )}
                  </div>
                  {isAdmin && (
                    <Link
                      href="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full justify-start gap-2")}
                    >
                      <Shield className="h-4 w-4" /> Bảng quản trị Admin
                    </Link>
                  )}
                  <Button
                    variant="destructive"
                    size="sm"
                    className="w-full justify-start gap-2"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleLogout();
                    }}
                  >
                    <LogOut className="h-4 w-4" /> Đăng xuất
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-center justify-center")}
                  >
                    Đăng nhập
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(buttonVariants({ size: "sm" }), "text-center justify-center")}
                  >
                    Đăng ký
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
