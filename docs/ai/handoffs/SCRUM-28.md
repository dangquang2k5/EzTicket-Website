# SCRUM-28 · Email giao dịch

Ngày 26/12/2026, bản làm việc trên `docs/unit-test-specification` sau `a02b90e`. Chưa xác nhận merge hoặc triển khai. Phối hợp [SCRUM-31](SCRUM-31.md) khi đưa backend lên cloud.

## Đã thay đổi

[MailDeliveryConfig](../../../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/mail/MailDeliveryConfig.java) chọn một nhà cung cấp cho cả đặt lại mật khẩu, gửi PDF sau thanh toán và quản trị gửi lại. SMTP là mặc định. Brevo nhận JSON qua HTTPS, mỗi PDF được mã hóa Base64. Khi gửi thất bại, đơn đã thanh toán giữ nguyên. Admin nhận 503 khi dịch vụ gửi thư lỗi.

## Đã kiểm tra

Trên Windows, `.\mvnw.cmd -Punit-tests clean verify` đạt 609/609 ca và qua ngưỡng JaCoCo. Khi chạy cả bộ tích hợp, Windows Device Guard chặn PostgreSQL nhúng. Chạy lại `mvn -o -B -ntp clean verify` trong Docker Linux với Java 21 và mạng ngoài bị tắt, đạt 820/820 ca, đóng gói thành công.

Máy chủ HTTP thử nghiệm kiểm tra khóa giả, nội dung thư, hai PDF và lỗi từ nhà cung cấp. Lab Docker dùng PostgreSQL, Redis và Mailpit riêng đã nhận ba thư đúng địa chỉ. Liên kết đặt lại mật khẩu trỏ về frontend thử nghiệm. Đơn miễn phí và thao tác gửi lại của Admin đều có PDF.

## Việc tiếp theo

Đặt các [biến môi trường](../../../README.md) trên backend của môi trường đích. Kiểm tra người gửi đã xác minh, khóa có quyền gửi và FRONTEND_URL đúng địa chỉ web. Thử bằng tài khoản do nhóm kiểm soát, đối chiếu nhật ký Brevo và hộp thư. Chưa xác nhận khả năng gửi thật. Nếu gặp lỗi, kiểm tra lịch sử gửi trước khi gửi lại để tránh thư trùng.
