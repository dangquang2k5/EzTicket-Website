# Nhật ký EzTicket

Ghi thay đổi có ảnh hưởng tới người dùng hoặc thành viên khác, mới nhất ở trên. Mỗi mục dẫn tới bàn giao hoặc tài liệu liên quan. Khi phát hành, chuyển các mục đã xác nhận sang phiên bản và ngày tương ứng.

## Chưa phát hành

### 26/12/2026 · Dữ liệu demo

- [SCRUM-36](docs/ai/handoffs/SCRUM-36.md) đã bổ sung sự kiện, suất diễn và hạng vé trên Neon. Đây là lần nhập dữ liệu riêng, không tự chạy lại khi deploy.

### 26/12/2026 · Email giao dịch

- Có thể [chọn Brevo qua HTTPS](README.md) cho thư đặt lại mật khẩu, xác nhận đơn kèm PDF và gửi lại từ trang quản trị. Docker local vẫn gửi vào Mailpit.

### 26/12/2026 · Phối hợp trong nhóm

- Dùng [hướng dẫn gốc](AGENTS.md), [bàn giao theo Scrum](docs/ai/handoffs/README.md) và [mẫu Pull Request](.github/pull_request_template.md) để đồng bộ thông tin cùng mã nguồn.

### 26/12/2026 · Bản làm việc trên docs/unit-test-specification

- [SCRUM-33](docs/ai/handoffs/SCRUM-33.md) bổ sung báo cáo doanh thu, lọc khách theo suất và xuất Excel toàn bộ kết quả.
- [Flyway V13](docs/ai/DATABASE.md) thêm trạng thái danh mục. Danh mục tắt ngừng nhận giữ mới. Số đếm công khai loại sự kiện nháp.
- [Quy tắc mở bán và thanh toán](docs/ai/BUSINESS_RULES.md) yêu cầu lịch và hạng vé khi mở bán, đồng thời loại đơn thiếu xác nhận thanh toán khỏi doanh thu.
- [Kiểm thử](tests/k6/README.md) bổ sung luồng trình duyệt nối backend thật và tranh vé cuối. Xem [kết quả và giới hạn](docs/ai/PROJECT_STATUS.md).
