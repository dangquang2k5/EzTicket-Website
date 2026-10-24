"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, ChevronRight, LoaderCircle, Menu, ShieldCheck } from "lucide-react";
import { AdminSidebar, adminNavigation } from "@/components/admin-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAuth } from "@/context/auth-context";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = user?.role === "ROLE_ADMIN" || user?.role === "ADMIN";
  useEffect(() => { if (!isLoading && !isAuthenticated) router.replace("/login?next=" + encodeURIComponent(pathname)); }, [isLoading, isAuthenticated, router, pathname]);
  if (isLoading || !isAuthenticated) return <main className="flex min-h-dvh items-center justify-center gap-3 bg-background text-sm text-muted-foreground"><LoaderCircle className="size-5 animate-spin text-primary" />Đang kiểm tra phiên đăng nhập…</main>;
  if (!isAdmin) return <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center"><ShieldCheck className="size-10 text-primary" /><h1 className="text-xl font-semibold">Khu vực dành cho quản trị viên</h1><p className="text-sm text-muted-foreground">Bạn không có quyền truy cập trang quản trị.</p><Link href="/" className="font-medium text-primary underline underline-offset-4">Về trang chủ</Link></main>;
  const label = adminNavigation.find(item => item.href === pathname)?.label ?? "Quản lý";
  return <div className="min-h-dvh bg-background text-foreground"><a href="#admin-main" className="sr-only z-100 rounded bg-primary p-3 text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Đến nội dung chính</a><div className="fixed inset-y-0 left-0 z-30 hidden overflow-y-auto lg:block"><AdminSidebar /></div><div className="min-w-0 lg:pl-64">
    <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between gap-3 border-b border-border/70 bg-background/95 px-4 backdrop-blur-sm sm:px-8"><div className="flex min-w-0 items-center gap-3"><Dialog open={menuOpen} onOpenChange={setMenuOpen}><DialogTrigger render={<Button aria-label="Mở menu quản trị" variant="outline" size="icon" className="size-10 rounded-xl lg:hidden" />}><Menu className="size-5" /></DialogTrigger><DialogContent className="left-0! top-0! h-dvh max-w-64! translate-x-0! translate-y-0! gap-0 overflow-y-auto rounded-none! p-0!" showCloseButton><DialogTitle className="sr-only">Menu quản trị EzTicket</DialogTitle><AdminSidebar onNavigate={() => setMenuOpen(false)} /></DialogContent></Dialog><div className="flex min-w-0 items-center gap-2 text-xs"><span className="hidden text-muted-foreground sm:inline">Không gian quản trị</span><ChevronRight className="hidden size-3 text-muted-foreground/50 sm:block" /><span className="truncate font-medium">{label}</span></div></div><div className="flex shrink-0 items-center gap-3"><Link href="/events" className="hidden items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-primary sm:inline-flex">Trang sự kiện<ArrowUpRight className="size-3.5" /></Link><span className="hidden h-5 w-px bg-border sm:block" /><ThemeToggle /></div></header>
    <main id="admin-main" className="mx-auto max-w-[1600px] p-4 pb-10 sm:p-8 sm:pb-12">{children}</main><footer className="flex flex-wrap justify-between gap-2 border-t border-border/60 px-5 py-4 text-[10px] text-muted-foreground sm:px-8"><span>EzTicket · Không gian quản trị sự kiện</span><span>Thời gian hiển thị theo Việt Nam · GMT+7</span></footer>
  </div></div>;
}
