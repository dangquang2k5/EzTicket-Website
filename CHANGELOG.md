# Nhật ký EzTicket

Ghi thay đổi có ảnh hưởng tới người dùng hoặc thành viên khác, mới nhất ở trên. Mỗi mục dẫn tới bàn giao hoặc tài liệu liên quan. Khi phát hành, chuyển các mục đã xác nhận sang phiên bản và ngày tương ứng.

## Chưa phát hành

### 31/12/2026 · Bộ nhớ backend Docker

Giữ Serial GC và C1, tăng trần CodeCache lên 96 MiB và đặt heap tối đa theo 31,25% bộ nhớ container. Xem [phép đo và cấu hình Render](docs/ai/handoffs/SCRUM-31.md).

### 31/12/2026 · Chờ máy chủ khởi động

Trang chủ và danh sách sự kiện hiển thị khung chờ, thông báo khi kết nối chậm và tự thử lại khi có lỗi tạm thời. [Lần tải đầu](docs/ai/ARCHITECTURE.md) chờ tối đa 90 giây.

### 31/12/2026 · Tự cập nhật danh sách sự kiện

Trang chủ và danh sách tự cập nhật giá, số vé và lịch diễn khi đang xem hoặc quay lại tab. Nếu cập nhật thất bại, trang giữ kết quả trước và hiện cảnh báo. Xem [cơ chế tải dữ liệu](docs/ai/ARCHITECTURE.md).

### 31/12/2026 · Lịch sự kiện nhiều suất

Trang chủ và danh sách ưu tiên ngày gần nhất còn mua được vé. Bộ lọc tháng đồng bộ ngày, giá và liên kết tới đúng suất trên trang chi tiết. Xem [hợp đồng API](docs/ai/API_CONTRACT.md).

### 31/12/2026 · Giá vé khả dụng

Trang chủ, danh sách và chi tiết tính giá khởi điểm theo vé còn mua được. Bộ lọc miễn phí bỏ qua sự kiện đã hết vé giá 0. Xem [quy tắc giá](docs/ai/BUSINESS_RULES.md).

### 30/12/2026 · Trạng thái bán vé

Trang chủ và danh sách chỉ mời đặt vé khi còn tồn khả dụng. Chi tiết và màn hình đặt vé phân biệt vé đã bán hết với vé đang được giữ. Bộ lọc Đang mở bán loại sự kiện không còn vé.

### 30/12/2026 · Gửi email qua Gmail API

Backend hỗ trợ MAIL_PROVIDER=gmail để gửi liên kết đặt lại mật khẩu và vé PDF qua HTTPS. Xem [cấu hình OAuth](README.md). Docker Compose local tiếp tục dùng Mailpit.

### 27/12/2026 · Tải danh sách sự kiện

Trang chủ và trang khám phá dùng API rút gọn `/api/events/cards`. Backend đọc tồn kho theo trang để giảm số lượt truy vấn. API chi tiết và API danh sách cũ vẫn hoạt động.

Trình duyệt bắt đầu lấy danh sách ngay khi đọc HTML và ưu tiên ảnh sự kiện đầu tiên. Nếu yêu cầu thất bại hoặc vượt 30 giây, người dùng có thể thử lại ngay tại trang.

Giảm số kết nối chờ trong cấu hình prod, điều chỉnh JVM trong Docker và bỏ qua các giao dịch nền khi không có việc. Lưu tạm phần văn bản mô tả đã tách khỏi HTML. Trang danh sách dùng ảnh xem trước Cloudinary và thử ảnh gốc nếu CDN từ chối.

### 26/12/2026 · Dữ liệu demo

- [SCRUM-36](docs/ai/handoffs/SCRUM-36.md) đã bổ sung sự kiện, suất diễn và hạng vé trên Neon. Đây là lần nhập dữ liệu riêng, không tự chạy lại khi deploy.

### 26/12/2026 · Phối hợp trong nhóm

- Dùng [hướng dẫn gốc](AGENTS.md), [bàn giao theo Scrum](docs/ai/handoffs/README.md) và [mẫu Pull Request](.github/pull_request_template.md) để đồng bộ thông tin cùng mã nguồn.

### 26/12/2026 · Bản làm việc trên docs/unit-test-specification

- [SCRUM-33](docs/ai/handoffs/SCRUM-33.md) bổ sung báo cáo doanh thu, lọc khách theo suất và xuất Excel toàn bộ kết quả.
- [Flyway V13](docs/ai/DATABASE.md) thêm trạng thái danh mục. Danh mục tắt ngừng nhận giữ mới. Số đếm công khai loại sự kiện nháp.
- [Quy tắc mở bán và thanh toán](docs/ai/BUSINESS_RULES.md) yêu cầu lịch và hạng vé khi mở bán, đồng thời loại đơn thiếu xác nhận thanh toán khỏi doanh thu.
- [Kiểm thử](tests/k6/README.md) bổ sung luồng trình duyệt nối backend thật và tranh vé cuối. Xem [kết quả và giới hạn](docs/ai/PROJECT_STATUS.md).
