"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Clock3, Globe2, Laptop, LockKeyhole, Moon, ShieldCheck, Sun } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { AdminCard, AdminHeading } from "@/components/admin/admin-ui";

const subscribe = () => () => {};
export default function AdminSettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return <div className="max-w-5xl space-y-7"><AdminHeading eyebrow="Cá nhân hóa không gian" title="Làm việc theo cách của bạn." description="Tùy chỉnh giao diện và xem các thông tin vận hành của hệ thống." />
    <AdminCard className="p-5 sm:p-7"><div className="mb-6"><h2 className="text-sm font-semibold">Giao diện hiển thị</h2><p className="mt-1 text-xs text-muted-foreground">Lựa chọn được lưu trên trình duyệt của bạn.</p></div><div className="grid gap-3 sm:grid-cols-3">{[{ id: "light", label: "Sáng", icon: Sun, color: "bg-[#f5f8f6] text-[#172d29]" }, { id: "dark", label: "Tối", icon: Moon, color: "bg-[#13231e] text-[#d7eee1]" }, { id: "system", label: "Theo thiết bị", icon: Laptop, color: "bg-muted text-foreground" }].map(item => <button key={item.id} type="button" aria-pressed={mounted && theme === item.id} onClick={() => setTheme(item.id)} className={`overflow-hidden rounded-xl border p-3 text-left transition hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-primary ${mounted && theme === item.id ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border"}`}><div className={`mb-3 flex h-24 items-center justify-center rounded-lg ${item.color}`}><item.icon className="size-7" /></div><span className="text-xs font-semibold">{item.label}</span></button>)}</div></AdminCard>
    <div className="grid gap-5 md:grid-cols-2"><AdminCard className="p-5 sm:p-7"><h2 className="mb-5 text-sm font-semibold">Tài khoản quản trị</h2><dl className="space-y-4 text-sm"><div><dt className="text-xs text-muted-foreground">Họ tên</dt><dd className="mt-1 font-medium">{user?.fullName || "Quản trị viên"}</dd></div><div><dt className="text-xs text-muted-foreground">Email</dt><dd className="mt-1 break-all font-medium">{user?.email}</dd></div><div className="flex items-center gap-2 rounded-xl bg-primary/7 p-3 text-xs text-primary"><ShieldCheck className="size-4" />Quyền quản trị nền tảng</div></dl></AdminCard><AdminCard className="p-5 sm:p-7"><h2 className="mb-5 text-sm font-semibold">Thông tin vận hành</h2><div className="space-y-5">{[{ icon: Clock3, title: "Giữ chỗ có thời hạn", detail: "Mỗi đơn có đồng hồ hết hạn riêng, hiển thị tại trang đặt vé." }, { icon: LockKeyhole, title: "Thanh toán được xác thực", detail: "Vé chỉ được phát hành khi thanh toán thành công hoặc xác nhận đơn miễn phí." }, { icon: Globe2, title: "Múi giờ Việt Nam", detail: "Lịch diễn và báo cáo hiển thị theo GMT+7." }].map(item => <div key={item.title} className="flex items-start gap-3"><span className="mt-0.5 rounded-lg bg-muted p-2 text-primary"><item.icon className="size-4" /></span><div><p className="text-xs font-medium">{item.title}</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.detail}</p></div></div>)}</div></AdminCard></div>
  </div>;
}
