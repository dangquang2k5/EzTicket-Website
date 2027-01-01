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

### Gmail API trên Render

Trong Environment của backend, chọn các giá trị dưới đây. Điền bốn biến GMAIL bằng thông tin riêng của tài khoản đã cấp quyền. Không đưa token, client secret hay file JSON vào Git, frontend hoặc ảnh chụp.

```dotenv
MAIL_ENABLED=true
MAIL_PROVIDER=gmail
MAIL_FROM_NAME=EzTicket
FRONTEND_URL=https://ez-ticket-website.vercel.app
GMAIL_CLIENT_ID=
GMAIL_CLIENT_SECRET=
GMAIL_REFRESH_TOKEN=
GMAIL_SENDER_EMAIL=
```

Bật Gmail API, dùng OAuth Client của EzTicket với quyền [gmail.send](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send), chế độ Offline. GMAIL_SENDER_EMAIL là tài khoản đã cấp quyền. Khi dùng OAuth Playground, chọn Use your own OAuth credentials. Không dùng mật khẩu Gmail, App Password hay access token thay refresh token. Gmail không dùng MAIL_FROM.

Sau khi triển khai phiên bản hỗ trợ Gmail, lưu biến và khởi động lại. Kiểm tra thư đặt lại mật khẩu, PDF của đơn miễn phí và thao tác gửi lại của admin bằng tài khoản thử. Xem cả thư đã gửi và thư rác. Phản hồi thành công từ API quên mật khẩu không xác nhận thư đã đến.

Khi OAuth ở External / Testing, [refresh token cho gmail.send hết hạn sau 7 ngày](https://developers.google.com/identity/protocols/oauth2#expiration). Nếu thấy Gmail OAuth HTTP 400, kiểm tra Client ID và secret, cấp quyền lại bằng cùng tài khoản và client, thay GMAIL_REFRESH_TOKEN rồi khởi động lại. Backend chỉ tự làm mới access token khi refresh token còn hiệu lực.

### Các cấu hình khác

- **Thử trên máy**. Docker Compose của backend luôn dùng SMTP nội bộ. Đọc thư trong [Mailpit](http://localhost:8025). Khi chạy IntelliJ, backend đọc `ezticket-backend/.env`. Đặt `MAIL_PROVIDER=smtp` trong Run Configuration để dùng Mailpit nếu file này đang chọn Gmail. SMTP là mặc định.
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
