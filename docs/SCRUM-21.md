# SCRUM-21 — Giữ vé 10 phút bằng Redis và Redisson

Nhánh làm việc: `feature/SCRUM-21-redis-ticket-hold`, xuất phát từ `develop` tại `858cb21`.
Đã tham khảo lịch sử nhánh SCRUM-35 và hợp đồng booking của commit `9bf6847`; không ghép cả nhánh vì nhánh đó còn chứa thanh toán và quản lý đơn thuộc công việc khác.

## Các lỗi develop đã sửa trước khi triển khai

- Bảo vệ đúng `/api/admin/**`, trả 401/403 phù hợp; cho phép CORS từ frontend qua danh sách origin cấu hình.
- Phân biệt access/refresh token, chặn refresh cho tài khoản khóa, trả lỗi đăng nhập/validation rõ ràng. Token cũ chưa có `token_type` cần đăng nhập lại.
- Sửa tham số ngày null trong truy vấn vé trên PostgreSQL; xóa persistence context sau check-in để đọc trạng thái mới nhất khi hai nhân viên quét đồng thời.
- Khóa dòng đơn khi phát hành vé để tránh sinh hai bộ vé; fetch sẵn quan hệ cần dùng cho email sau khi transaction đóng.
- Gộp App Router về `ezticket-frontend/src/app`, sửa alias và cấu hình Next trùng; thêm thư viện QR còn thiếu và sửa lockfile.
- Dùng chung token và URL backend cho đăng nhập/vé; sửa endpoint auth; bỏ đăng nhập giả khi backend lỗi và nút tự cấp quyền admin.
- Chạy lại build, TypeScript, lint và 43 kiểm thử backend trước khi thêm booking.

## Hợp đồng API

`POST /api/v1/bookings/hold`, bắt buộc `Authorization: Bearer <accessToken>`.
Danh tính lấy từ JWT; không nhận user ID hoặc giá từ frontend.

```json
{
  "items": [
    { "ticketTypeId": 1, "quantity": 2 },
    { "ticketTypeId": 2, "quantity": 1 }
  ]
}
```

Thành công trả `201` theo envelope `ApiResponse`, ví dụ:

```json
{
  "success": true,
  "message": "Giữ vé thành công",
  "data": {
    "orderId": 42,
    "orderCode": "ORD-<uuid>",
    "status": "HOLDING",
    "totalAmount": 300000,
    "serverTime": "2026-10-21T12:00:00+07:00",
    "expiresAt": "2026-10-21T12:10:00+07:00"
  }
}
```

Frontend tính thời gian còn lại từ `expiresAt - serverTime`, rồi đếm theo thời gian thực đã trôi qua. Giá và hạn giữ chỗ của response là giá trị có thẩm quyền. Request gồm 1–10 hạng vé, không lặp ID, cùng một sự kiện đang mở bán và chưa bắt đầu. Giới hạn số vé áp dụng theo `ticket_types.max_per_order` của từng hạng.

| HTTP | errorCode | Xử lý |
| --- | --- | --- |
| 400 | VALIDATION_ERROR / INVALID_QUANTITY / DUPLICATE_TICKET_TYPE / MIXED_EVENTS | Sửa dữ liệu đặt vé |
| 400 | EVENT_NOT_OPEN / TICKET_TYPE_CLOSED | Sự kiện hoặc hạng vé không còn mở bán |
| 401 | HTTP status | Đăng nhập lại |
| 403 | ACCOUNT_UNAVAILABLE | Tài khoản không còn hoạt động |
| 404 | TICKET_TYPE_NOT_FOUND | Tải lại hạng vé |
| 409 | TICKET_BUSY | Giao dịch khác đang xử lý hạng vé, cho người dùng thử lại |
| 409 | TICKET_SOLD_OUT | Không đủ tồn khả dụng, kể cả vé đang được giữ |
| 503 | BOOKING_UNAVAILABLE | Redis hoặc dịch vụ giữ chỗ tạm thời không khả dụng |

## Đồng thời và hết hạn

1. Lấy `lock:ticket_type:{id}` theo ID tăng dần bằng `RLock.tryLock(0, 600, SECONDS)`. Không chờ khóa của người mua khác.
2. Bắt đầu transaction database sau khi có đủ khóa. Khóa dòng hạng vé bằng PostgreSQL `FOR UPDATE NOWAIT` làm lớp bảo vệ khi Redis mất khóa do khởi động lại.
3. Tồn khả dụng = `total_quantity - sold_quantity - SUM(quantity của các đơn HOLDING có hold_expires_at > hiện tại)`.
4. Lưu `Order` và `OrderItem` cùng transaction; chụp giá từ database; ghi marker `holding:order:{id}` với TTL còn lại của 600 giây.
5. Commit xong mới unlock. Nếu rollback/commit lỗi, dọn marker Redis; marker sót lại tự hết hạn và không làm giảm tồn vì không được dùng làm nguồn tính tồn.

