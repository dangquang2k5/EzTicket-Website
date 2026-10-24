"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, CalendarDays, ChevronRight, LayoutDashboard, LogOut, QrCode, Settings2, ShoppingBag, Ticket, Users } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { Button } from "@/components/ui/button";

export const adminNavigation = [
  { label: "Tổng quan", href: "/admin", icon: LayoutDashboard },
  { label: "Sự kiện", href: "/admin/events", icon: CalendarDays },
  { label: "Hạng vé & tồn kho", href: "/admin/tickets", icon: Ticket },
  { label: "Đơn hàng", href: "/admin/orders", icon: ShoppingBag },
  { label: "Khách tham dự", href: "/admin/attendees", icon: Users },
  { label: "Soát vé QR", href: "/admin/scan", icon: QrCode },
  { label: "Cài đặt", href: "/admin/settings", icon: Settings2 },
];

export function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  return <aside className="flex h-full min-h-dvh w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
    <Link href="/admin" className="flex h-20 items-center gap-3 px-6" onClick={onNavigate}>
      <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Ticket className="size-5 -rotate-12" /></span>
      <span><span className="block text-xl font-extrabold tracking-tight">EzTicket<span className="text-primary">.</span></span><span className="text-[10px] font-medium uppercase tracking-[.17em] text-muted-foreground">Quản trị sự kiện</span></span>
    </Link>
    <div className="mx-5 mb-7 mt-3 flex items-center gap-3 rounded-xl border border-sidebar-border bg-card/70 p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">{(user?.fullName || user?.email || "A").charAt(0).toUpperCase()}</span>
      <span className="min-w-0"><span className="block truncate text-xs font-semibold">{user?.fullName || "Quản trị viên"}</span><span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{user?.email}</span></span>
    </div>
    <nav aria-label="Điều hướng quản trị" className="flex-1 space-y-1 px-3">
      <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[.16em] text-muted-foreground">Quản lý không gian</p>
      {adminNavigation.map(item => {
        const active = pathname === item.href;
        return <Link key={item.href} href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
          className={`group flex min-h-11 items-center gap-3 rounded-xl px-3 text-[13px] transition-colors ${active ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"}`}>
          <item.icon className="size-[18px]" /><span className={active ? "font-semibold" : "font-medium"}>{item.label}</span>{active && <ChevronRight className="ml-auto size-3.5 opacity-70" />}
        </Link>;
      })}
    </nav>
    <div className="m-5 mt-8 rounded-xl bg-primary/7 p-4"><span className="mb-2 flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary"><QrCode className="size-4" /></span><p className="text-xs font-semibold">Sẵn sàng đón khách?</p><p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">Chọn đúng suất diễn trước khi bắt đầu soát vé.</p><Link href="/admin/scan" onClick={onNavigate} className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-primary">Mở máy quét<ChevronRight className="size-3" /></Link></div>
    <div className="space-y-1 border-t border-sidebar-border px-3 py-4"><Link href="/" onClick={onNavigate} className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-xs text-muted-foreground hover:bg-sidebar-accent"><ArrowLeft className="size-4" />Về trang đặt vé</Link><Button variant="ghost" onClick={() => { logout(); onNavigate?.(); }} className="h-10 w-full justify-start gap-3 px-3 text-xs text-muted-foreground hover:text-destructive"><LogOut className="size-4" />Đăng xuất</Button></div>
  </aside>;
}
