# SCRUM-28 · Email giao dịch

## Gmail API ngày 30/12/2026

Maven clean verify trong Docker với Java 21 mặc định đạt 825/825, gồm 29 kiểm thử email. Một lượt chạy với TieredStopAtLevel=1 hết CodeCache. Khi triển khai cần theo dõi cảnh báo JVM vì Dockerfile đang dùng tùy chọn này. Cả hai cấu hình Compose đã qua kiểm tra cú pháp.

[GmailMailDelivery](../../../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/mail/GmailMailDelivery.java) dùng chung cho thư đặt lại mật khẩu, vé PDF và gửi lại. Chọn MAIL_PROVIDER=gmail theo [hướng dẫn Render](../../../README.md). Access token được giữ trong bộ nhớ, làm mới trước hạn hoặc sau một lần bị từ chối 401. Không tự gửi lại khi timeout. Các bài kiểm thử dùng HTTP giả lập, không dùng tài khoản Gmail thật.

Triển khai backend mới cùng biến môi trường Gmail, kiểm tra hộp thư người gửi và người nhận. Chưa xác nhận gửi thật. Nếu còn ở Testing, chuẩn bị cấp lại refresh token sau 7 ngày.

Docker Compose local dùng Mailpit qua SMTP. Thất bại gửi không làm thay đổi thanh toán. Khi quản trị gửi lại bị lỗi nhà cung cấp, backend trả 503. Kiểm tra thư đã gửi trước khi gửi lại thủ công.
