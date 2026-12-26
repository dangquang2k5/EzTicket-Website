# EzTicket

[![EzTicket CI trên develop](https://github.com/dangquang2k5/EzTicket-Website/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/dangquang2k5/EzTicket-Website/actions/workflows/ci.yml?query=branch%3Adevelop)

Để chạy cả website bằng Docker Desktop, chuẩn bị `ezticket-backend/.env` theo [hướng dẫn local](docs/CHAY-LOCAL-DOCKER.md) và dừng backend trong IntelliJ nếu đang dùng cổng 8080. Từ thư mục gốc chạy:

```sh
cd ezticket-backend
docker compose --profile backend up -d --build
docker compose logs -f backend
```

Khi log hiển thị `Started EzticketBackendApplication`, mở [trang web](http://localhost:3000) và [API danh mục](http://localhost:8080/api/categories). Để quay lại chạy backend bằng IntelliJ, dùng `docker compose stop backend`.

## Email xác nhận vé và đặt lại mật khẩu

- **Thử trên máy**. Docker Compose của backend luôn dùng SMTP nội bộ. Đọc thư trong [Mailpit](http://localhost:8025). Khi chạy IntelliJ, backend đọc `ezticket-backend/.env`. Đặt `MAIL_PROVIDER=smtp` trong Run Configuration để dùng Mailpit nếu file này đang chọn Brevo. SMTP là mặc định.
- **Gửi thật qua Brevo**. Chọn `MAIL_PROVIDER=brevo`, `MAIL_ENABLED=true`, `MAIL_FROM` là email đã xác minh, `MAIL_FROM_NAME=EzTicket` và `FRONTEND_URL` là URL giao diện nhận liên kết đặt lại mật khẩu. Đặt `BREVO_API_KEY` trong môi trường riêng của backend. Dùng API key có quyền giao dịch email, giữ khóa ngoài Git và frontend. Xem [biến mẫu](ezticket-backend/.env.example). Khởi động lại backend sau khi đổi cấu hình.
- **Kiểm tra**. Dùng tài khoản thử đang hoạt động để yêu cầu đặt lại mật khẩu. Xác nhận đơn miễn phí rồi kiểm tra PDF và thử gửi lại từ quản trị đơn hàng. Đối chiếu hộp thư và nhật ký giao dịch của Brevo. HTTP 201 từ Brevo chỉ xác nhận đã nhận yêu cầu gửi.
- **Tạm dừng**. Đặt `MAIL_ENABLED=false` để ngừng gửi. API quên mật khẩu vẫn trả thông báo chung. Admin gửi lại nhận `503 MAIL_DISABLED`. Thanh toán, QR và PDF tiếp tục hoạt động. Khi bật lại, hệ thống không tự gửi bù.

## Làm việc cùng AI

Mở toàn bộ repository và bắt đầu với [AGENTS.md](AGENTS.md). Xem [tổng quan](docs/ai/PROJECT_CONTEXT.md) và [trạng thái bàn giao](docs/ai/PROJECT_STATUS.md) để biết mốc mã nguồn đang được mô tả. Mỗi thành viên cập nhật tài liệu liên quan trong cùng PR với phần mình sửa. Các thành viên khác nhận được bản cập nhật khi đồng bộ nhánh đã merge.

Xem [nhật ký thay đổi](CHANGELOG.md) và [bàn giao theo Scrum](docs/ai/handoffs/README.md). Codex, Claude Code, Gemini CLI, Cursor và GitHub Copilot có file hướng dẫn chung trong repo. Việc tự đọc phụ thuộc công cụ và cấu hình của từng máy.

Nếu công cụ chưa tự đọc hướng dẫn hoặc bạn tiếp tục trong phiên chat cũ sau khi pull, dùng lời nhắc mẫu sau.

> Đọc lại AGENTS.md, nhật ký mới và bàn giao SCRUM-34. Tóm tắt thay đổi ảnh hưởng tới frontend, kiểm tra mã trên nhánh này rồi tiếp tục SCRUM-34. Khi xong, cập nhật tài liệu cùng code.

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
