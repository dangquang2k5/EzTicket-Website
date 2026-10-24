import Link from "next/link";
import { ArrowUpRight, Ticket, ShieldCheck } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border bg-card">
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr] lg:gap-20">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5" aria-label="EzTicket - Trang chủ"><span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Ticket className="size-5 -rotate-12" /></span><span className="text-xl font-extrabold tracking-tight">Ez<span className="text-primary">Ticket.</span></span></Link>
            <p className="mt-5 max-w-sm text-sm leading-7 text-muted-foreground">Một tấm vé mở ra những khoảnh khắc đáng nhớ. Khám phá sự kiện yêu thích và sẵn sàng cho cuộc hẹn tiếp theo của bạn.</p>
            <p className="mt-5 flex items-center gap-2 text-xs font-medium text-primary"><ShieldCheck className="size-4" />Vé điện tử. Trải nghiệm trọn vẹn.</p>
          </div>
          <div>
            <h2 className="text-sm font-bold">Cùng bạn khám phá</h2>
            <ul className="mt-5 space-y-3 text-sm text-muted-foreground"><li><Link className="transition hover:text-primary" href="/events">Tất cả sự kiện</Link></li><li><Link className="transition hover:text-primary" href="/my-tickets">Vé của tôi</Link></li><li><Link className="transition hover:text-primary" href="/#about">Về EzTicket</Link></li></ul>
          </div>
          <div>
            <h2 className="text-sm font-bold">Bạn cần hỗ trợ?</h2>
            <ul className="mt-5 space-y-3 text-sm text-muted-foreground"><li><Link className="transition hover:text-primary" href="/#faq">Hướng dẫn đặt và nhận vé</Link></li><li><Link className="transition hover:text-primary" href="/#faq">Thông tin giữ chỗ và thanh toán</Link></li><li><Link className="inline-flex items-center gap-1 transition hover:text-primary" href="/admin">Cổng quản trị<ArrowUpRight className="size-3.5" /></Link></li></ul>
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-3 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between"><p>© 2026 EzTicket. Cùng tạo nên những trải nghiệm đáng nhớ.</p><p>Được tạo bởi đội ngũ EzTicket</p></div>
      </div>
    </footer>
  );
}
