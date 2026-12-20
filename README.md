# EzTicket

[![EzTicket CI trên develop](https://github.com/dangquang2k5/EzTicket-Website/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/dangquang2k5/EzTicket-Website/actions/workflows/ci.yml?query=branch%3Adevelop)

Để chạy cả website bằng Docker Desktop, chuẩn bị `ezticket-backend/.env` theo [hướng dẫn local](docs/CHAY-LOCAL-DOCKER.md) và dừng backend trong IntelliJ nếu đang dùng cổng 8080. Từ thư mục gốc chạy:

```sh
cd ezticket-backend
docker compose --profile backend up -d --build
docker compose logs -f backend
```

Khi log hiển thị `Started EzticketBackendApplication`, mở [trang web](http://localhost:3000) và [API danh mục](http://localhost:8080/api/categories). Để quay lại chạy backend bằng IntelliJ, dùng `docker compose stop backend`.

Đặt `MAIL_ENABLED=false` trong môi trường backend để tạm tắt gửi email xác nhận đơn và email đặt lại mật khẩu. API quên mật khẩu vẫn trả thông báo chung nhưng không gửi thư, thao tác gửi lại email của admin trả `503 MAIL_DISABLED`. Thanh toán, phát hành QR và tạo PDF tiếp tục hoạt động. Sau khi phát hành phiên bản có hỗ trợ cờ này, thay biến trên Render và chọn **Save and deploy**. Đặt `MAIL_ENABLED=true` để bật lại khi SMTP đã được cấu hình, mặc định email được bật. Cờ này không tự gửi bù các email đã bỏ qua.

## Làm việc cùng AI

Mở toàn bộ repository và bắt đầu với [AGENTS.md](AGENTS.md). Xem [tổng quan](docs/ai/PROJECT_CONTEXT.md) và [trạng thái bàn giao](docs/ai/PROJECT_STATUS.md) để biết mốc mã nguồn đang được mô tả. Mỗi thành viên cập nhật tài liệu liên quan trong cùng PR với phần mình sửa. Các thành viên khác nhận được bản cập nhật khi đồng bộ nhánh đã merge.

Nếu công cụ chưa tự đọc hướng dẫn, dùng lời nhắc mẫu sau.

> Đọc AGENTS.md ở gốc và hướng dẫn của module liên quan. Tôi đang làm SCRUM-… trên nhánh hiện tại. Chỉ đọc tài liệu và mã cần cho nhiệm vụ này. Khi xong, cập nhật phần bàn giao nếu có thay đổi cần chia sẻ.

## Swagger UI và OpenAPI

Mở [Swagger UI của backend](http://localhost:8080/swagger-ui/index.html) hoặc [Swagger UI của lab Postman](http://127.0.0.1:18080/swagger-ui/index.html) sau khi khởi động môi trường tương ứng. [Hướng dẫn Swagger](ezticket-backend/SWAGGER.md) có các bước đăng nhập JWT, thử phân quyền, tải đặc tả và chạy kiểm thử.

## Kiểm thử API

Bật Docker Desktop và dùng Node.js 22 trở lên. Từ thư mục gốc, chạy hai lệnh sau để cài Newman cục bộ và kiểm tra 30 ca API trên lab riêng.

```sh
npm --prefix tests/postman ci --ignore-scripts
npm --prefix tests/postman test
```

Các lần sau chỉ cần chạy lệnh thứ hai nếu file khóa phiên bản chưa thay đổi. Xem [hướng dẫn Postman, SQL và báo cáo Newman](tests/postman/README.md).

## Kiểm thử hiệu năng

Để kiểm tra logic k6, chạy `npm --prefix tests/k6 run test:unit`. Job **API tests (Newman)** cũng chạy các test này trên CI.

Khi Docker Desktop đang bật, chạy `npm --prefix tests/k6 run smoke` để thử nhanh hoặc `npm --prefix tests/k6 test` để đo đủ 5 kịch bản trên lab riêng. Xem [hướng dẫn k6](tests/k6/README.md) để đọc kết quả.
