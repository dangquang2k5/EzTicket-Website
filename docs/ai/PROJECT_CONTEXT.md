# EzTicket trong một phút

EzTicket bán vé sự kiện theo suất diễn. Người mua tìm sự kiện, chọn suất và hạng vé, giữ chỗ, xác nhận miễn phí hoặc thanh toán, rồi nhận vé QR/PDF. Quản trị viên quản lý danh mục, tài khoản, lịch, kho, đơn hàng và soát vé theo quyền được cấp.

| Thành phần | Điểm bắt đầu |
|---|---|
| Spring Boot 3, Java 21, Maven | [pom.xml](../../ezticket-backend/pom.xml), [mã Java](../../ezticket-backend/src/main/java/huce/fit/ezticket_backend/) |
| Next.js 16 App Router, React 19, TypeScript | [package.json](../../ezticket-frontend/package.json), [routes](../../ezticket-frontend/src/app/) |
| PostgreSQL, Flyway, Redis, Mailpit và Gmail API | [application.yaml](../../ezticket-backend/src/main/resources/application.yaml), [Compose](../../ezticket-backend/docker-compose.yml) |
| Tích hợp | VNPay, PayOS, Cloudinary, STOMP/SockJS. Tính năng thực tế phụ thuộc cấu hình môi trường. |

Chạy local theo [README](../../README.md) và [hướng dẫn Docker](../CHAY-LOCAL-DOCKER.md). Web mặc định ở cổng 3000, Spring ở 8080. Nếu chạy Spring bằng IntelliJ, tránh chạy đồng thời container backend trên cùng cổng.

Tìm nhanh theo nghiệp vụ trong [kiến trúc](ARCHITECTURE.md). Tài liệu SCRUM cũ phản ánh thời điểm triển khai từng phần. Đối chiếu [mốc hiện tại](PROJECT_STATUS.md) trước khi dùng ví dụ cũ.
