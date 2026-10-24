"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Ticket, LogOut, Menu, X, ShieldCheck, ChevronDown, ArrowUpRight } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function Navbar() {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const isAdmin = user?.role === "ADMIN" || user?.role === "ROLE_ADMIN";
  const links = [{ href: "/", label: "Trang chủ" }, { href: "/events", label: "Khám phá sự kiện" }, { href: "/#about", label: "Về EzTicket" }];

  useEffect(() => {
    if (!mobileOpen) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMobileOpen(false); menuButton.current?.focus(); }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [mobileOpen]);

  const signOut = () => {
    logout(); setMobileOpen(false);
    toast.info("Đã đăng xuất tài khoản thành công");
    router.push("/");
  };

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-xl">
      <nav aria-label="Điều hướng chính" className="mx-auto flex h-[76px] w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label="EzTicket - Trang chủ" className="flex shrink-0 items-center gap-2.5">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Ticket className="size-5 -rotate-12" /></span>
          <span className="text-[23px] font-extrabold tracking-[-1px]">Ez<span className="text-primary">Ticket.</span></span>
        </Link>
        <div className="hidden items-center gap-7 lg:flex">
          {links.map(link => <Link key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined}
            className={cn("relative py-7 text-sm font-medium transition hover:text-primary", pathname === link.href ? "text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary" : "text-muted-foreground")}>{link.label}</Link>)}
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          {isLoading ? <span aria-hidden="true" className="hidden h-9 w-24 animate-pulse rounded-full bg-muted sm:block" /> : isAuthenticated && user ? <>
            {isAdmin && <Link href="/admin" className={cn(buttonVariants({ variant: "outline" }), "hidden h-9 gap-1.5 rounded-full px-3 text-xs sm:inline-flex")}><ShieldCheck className="size-3.5" />Quản trị</Link>}
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" aria-label={`Tài khoản ${user.fullName || user.email}`} className="h-10 gap-2 rounded-full pl-1.5 pr-2.5">
                <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{(user.fullName || user.email).charAt(0).toUpperCase()}</span>
                <span className="hidden max-w-28 truncate text-xs font-semibold sm:inline">{user.fullName || user.email}</span><ChevronDown className="size-3.5" />
              </Button>} />
              <DropdownMenuContent align="end" className="w-60 rounded-xl p-2">
                <DropdownMenuLabel className="px-2 py-3"><p className="text-sm font-semibold">{user.fullName || "Tài khoản của bạn"}</p><p className="mt-1 truncate text-xs font-normal text-muted-foreground">{user.email}</p></DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem render={<Link href="/my-tickets" />}><Ticket className="size-4" />Vé của tôi</DropdownMenuItem>
                {isAdmin && <DropdownMenuItem render={<Link href="/admin" />}><ShieldCheck className="size-4" />Trang quản trị</DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut} className="text-destructive"><LogOut className="size-4" />Đăng xuất</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </> : <div className="hidden items-center gap-2 sm:flex"><Link href="/login" className={cn(buttonVariants({ variant: "ghost" }), "h-10 px-4")}>Đăng nhập</Link><Link href="/register" className={cn(buttonVariants(), "h-10 gap-2 rounded-full px-5")}>Đăng ký<ArrowUpRight className="size-3.5" /></Link></div>}
          <Button ref={menuButton} variant="ghost" size="icon" aria-label={mobileOpen ? "Đóng menu" : "Mở menu"} aria-expanded={mobileOpen} aria-controls="public-mobile-navigation" onClick={() => setMobileOpen(!mobileOpen)} className="size-10 lg:hidden">{mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}</Button>
        </div>
      </nav>
      {mobileOpen && <nav id="public-mobile-navigation" aria-label="Điều hướng trên điện thoại" className="border-t border-border bg-card px-4 py-4 lg:hidden">
        <div className="mx-auto flex max-w-7xl flex-col gap-1">
          {links.map(link => <Link key={link.href} href={link.href} onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted">{link.label}</Link>)}
          {isAuthenticated ? <>
            <Link href="/my-tickets" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-3 text-sm font-medium hover:bg-muted">Vé của tôi</Link>
            {isAdmin && <Link href="/admin" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-3 text-sm font-medium text-primary hover:bg-muted">Trang quản trị</Link>}
            <button type="button" onClick={signOut} className="mt-2 flex items-center gap-2 border-t border-border px-3 py-3 text-sm text-destructive"><LogOut className="size-4" />Đăng xuất</button>
          </> : <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-4"><Link href="/login" onClick={() => setMobileOpen(false)} className={cn(buttonVariants({ variant: "outline" }), "h-11 rounded-full")}>Đăng nhập</Link><Link href="/register" onClick={() => setMobileOpen(false)} className={cn(buttonVariants(), "h-11 rounded-full")}>Đăng ký tài khoản</Link></div>}
        </div>
      </nav>}
    </header>
  );
}
