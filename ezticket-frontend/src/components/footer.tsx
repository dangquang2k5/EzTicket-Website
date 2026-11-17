import React from "react";
import Link from "next/link";

export function Footer() {
  return (
    <footer className="bg-[#134E4A] text-white transition-colors">
      <div className="container mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: Brand Info */}
          <div className="space-y-4">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0F766E] text-white font-bold text-lg shadow-sm">
                E
              </div>
              <span className="text-xl font-bold tracking-tight text-white">
                EzTicket
              </span>
            </Link>
            <p className="text-xs text-teal-100/90 leading-relaxed max-w-xs">
              Hệ thống đặt vé sự kiện trực tuyến: nhanh chóng, an toàn, vé điện tử QR tiện lợi.
            </p>
            <p className="text-xs text-teal-200/80 font-medium">
              Hotline: 1900 6868 · support@ezticket.vn
            </p>
          </div>

          {/* Column 2: Danh mục sự kiện */}
          <div>
            <h4 className="text-sm font-semibold tracking-wide text-white mb-3">
              Danh mục sự kiện
            </h4>
            <ul className="space-y-2 text-xs text-teal-100/80">
              <li>
                <Link href="/events?category=am-nhac" className="hover:text-white transition-colors">
                  Âm nhạc
                </Link>
              </li>
              <li>
                <Link href="/events?category=cong-nghe" className="hover:text-white transition-colors">
                  Công nghệ
                </Link>
              </li>
              <li>
                <Link href="/events?category=the-thao" className="hover:text-white transition-colors">
                  Thể thao
                </Link>
              </li>
              <li>
                <Link href="/events?category=workshop" className="hover:text-white transition-colors">
                  Workshop
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Hỗ trợ khách hàng */}
          <div>
            <h4 className="text-sm font-semibold tracking-wide text-white mb-3">
              Hỗ trợ khách hàng
            </h4>
            <ul className="space-y-2 text-xs text-teal-100/80">
              <li>
                <Link href="/#help" className="hover:text-white transition-colors">
                  Trung tâm trợ giúp
                </Link>
              </li>
              <li>
                <Link href="/#refund" className="hover:text-white transition-colors">
                  Chính sách hoàn & hủy vé
                </Link>
              </li>
              <li>
                <Link href="/#terms" className="hover:text-white transition-colors">
                  Điều khoản sử dụng
                </Link>
              </li>
              <li>
                <Link href="/#privacy" className="hover:text-white transition-colors">
                  Chính sách bảo mật
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Đối tác thanh toán */}
          <div>
            <h4 className="text-sm font-semibold tracking-wide text-white mb-3">
              Đối tác thanh toán
            </h4>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center px-2.5 py-1 rounded bg-teal-800/80 text-[11px] font-medium text-teal-100 border border-teal-700/50">
                QR Pay
              </span>
              <span className="inline-flex items-center px-2.5 py-1 rounded bg-teal-800/80 text-[11px] font-medium text-teal-100 border border-teal-700/50">
                MoMo
              </span>
              <span className="inline-flex items-center px-2.5 py-1 rounded bg-teal-800/80 text-[11px] font-medium text-teal-100 border border-teal-700/50">
                Chuyển khoản
              </span>
              <span className="inline-flex items-center px-2.5 py-1 rounded bg-teal-800/80 text-[11px] font-medium text-teal-100 border border-teal-700/50">
                Visa
              </span>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 pt-6 border-t border-teal-800/60 flex flex-col sm:flex-row items-center justify-between text-xs text-teal-200/70 gap-3">
          <p>© 2026 EzTicket. Bảo lưu mọi quyền.</p>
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