RLock bảo vệ thao tác kiểm tra và tạo đơn, được mở ngay sau commit để khách khác mua số vé còn lại. Quyền giữ chỗ 600 giây thuộc đơn hàng và marker Redis; không giữ quyền sở hữu RLock qua nhiều HTTP request. RLock chỉ được unlock từ thread đang sở hữu nó theo [tài liệu Redisson](https://redisson.pro/docs/data-and-services/locks-and-synchronizers/index.html#lock).

Không dùng counter Redis giữ tồn 24 giờ. Redis mất marker không khiến đơn còn hạn mất chỗ. Ngay khi `hold_expires_at <= hiện tại`, đơn không còn được tính vào lượng vé giữ, kể cả khi job chưa chạy. Job mỗi 30 giây chỉ chuyển trạng thái `HOLDING → EXPIRED`; điều kiện UPDATE bảo vệ đơn đã PAID/CANCELLED. Không trừ `sold_quantity` khi hết hạn vì giữ chỗ chưa làm tăng số đã bán.

V3 chỉ thêm index cho truy vấn giữ vé và dọn đơn hết hạn; V1/V2 giữ nguyên. Các instance dùng cùng database, Redis database và múi giờ nghiệp vụ `Asia/Ho_Chi_Minh`.

## Tích hợp với công việc của các thành viên

- Frontend gọi hold bằng ID thật từ backend, dùng `orderId` trả về cho thanh toán và hiển thị thông báo 409/503. Các trang sự kiện/checkout hiện vẫn dùng dữ liệu mẫu; chưa nối thanh toán hoặc giả định ID mẫu trùng database.
- SCRUM-22 dùng `TicketInventoryLock.withLocks(...)` bên ngoài transaction, khóa dòng hạng vé và dòng đơn, rồi kiểm tra lại trạng thái HOLDING và hạn giữ chỗ **sau khi lấy đủ khóa**. Cập nhật `sold_quantity`, `Order.PAID` và tạo bản ghi Ticket cùng transaction; phát `OrderPaidEvent` để nối pipeline PDF/email sau commit. Hợp đồng thanh toán đã được triển khai và mô tả trong [SCRUM-22.md](SCRUM-22.md).
- Hủy đơn chuyển HOLDING thành CANCELLED trong transaction có khóa dòng đơn. Không giảm `sold_quantity` hoặc counter Redis để hoàn lại chỗ.
- Khi tích hợp SCRUM-35, cập nhật test để chấp nhận cả `TICKET_BUSY` và `TICKET_SOLD_OUT` trong đợt tranh vé; không mang lại bộ đếm Redis cũ hoặc việc chờ khóa 5 giây. Tổng số lần thành công có thể thấp hơn tồn trong một đợt đồng thời do chính sách trả xung đột ngay.

## Chạy và kiểm tra

Backend: Java 21 (đặt `JAVA_HOME` trỏ đến JDK), cấu hình `.env` theo `ezticket-backend/.env.example`; `docker compose up -d` tại backend nếu dùng PostgreSQL/Redis local, hoặc đặt URL/credentials cho dịch vụ đã có. Redisson dùng một Redis server; cấu hình `REDIS_HOST`, `REDIS_PORT`, `REDIS_DATABASE`, `REDIS_USERNAME`, `REDIS_PASSWORD`, `REDIS_SSL`. Credentials trống được chuyển về null để Redis local không bị gửi AUTH rỗng. Pool 2–16 kết nối, connect/command timeout 2 giây, không retry lệnh khi Redis lỗi.

```powershell
cd ezticket-backend
./mvnw.cmd -B -ntp clean verify
./mvnw.cmd spring-boot:run
```

Kiểm thử tự khởi động PostgreSQL và Redis riêng, port ngẫu nhiên, chạy migration, tắt seed và không dùng database thật của nhóm. Lần đầu cần tải binary từ Maven. Trên Linux/macOS dùng `./mvnw`.

Frontend: copy `.env.example` thành `.env.local`, sau đó:

```powershell
cd ezticket-frontend
npm ci
npm run lint
npm run build
npm run dev
```

CI đã đổi từ bỏ qua test sang `mvn clean verify` và thêm job frontend lint/build.

Các kiểm thử SCRUM-21 bao gồm tranh vé cuối giữa 30 yêu cầu; xung đột từ Redisson client độc lập; lease 600 giây và commit trước unlock; nhiều hạng vé; tính cả số đã bán; mất marker/khóa Redis; lỗi sau SET và lỗi tại DB commit; validation/phân quyền; hết TTL thực (rút xuống 2 giây trong test) trước khi job chạy; dọn lặp lại và không tác động đơn PAID/CANCELLED.

Kết quả chạy local ngày 21/10/2026 trên Windows, JDK 21:

| Kiểm tra | Kết quả |
| --- | --- |
| Backend `./mvnw.cmd -B -ntp clean verify` | PASS: 58 tests, 0 failures/errors/skips; tạo Spring Boot JAR |
| Frontend `npm ci --no-audit --no-fund` | PASS: cài từ lockfile đã sửa |
| Frontend `npm run lint` | PASS: 0 lỗi, còn 93 cảnh báo |
| Frontend `npm run build` | PASS: compile, TypeScript và prerender |
| `git diff --check` | PASS |

Đây là kết quả local; workflow GitHub Actions chưa được chạy trên remote. Kiểm thử failure injection chủ động tạo lỗi Redis/database để xác nhận rollback; log lỗi ở các ca này là dự kiến.
