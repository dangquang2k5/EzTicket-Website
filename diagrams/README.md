# Thư viện Sơ đồ PlantUML Hệ thống Quản lý Bán vé Sự kiện

Thư mục này chứa toàn bộ mã nguồn sơ đồ PlantUML (`.puml`) thuần, tương thích trực tiếp với **draw.io** (không dùng `!include`, không URL ngoài, không sprite/icon ngoài, hỗ trợ UTF-8 tiếng Việt).

## Danh sách sơ đồ

| STT | Tên file | Loại sơ đồ | Mô tả sơ đồ | Thuộc chức năng / Phân hệ |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `use-case/01-use-case-tong-quan.puml` | Use Case | Tổng quan các nhóm tác nhân (Guest, Customer, Organizer, Admin, Scheduler) và các nhóm chức năng chính | Toàn hệ thống |
| 2 | `use-case/02-use-case-khach-hang.puml` | Use Case | Chi tiết ca sử dụng duyệt sự kiện, đăng ký/đăng nhập, đặt vé, thanh toán, hủy đơn, xem QR & tải PDF | Storefront & Khách hàng |
| 3 | `use-case/03-use-case-ban-to-chuc.puml` | Use Case | Chi tiết ca sử dụng quản lý sự kiện, loại vé, gửi/thu hồi duyệt, đơn hàng và soát vé check-in | Ban tổ chức (Organizer) |
| 4 | `use-case/04-use-case-quan-tri-vien.puml` | Use Case | Chi tiết ca sử dụng dashboard, danh mục, địa điểm, người dùng, kiểm duyệt/hủy sự kiện và thùng rác | Quản trị viên (Admin) |
| 5 | `sequence/01-sequence-dang-ky-va-dang-nhap.puml` | Sequence | Luồng đăng ký tài khoản (Customer/Organizer) và đăng nhập kiểm tra `is_active`, phân luồng theo vai trò | Xác thực (Auth) |
| 6 | `sequence/02-sequence-dat-ve-giu-cho.puml` | Sequence | Luồng đặt vé với `DB::transaction`, `lockForUpdate`, xử lý đơn miễn phí 0đ và đơn giữ chỗ 15 phút | Đặt vé (Checkout) |
| 7 | `sequence/03-sequence-thanh-toan-don-hang.puml` | Sequence | Luồng thanh toán giả lập, kiểm tra quá hạn 15 phút, sinh vé QR ký số HMAC-SHA256 và gửi email kèm PDF | Thanh toán & Phát hành vé |
| 8 | `sequence/04-sequence-soat-ve-check-in.puml` | Sequence | Luồng soát vé 6 bước tại cổng bằng Camera QR (`html5-qrcode.min.js`) hoặc nhập tay mã vé | Soát vé (Check-in) |
| 9 | `sequence/05-sequence-gui-va-duyet-su-kien.puml` | Sequence | Luồng Ban tổ chức gửi duyệt (kiểm tra sức chứa, trùng lịch) và Admin phê duyệt/từ chối sự kiện | Kiểm duyệt sự kiện |
| 10 | `sequence/06-sequence-huy-su-kien-cascade.puml` | Sequence | Luồng Admin hủy sự kiện cascade: hủy đơn pending, hoàn tiền đơn paid, hủy vé valid, hoàn tồn kho & gửi mail | Quản lý sự kiện (Admin) |
| 11 | `sequence/07-sequence-tai-ve-pdf.puml` | Sequence | Luồng kiểm tra `OrderPolicy`, tạo mã QR và render vé điện tử PDF khổ A5 trong bộ nhớ RAM | Vé điện tử (PDF) |
| 12 | `sequence/08-sequence-tu-dong-huy-don-het-han.puml` | Sequence | Luồng tác vụ định kỳ `orders:expire-pending` chạy mỗi phút hủy đơn quá hạn 15 phút và hoàn tồn kho | Tác vụ nền (Scheduler) |
| 13 | `activity/01-activity-dat-ve-va-thanh-toan.puml` | Activity | Quy trình nghiệp vụ đặt vé, rẽ nhánh vé 0đ/có phí, giữ chỗ 15 phút, thanh toán hoặc hủy/quá hạn | Mua vé & Thanh toán |
| 14 | `activity/02-activity-soat-ve-check-in.puml` | Activity | Quy trình soát vé tại cổng với các nhánh rẽ xác thực chữ ký QR, quyền sở hữu, khung giờ 6h & trạng thái vé | Soát vé (Check-in) |
| 15 | `activity/03-activity-vong-doi-su-kien.puml` | Activity | Quy trình vòng đời sự kiện từ Bản nháp, Chờ duyệt, Công khai đến Hủy hoặc Xóa mềm/Thùng rác | Quản lý sự kiện |
| 16 | `activity/04-activity-quen-mat-khau.puml` | Activity | Quy trình gửi liên kết đặt lại mật khẩu (token 60 phút) và cập nhật mật khẩu mới | Xác thực (Auth) |
