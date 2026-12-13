import React from "react";
import Link from "next/link";
import { Ticket, Phone, Mail, ShieldCheck, QrCode } from "lucide-react";
import { SUPPORTED_PAYMENT_LABELS } from "@/lib/payment-labels";

export function Footer() {
  return (
    <footer className="bg-[#134E4A] dark:bg-[#071D1B] text-white border-t border-teal-800/60 transition-colors">
      <div className="container mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-12">
          {/* Column 1: Brand Info (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5 group">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E] border border-teal-400/30 text-white shadow-sm">
                <Ticket className="h-4.5 w-4.5 -rotate-12 text-amber-300" />
              </div>
              <span className="text-xl font-extrabold tracking-tight text-white">
                Ez<span className="text-teal-300">Ticket</span>
                <span className="text-amber-400">.</span>
              </span>
            </Link>
            <p className="text-xs text-teal-100/85 leading-relaxed max-w-sm">
              Nền tảng đặt vé sự kiện trực tuyến chuyên nghiệp: giữ chỗ thông minh 10 phút, tồn kho thời gian thực và vé điện tử QR xác thực chữ ký số an toàn.
            </p>
            <div className="space-y-1.5 pt-1 text-xs text-teal-100/90">
              <p className="flex items-center gap-2 font-medium">
                <Phone className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span>Hotline CSKH: 1900 6868 (08:00 – 22:00)</span>
              </p>
              <p className="flex items-center gap-2 font-medium">
                <Mail className="h-3.5 w-3.5 text-teal-300 shrink-0" />
                <a href="mailto:support@ezticket.vn" className="hover:text-white hover:underline">
                  support@ezticket.vn
                </a>
              </p>
            </div>
          </div>

          {/* Column 2: Danh mục sự kiện (2.5 cols -> 2) */}
          <div className="lg:col-span-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-200 mb-3.5">
              Danh mục sự kiện
            </h4>
            <ul className="space-y-2.5 text-xs text-teal-100/80">
              <li>
                <Link href="/events?category=am-nhac" className="hover:text-amber-300 transition-colors">
                  Âm nhạc &amp; Concert
                </Link>
              </li>
              <li>
                <Link href="/events?category=cong-nghe" className="hover:text-amber-300 transition-colors">
                  Công nghệ &amp; Hội nghị
                </Link>
              </li>
              <li>
                <Link href="/events?category=the-thao" className="hover:text-amber-300 transition-colors">
                  Thể thao &amp; Giải đấu
                </Link>
              </li>
              <li>
                <Link href="/events?category=workshop" className="hover:text-amber-300 transition-colors">
                  Hội thảo &amp; Workshop
                </Link>
              </li>
              <li>
                <Link href="/events?category=nghe-thuat" className="hover:text-amber-300 transition-colors">
                  Sân khấu &amp; Nghệ thuật
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Hỗ trợ khách hàng (3 cols) */}
          <div className="lg:col-span-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-200 mb-3.5">
              Dành cho khách mua vé
            </h4>
            <ul className="space-y-2.5 text-xs text-teal-100/80">
              <li>
                <Link href="/my-tickets" className="hover:text-amber-300 transition-colors">
                  Tra cứu vé điện tử QR
                </Link>
              </li>
              <li>
                <Link href="/orders" className="hover:text-amber-300 transition-colors">
                  Quản lý đơn đặt vé
                </Link>
              </li>
              <li>
                <Link href="/#help" className="hover:text-amber-300 transition-colors">
                  Hướng dẫn đặt vé &amp; Check-in
                </Link>
              </li>
              <li>
                <Link href="/#refund" className="hover:text-amber-300 transition-colors">
                  Chính sách giữ chỗ &amp; hủy đơn
                </Link>
              </li>
              <li>
                <Link href="/#terms" className="hover:text-amber-300 transition-colors">
                  Điều khoản &amp; Bảo mật thông tin
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Đối tác thanh toán & Bảo mật (3 cols) */}
          <div className="lg:col-span-3 space-y-4">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-teal-200 mb-3">
                Phương thức thanh toán
              </h4>
              <div className="flex flex-wrap gap-2">
                {SUPPORTED_PAYMENT_LABELS.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center px-2.5 py-1 rounded-lg bg-teal-900/70 text-[11px] font-semibold text-teal-100 border border-teal-700/60"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-teal-900/50 border border-teal-700/50 space-y-1.5 text-[11px] text-teal-100/85">
              <p className="font-semibold text-amber-300 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Bảo chứng vé chính hãng
              </p>
              <p className="flex items-center gap-1.5 text-teal-100/75">
                <QrCode className="h-3.5 w-3.5 shrink-0 text-teal-300" />
                Mỗi vé phát hành có chữ ký HMAC chống làm giả.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 pt-6 border-t border-teal-800/60 flex flex-col sm:flex-row items-center justify-between text-xs text-teal-200/70 gap-3">
          <p>© 2026 EzTicket Vietnam. Một tấm vé mở ra những khoảnh khắc đáng nhớ.</p>
          <div className="flex items-center gap-4">
            <Link href="/#terms" className="hover:text-white transition-colors">
              Điều khoản
            </Link>
            <span>·</span>
            <Link href="/#privacy" className="hover:text-white transition-colors">
              Bảo mật
            </Link>
            <span>·</span>
            <Link href="/#contact" className="hover:text-white transition-colors">
              Liên hệ
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
