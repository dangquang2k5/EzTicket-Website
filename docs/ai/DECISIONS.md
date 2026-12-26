# Quyết định kỹ thuật

Các mục đầu ghi lại thiết kế quan sát được tại mốc trong [trạng thái](PROJECT_STATUS.md). Khi thay thế một quyết định, ghi ngày, phạm vi, lý do, hệ quả và liên kết PR nếu có.

| Thiết kế | Lý do và hệ quả | Mã đối chiếu |
|---|---|---|
| Kho theo hạng của từng suất | Hai suất có thể bán cùng tên hạng với kho độc lập. Không gộp hạng chỉ theo tên hoặc event_id. | Flyway V5, BookingService |
| Lịch bao quát do DB đồng bộ | Khi sửa hoặc chuyển suất, hai sự kiện liên quan cần lịch chính xác. Mất suất cuối thì trở thành bản nháp. | Flyway V6, refresh_event_showing_times |
| Khóa theo hạng và đọc tồn trong giao dịch | Nhiều tiến trình cùng giữ vé có thể thấy cùng số dư. Duy trì thứ tự khóa và kiểm tra lại tồn khi ghi. | TicketInventoryLock, BookingService, PaymentTransactionService |
| Lưu giá trên dòng đơn | Đổi giá bán sau đó không được làm thay đổi số tiền của giao dịch trước. | OrderItem, Flyway V6 |
| Phát hành vé trong giao dịch, PDF sau commit | Vé gắn với kết quả thanh toán. Tác vụ tạo file và gửi thư có thể hoàn thành muộn hơn. | PaymentTransactionService, TicketIssuanceListener |
| 26/12/2026 · Chọn SMTP hoặc Brevo qua cấu hình | HTTPS cho phép gửi thư trên môi trường hạn chế cổng SMTP. Giữ Mailpit khi phát triển. Khi lỗi hoặc hết thời gian chờ, không tự chuyển sang SMTP hoặc gửi lại vì nhà cung cấp có thể đã nhận thư. | MailDeliveryConfig, BrevoMailDelivery |
| Mỗi tài khoản có một vai trò và nhiều quyền qua vai trò | Có thể thay quyền theo vai trò. Phải tạo phân vai trước khi commit tài khoản. | Flyway V11–V12, JwtAuthenticationFilter |
| Một bộ hướng dẫn trong Git | Ba thành viên dùng chung quy tắc và cập nhật tài liệu cùng mã. Các file riêng của công cụ chỉ dẫn tới AGENTS.md. | [Hướng dẫn gốc](../../AGENTS.md) |
