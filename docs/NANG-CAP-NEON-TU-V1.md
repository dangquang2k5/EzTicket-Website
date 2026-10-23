# Nâng cấp Neon từ V1 lên V6

Neon hiện đã có cấu trúc V1 theo xác nhận của bạn. Code mới cần nâng cấp theo thứ tự **V2 → V3 → V4 → V5 → V6**. Giữ nguyên V1–V5, thêm V6; dùng Flyway để áp dụng các migration còn thiếu.

## 1. Nội dung V6

File: [V6__draft_events_and_order_price_checks.sql](../ezticket-backend/src/main/resources/db/migration/V6__draft_events_and_order_price_checks.sql).

- Xóa suất cuối hoặc chuyển suất cuối sang sự kiện khác: sự kiện cũ chuyển DRAFT, `start_time` và `end_time` đều NULL.
- Sự kiện nháp có thể chưa có ngày. Sự kiện OPEN/CLOSED/ENDED vẫn bắt buộc có `start_time`; không được có ngày kết thúc nếu chưa có ngày bắt đầu.
- Thêm suất lại sẽ tính lại khoảng thời gian nhưng không tự mở bán sự kiện nháp. Việc công khai cần thao tác chuyển trạng thái rõ ràng.
- Những sự kiện không còn suất nhưng đang giữ ngày cũ từ V5 được đưa về nháp và xóa ngày trong quá trình nâng cấp.
- Thêm `CHECK (unit_price >= 0)` và `CHECK (subtotal >= 0)` cho `order_items`.
- Bỏ index dư `idx_tickets_code`; unique index từ `tickets.ticket_code UNIQUE` vẫn được giữ.

V6 không tự sửa giá trị tiền trong đơn cũ. Nếu dữ liệu cũ có giá âm, migration sẽ rollback và báo lỗi để dữ liệu được kiểm tra trước khi chạy lại.

## 2. Kiểm tra lịch sử Flyway trong Neon

Chạy SQL chỉ đọc trong Neon SQL Editor:

```sql
SELECT to_regclass('public.flyway_schema_history') AS history_table;
```

Nếu kết quả là `flyway_schema_history`, xem tiếp:

```sql
SELECT installed_rank, version, description, type, success
FROM public.flyway_schema_history
ORDER BY installed_rank;
```

Chọn đúng trường hợp bên dưới dựa vào kết quả thực tế.

## 3. Trường hợp A: V1 đã được Flyway ghi nhận

Nếu lịch sử có V1 thành công, cấu hình backend trỏ đến đúng Neon và khởi động backend. Flyway sẽ tự chạy V2–V6 còn thiếu.

Trong `ezticket-backend/.env`:

```properties
DB_URL=jdbc:postgresql://<NEON_HOST>:5432/<TEN_DATABASE>?sslmode=require
DB_USERNAME=<TAI_KHOAN_NEON>
DB_PASSWORD=<MAT_KHAU_NEON>
```

Dùng host/database/tài khoản của nhánh Neon muốn nâng cấp. Kiểm tra các biến môi trường trong IntelliJ nếu chúng ghi đè `.env`. Working directory của Run Configuration là thư mục `ezticket-backend`.

Không đặt baseline 6 cho database V1. Lịch sử hiện có phải được giữ để Flyway thực thi các migration V2–V6.

## 4. Trường hợp B: bạn đã chạy SQL V1 thủ công, chưa có lịch sử Flyway

Chỉ áp dụng khi cấu trúc hiện tại đúng với [V1__init_schema.sql](../ezticket-backend/src/main/resources/db/migration/V1__init_schema.sql) và chưa có bảng lịch sử Flyway.

Trong Environment variables của IntelliJ, ở lần Run đầu để nâng cấp, thêm:

```properties
SPRING_FLYWAY_BASELINE_ON_MIGRATE=true
SPRING_FLYWAY_BASELINE_VERSION=1
```

Khi đó Flyway ghi nhận trạng thái ban đầu là **V1** và chạy tiếp V2–V6. Sau khi thành công, có thể bỏ hai biến cấu hình một lần này; lịch sử đã được lưu trong database.

Không dùng `BASELINE_VERSION=6` ở đây: cấu trúc V1 chưa có các thay đổi của V2–V6. Baseline chỉ ghi nhận điểm bắt đầu, không tạo các bảng/cột còn thiếu. [Tài liệu Flyway về baseline](https://documentation.red-gate.com/fd/flyway-baseline-on-migrate-setting-277578974.html).

## 5. Kiểm tra sau nâng cấp

```sql
SELECT version, description, type, success
FROM public.flyway_schema_history
ORDER BY installed_rank;

SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;

SELECT constraint_name, check_clause
FROM information_schema.check_constraints
WHERE constraint_schema = 'public'
  AND constraint_name IN (
    'chk_events_schedule_presence',
    'chk_order_items_unit_price',
    'chk_order_items_subtotal'
  );
```

Kỳ vọng: V6 thành công, có đủ 9 bảng nghiệp vụ và 3 ràng buộc mới. Các đơn/vé cũ được giữ nguyên ID; V5 tạo suất mặc định cho sự kiện cũ.

V6 tự áp dụng chính sách DRAFT/NULL khi suất cuối bị xóa; những suất có hạng vé đã được đơn hàng/vé tham chiếu vẫn chịu các khóa ngoại bảo vệ dữ liệu giao dịch.

## 6. Tạo database mới bằng Flyway

Các file trong [thư mục migration](../ezticket-backend/src/main/resources/db/migration) là nguồn định nghĩa cấu trúc CSDL. Với database/schema public trống, chạy backend để Flyway thực thi lần lượt **V1–V6**, tạo các bảng, quan hệ, index và trigger. Không cần baseline cho database trống.

| Tình trạng | Cách dùng |
| --- | --- |
| Neon đã có V1 và có lịch sử Flyway | Chạy backend, Flyway áp dụng V2–V6 |
| Neon đã chạy V1 thủ công, chưa có lịch sử | Baseline 1, sau đó áp dụng V2–V6 |
| Database trống, muốn để Flyway tạo toàn bộ | Chạy backend để thực thi V1–V6 |

Các kiểm thử nâng cấp dùng PostgreSQL tạm. Việc sửa code và tạo file không tự thay đổi database Neon; chỉ khi chạy backend trỏ đúng Neon thì Flyway mới thực thi migration trên đó.

## 7. Kết quả kiểm thử

Đã chạy `mvnw.cmd -B -ntp clean verify`: **246 test, 0 failure, 0 error, 0 skip**, đóng gói backend thành công sau SCRUM-30. Xem [kết quả và cách chạy SCRUM-30](SCRUM-30.md).

- `SchemaUpgradeV6Test`: 4 ca cho V1 có lịch sử, V1 chạy thủ công/baseline 1, sửa ngày cũ còn sót từ V5 và rollback khi có giá âm.
- `DraftEventScheduleIntegrationTest`: 5 ca cho JPA lưu nháp chưa có ngày, xóa suất cuối/ẩn API công khai, chuyển suất, rollback và xóa đồng thời.
- `FlywaySchemaTest`: tạo CSDL bằng V1–V6, kiểm tra ràng buộc hạng vé theo suất, chính sách nháp khi xóa suất cuối, giá đơn hàng không âm và chạy lại Flyway không áp dụng trùng migration.

Các kiểm thử giữ vé, thanh toán, rollback, nhập Ticketbox và WebSocket hiện có cũng đạt trong bộ kiểm thử tổng thể.
