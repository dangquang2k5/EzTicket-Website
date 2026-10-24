import Link from "next/link";
import { ArrowUpRight, Check, Ticket } from "lucide-react";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return <div className="auth-shell">
    <aside className="auth-story">
      <Link href="/" className="relative z-10 flex w-fit items-center gap-3 text-xl font-bold tracking-tight"><Ticket className="size-7" />EzTicket<span className="text-emerald-300">.</span></Link>
      <div className="relative z-10 py-16">
        <p className="mb-6 text-xs font-semibold uppercase tracking-[.22em] text-emerald-200">Gặp nhau ở những điều đáng nhớ</p>
        <h2 className="max-w-lg text-4xl font-semibold leading-[1.2] tracking-tight xl:text-5xl">Một tấm vé.<br />Muôn vàn<br /><span className="text-emerald-200">khoảnh khắc.</span></h2>
        <p className="mt-6 max-w-sm text-sm leading-7 text-emerald-50/75">Tìm sự kiện bạn yêu thích, chọn suất diễn phù hợp và sẵn sàng cho trải nghiệm tiếp theo.</p>
        <div className="mt-10 max-w-sm rotate-[-4deg] rounded-2xl bg-[#f3f7ef] p-5 text-[#183b2c] shadow-2xl shadow-black/10">
          <div className="flex items-center justify-between border-b border-dashed border-[#b4caba] pb-4"><span className="text-xs font-bold tracking-[.2em]">YOUR NEXT EXPERIENCE</span><Ticket className="size-5" /></div>
          <p className="mt-5 text-2xl font-semibold tracking-tight">Hẹn bạn ở hàng ghế đầu.</p>
          <div className="mt-5 flex items-center justify-between text-xs"><span className="flex items-center gap-1.5"><Check className="size-4" />Vé điện tử trong tầm tay</span><ArrowUpRight className="size-5" /></div>
        </div>
      </div>
      <p className="relative z-10 text-xs text-emerald-50/60">Khám phá. Đặt vé. Tận hưởng.</p><div className="auth-orbit" /><div className="auth-orbit translate-x-[-4rem] translate-y-[-4rem]" />
    </aside>
    <main className="auth-form">{children}</main>
  </div>;
}
