# Ban tổ chức, suất diễn và nhập dữ liệu Ticketbox

## 1. Kết quả và phạm vi

EzTicket dùng mô hình `Organizer → Event → EventShowing → TicketType`. Mỗi suất có ngày giờ, trạng thái, giá và tồn kho riêng. Một đơn chỉ được giữ vé của **một suất diễn**. Ngày của `events` là khoảng bao quát các suất; việc bán vé không còn phụ thuộc vào ngày bắt đầu suất đầu tiên.

Các chức năng đã cập nhật:

- Chi tiết/danh sách sự kiện, ban tổ chức, địa chỉ, lịch diễn, mô tả HTML.
- Giữ vé, kiểm tra tồn, thanh toán VNPay, phát hành vé, ngày giờ trên vé/PDF/email và lọc vé sắp diễn.
- Realtime theo topic sự kiện, payload phân biệt từng suất.
- Giao diện chọn suất ở chi tiết và đặt vé, đổi bảng giá/tồn kho theo suất.
- Import dữ liệu thực từ JSON, có thể chạy lại mà không nhân đôi và không đặt lại tồn kho đã bán.

Các trang quản trị đang dùng dữ liệu mock của dự án chưa được chuyển thành CRUD ban tổ chức/suất diễn trong thay đổi này.

## 2. Migration V5 và V6

File: [V5__add_organizers_and_showings.sql](../ezticket-backend/src/main/resources/db/migration/V5__add_organizers_and_showings.sql).

Không sửa V1–V4. V5 chạy trong transaction Flyway, giới hạn chờ khóa DDL 10 giây. Nếu bị khóa quá lâu, migration thất bại và rollback; dừng tiến trình đang giữ transaction dài rồi chạy lại ứng dụng.

V6 giữ nguyên nội dung V1–V5 đã phát hành, bổ sung chính sách sự kiện không còn suất, ràng buộc tiền không âm và bỏ index trùng. Với Neon đang ở V1, xem [hướng dẫn nâng cấp V1 → V6](NANG-CAP-NEON-TU-V1.md).

| Bảng | Thay đổi |
| --- | --- |
| `organizers` | Tên, logo, mô tả, email, điện thoại, ngày tạo; `import_key` duy nhất phục vụ nhập lại |
| `events` | `organizer_id` với `ON DELETE SET NULL`, `address`, `ticketbox_id` duy nhất |
| `event_showings` | Thuộc một event, thời gian, trạng thái OPEN/SOLD_OUT/CLOSED/CANCELLED, khóa nguồn import |
| `ticket_types` | `showing_id NOT NULL`, màu, khu vực, mô tả, mã nguồn Ticketbox; tên duy nhất trong **suất** |
| `categories` | Bổ sung `theatersandart`, `attractionsexperiences`, `others` |

V5 tạo một suất mặc định cho mỗi event cũ, sao chép ngày giờ rồi gắn toàn bộ hạng vé cũ vào suất đó. ID event, hạng vé, đơn hàng, vé điện tử và dữ liệu QR được giữ nguyên.

`ticket_types.event_id` được giữ để tương thích với các truy vấn hiện có. Khóa ngoại ghép `(showing_id, event_id) → event_showings(id, event_id)` ngăn một hạng vé tham chiếu suất của sự kiện khác. Khóa duy nhất `(showing_id, name)` cho phép nhiều suất đều có hạng VIP. PostgreSQL hỗ trợ khóa ngoại ghép tham chiếu tập cột có ràng buộc duy nhất: [tài liệu CREATE TABLE](https://www.postgresql.org/docs/17/sql-createtable.html).

Trigger `trg_showings_event_times` cập nhật khoảng thời gian event khi thêm, đổi giờ hoặc xóa suất:

```text
events.start_time = MIN(showings.start_time)
events.end_time   = MAX(COALESCE(showings.end_time, showings.start_time))
```

Suất không có giờ kết thúc được tính theo giờ bắt đầu khi xác định khoảng bao quát; API vẫn trả `endTime: null` cho suất đó. Từ V6, khi xóa hoặc chuyển suất cuối sang sự kiện khác, sự kiện cũ về **DRAFT** và cả hai mốc giờ về **NULL**, theo phương án A đã chọn. Thêm suất lại sẽ tính lại ngày nhưng không tự công khai sự kiện. JPA cho phép ngày bắt đầu rỗng ở bản nháp; ràng buộc DB yêu cầu ngày bắt đầu với các trạng thái công khai.

V6 cũng thêm `CHECK (unit_price >= 0)` và `CHECK (subtotal >= 0)` cho `order_items`. Index `idx_tickets_code` được bỏ vì ràng buộc UNIQUE trên `ticket_code` đã có index. Các file trong [thư mục migration](../ezticket-backend/src/main/resources/db/migration) định nghĩa toàn bộ cấu trúc; với database trống, Flyway tạo CSDL bằng cách chạy V1–V6 theo thứ tự.

## 3. Entity, repository và nghiệp vụ

Các entity/repository mới nằm dưới `entity/Organizer.java`, `entity/EventShowing.java`, `entity/enums/ShowingStatus.java`, `repository/OrganizerRepository.java`, `repository/EventShowingRepository.java`.

`Event.showings` dùng quan hệ một-nhiều, `Event.organizer` và `TicketType.showing` là nhiều-một. `TicketTypeRepository.findByShowingIdOrderByIdAsc()` lấy các hạng của một suất. DataSeeder cũng tạo suất mặc định trước khi tạo vé cho sự kiện mẫu.

`BookingService` kiểm tra:

1. Người mua còn hoạt động, số lượng hợp lệ và không trùng hạng vé.
2. Toàn bộ hạng vé thuộc cùng sự kiện **và cùng suất**; trả `400 MIXED_SHOWINGS` nếu trộn suất.
3. Event OPEN, suất OPEN và chưa tới giờ bắt đầu. Suất đóng/hủy/quá giờ trả `SHOWING_NOT_OPEN`; suất SOLD_OUT trả xung đột hết vé.
4. Giới hạn mỗi đơn và tồn kho của từng hạng vé.

Redis vẫn khóa theo **ID hạng vé nội bộ**, theo thứ tự tăng dần. Hai suất cùng tên VIP có hai ID khác nhau và không tranh cùng tồn kho. PostgreSQL vẫn khóa hàng `ticket_types` để bảo vệ khi mất khóa Redis. Công thức:

```text
còn bán = tổng số - đã bán - tổng quantity của HOLDING chưa hết hạn
```

Suất đóng/hủy/đã bắt đầu trả `availableQuantity = 0`. Không cộng số vé của các suất để đáp ứng một đơn.

`PaymentTransactionService` kiểm tra lại ngày và trạng thái suất sau khi lấy khóa. Nếu suất bị hủy sau khi checkout nhưng VNPay báo đã thu tiền, đơn chuyển `REVIEW_REQUIRED`, không trừ kho hoặc phát hành vé sai suất. Các cập nhật PAID, kho và vé vẫn chung một transaction.

`TicketsService`, `TicketPdfServiceImpl`, `OrderMailServiceImpl` dùng ngày của `ticket.ticketType.showing`. API vé có thêm `showingId`; `eventTime` là thời gian suất đã mua. Kiểm tra vé hết hạn dùng giờ kết thúc suất; suất hủy được hiển thị/kiểm tra là vé hủy. Bộ lọc `upcoming` cũng xét ngày suất.

## 4. Hợp đồng API và realtime

Các endpoint giữ nguyên:

```text
GET  /api/events
GET  /api/events/by-slug/{slug}
GET  /api/events/{eventId}/inventory
POST /api/v1/bookings/hold
STOMP /ws-ezticket → /topic/events/{eventId}
```

Ví dụ phần dữ liệu chi tiết sự kiện (rút gọn):

```json
{
  "id": 10,
  "address": "10 Tràng Tiền, Hà Nội",
  "organizer": {
    "id": 3,
    "name": "Nhà hát Việt",
    "logoUrl": "https://example.test/logo.png",
    "description": "<p>Giới thiệu</p>",
    "contactEmail": null,
    "contactPhone": null
  },
  "showings": [{
    "id": 100,
    "startTime": "2099-12-01T19:00:00+07:00",
    "endTime": "2099-12-01T22:00:00+07:00",
    "status": "OPEN",
    "salesOpen": true,
    "ticketTypes": [{
      "id": 500,
      "showingId": 100,
      "name": "VIP",
      "price": 150000,
      "totalQuantity": 100,
      "soldQuantity": 2,
      "heldQuantity": 3,
      "availableQuantity": 95,
      "maxPerOrder": 4,
      "status": "OPEN",
      "color": "#e12c22",
      "zone": "A",
      "description": "<p>Ghế ngồi</p>"
    }]
  }]
}
```

`ticketTypes` ở cấp event vẫn được giữ làm danh sách phẳng để tương thích, mỗi phần tử có `showingId`. UI mới dùng `showings[].ticketTypes`. Payload inventory có `showings`, danh sách phẳng và các trường `streamId/revision/asOf/reason` của SCRUM-23. Một câu SQL lấy tất cả suất/hạng/hold trong cùng snapshot PostgreSQL.

`InventoryBroadcaster` tiếp tục phát sau commit, gộp thay đổi và đọc lại tồn kho mới. Giữ vé, thanh toán, hết hạn và import đều phát lên `/topic/events/{eventId}`. Frontend chỉ thay bảng giá của suất đang chọn; số revision cũ không ghi đè trạng thái mới.

Giữ vé không cần thêm tham số `showingId` từ client: backend suy ra từ các `ticketTypeId` và xác thực cùng suất. Không tin một showingId tự khai báo thay cho việc kiểm tra dữ liệu trong DB.

## 5. Frontend

- `types/events.ts`: `Organizer`, `Showing`, hạng vé có `showingId`; `forShowing()` tạo thông tin hiển thị cho suất đã chọn.
- `events-api.ts`: ánh xạ dữ liệu API và placeholder khi chưa có logo/ban tổ chức.
- `components/events/showing-selector.tsx`: lịch và trạng thái từng suất, hiển thị giờ Việt Nam GMT+7.
- `components/events/organizer-card.tsx`: tên, logo, mô tả và liên hệ có trong dữ liệu.
- Chi tiết sự kiện: chọn suất → hiển thị đúng giá, màu, khu vực, mô tả vé → link đặt vé kèm `?showing=ID&tier=ID`.
- Booking: đổi suất xóa lựa chọn số lượng; khi đã giữ vé thì khóa bộ chọn suất. Session storage giữ cả showingId, đơn và deadline; tải lại không tạo đơn mới hoặc gia hạn giữ chỗ.
- Lọc tháng ở danh sách sự kiện xét **mọi suất**, không chỉ ngày suất đầu tiên.

Mô tả Ticketbox chứa HTML và ảnh. Backend làm sạch bằng jsoup ở cả bước import và API trước khi UI render HTML, giữ định dạng/ảnh nhưng loại script, handler sự kiện và URL không được phép. [Tài liệu jsoup Safelist](https://jsoup.org/cookbook/cleaning-html/safelist-sanitizer).

## 6. Quy tắc nhập Ticketbox

Đầu vào: [ticketbox_merged.json](../importDataTicketBox/ticketbox_merged.json). Thư mục dữ liệu nguồn và script `import.js` cũ được giữ nguyên để bạn chỉnh sau. Script PostgreSQL mới nằm trong backend và chỉ đọc dữ liệu nguồn.

Code: [TicketboxImportService.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/importer/TicketboxImportService.java), [TicketboxImportRunner.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/config/TicketboxImportRunner.java).

| Nguồn | Đích / quy tắc |
| --- | --- |
| `orgName`, `orgLogoURL`, `orgDescription` | Organizer; khóa SHA-256 của tên chuẩn hóa để tránh lặp |
| `id` của event | `events.ticketbox_id`; ID EzTicket vẫn do DB sinh |
| `url` | Slug chuẩn hóa + hậu tố `-ticketbox-{id}` để tránh đụng sự kiện local |
| `categoriesV2` | music→am-nhac, sport→the-thao, seminarsworkshops→hoi-thao-workshop; ba danh mục mới giữ slug nguồn |
| `venue`, `address` | Lưu riêng; bóc city từ địa chỉ |
| Các ngày ISO có timezone | Chuyển đúng instant về Asia/Ho_Chi_Minh rồi lưu TIMESTAMP WITHOUT TIME ZONE |
| `showings` | Mỗi phần tử thành một suất nội bộ |
| `ticketTypes` | Mỗi phần tử thành một hạng trong suất, tổng ban đầu 100 |
| Hạng `sold_out` | `sold_quantity=100`, status SOLD_OUT khi tạo mới |
| Hạng `book_now` | `sold_quantity=0`, status OPEN khi tạo mới |
| Các trạng thái chưa mở/đóng bán | CLOSED; không tự bật bán |
| `maxQtyPerOrder`, `color`, `zone`, `description`, `price` | Lưu vào hạng vé; thiếu zone thì DB null, UI dùng tên hạng |

Các ngoại lệ có trong file:

- Một số suất có `id=0`, có cả nhiều suất trong cùng event. Importer không dùng 0 làm khóa duy nhất: dùng khóa băm tập ID hạng vé đã sắp xếp; nếu không có hạng thì dùng ngày bắt đầu. Sắp xếp lại mảng nguồn không tạo suất trùng.
- Event nguồn `25472`, suất `76213574865867`: `endTime` trước `startTime`. Giữ nguyên start, lưu end NULL và ghi cảnh báo. Không tự đoán thời lượng.
- Nguồn không có email/điện thoại BTC trong bộ 69 sự kiện; UI ghi chưa cung cấp thay vì tạo liên hệ giả.
- Toàn bộ suất nguồn từ **24/06/2026 đến 09/08/2026**. Khi chạy ngày 22/10/2026, các suất đã quá ngày sẽ không cho mua. Không thay đổi ngày lịch sử để giả lập mở bán.

Importer chạy **một transaction** cho toàn bộ file và dùng advisory lock ngăn hai import cùng chạy. Lỗi giá/ID/ràng buộc rollback cả lần nhập. Flyway là transaction riêng: nếu import lỗi thì schema đã nâng cấp vẫn tồn tại và có thể chạy lại importer.

Chạy lại cập nhật metadata nhưng giữ `total_quantity`, `sold_quantity` và trạng thái hạng đã tồn tại. Không xóa hạng/suất bị thiếu trong lần nhập mới. Lịch/trạng thái suất chỉ được cập nhật khi chưa có order_item tham chiếu; không di chuyển suất đã có đơn. Những thay đổi lịch hoặc tồn kho của dữ liệu đã giao dịch cần quy trình quản trị riêng.

## 7. Cách chạy trên máy khác

1. Bật PostgreSQL và Redis trong Docker; cấu hình `.env` backend như tài liệu [chạy local](CHAY-LOCAL-DOCKER.md).
2. Dùng JDK 21. Từ thư mục gốc dự án chạy:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\ezticket-backend\scripts\import-ticketbox.ps1 -JavaHome 'C:\Users\Quang\.jdks\temurin-21.0.12.1'
```

Đổi đường dẫn JDK theo máy. `-ExecutionPolicy Bypass` chỉ áp dụng cho tiến trình chạy script này, không sửa chính sách Windows lâu dài. Nếu đã có JAR vừa build từ code hiện tại, thêm `-SkipBuild`. Không dùng SkipBuild với JAR cũ chưa có V5/importer. Có thể chọn nguồn khác bằng `-DataFile 'C:\duong-dan\du-lieu.json'`.

Script tự chuyển working directory về backend, build JAR nếu cần, nạp `.env`, chạy Flyway rồi import qua runner. Nó dùng cổng HTTP ngẫu nhiên và đóng Spring context sau khi hoàn tất. Thành công có dòng `TICKETBOX_IMPORT_OK events=69 ... showings=404 ticketTypes=1336`.

Cách gọi trực tiếp JAR từ thư mục backend:

```powershell
java -jar target/ezticket-backend-0.0.1-SNAPSHOT.jar --server.port=0 --app.seed.enabled=false --spring.jpa.show-sql=false --app.import.ticketbox-file=../importDataTicketBox/ticketbox_merged.json
```

Chạy server bình thường không đặt `app.import.ticketbox-file`, do đó không tự import mỗi lần Run IntelliJ.

3. Run lại backend trong IntelliJ, working directory `ezticket-backend`, JDK 21.
4. Build/cập nhật frontend Docker:

```powershell
cd ezticket-backend
docker compose up -d --build frontend
```

5. Mở `http://localhost:3000/events`. Chọn sự kiện nhiều suất, đổi lịch để xem giá và tồn kho riêng. Các sự kiện mẫu local còn ở tương lai có thể dùng để thử giữ vé.

## 8. Kiểm thử

Backend, từ `ezticket-backend`:

```powershell
.\mvnw.cmd -B -ntp clean verify
```

Ở phiên bản trước V6, 109 test thành công, 0 failure/error/skip; bao gồm migration V4 có dữ liệu → V5, nhập toàn bộ JSON hai lần, rollback import, chống trộn suất, giữ vé song song, callback sau hủy suất, ngày vé đúng suất và WebSocket tách tồn hai suất. V6 bổ sung kiểm thử chính sách nháp/NULL, xóa đồng thời, rollback, giá âm và hai đường nâng cấp từ V1. Test dùng PostgreSQL/Redis tạm, không ghi vào database local hoặc Neon.

Frontend, từ `ezticket-frontend`:

```powershell
npm.cmd run build
$env:CI = 'true'
npm.cmd run test:e2e
```

7 test Playwright thành công: 5 ca realtime/đặt vé cũ và 2 ca thông tin BTC, đổi suất, giá/tồn riêng, xóa lựa chọn cũ và giữ đúng suất khi tải lại. Các test trình duyệt này giả lập API/STOMP; test backend dùng PostgreSQL và WebSocket thật. Build Windows và Docker standalone đều qua TypeScript. Lint: 0 lỗi, còn cảnh báo trong codebase.

GitHub CI dùng cùng `clean verify`, lint, build và Playwright. Cần commit cả `importDataTicketBox/ticketbox_merged.json` vì test import đầy đủ đọc file này. File `.gitignore` ở gốc dự án loại các credential, `.env` và node_modules của thư mục import; bản sao lưu local nằm trong `ezticket-backend/backups` và cũng được gitignore.

## 9. Database local và sao lưu

Trước nâng cấp: Flyway V4, 5 sự kiện mẫu, 0 đơn, 0 vé điện tử.

Bản sao lưu PostgreSQL custom format được tạo trước V5 tại:

```text
ezticket-backend/backups/ezticket-before-v5-20261022-110845.dump
```

Bản sao lưu này được gitignore. Việc phục hồi sẽ thay dữ liệu hiện tại nên chỉ thực hiện chủ động khi cần, không chạy tự động trong importer.

Đã áp dụng V5 vào PostgreSQL Docker thành công (migration khoảng 0,088 giây), sau đó nhập dữ liệu với kết quả:

| Dữ liệu | Đã nhập từ Ticketbox | Tổng gồm dữ liệu mẫu cũ |
| --- | --- | --- |
| Ban tổ chức | 55 | 55 |
| Sự kiện | 69 | 74 |
| Suất diễn | 404 | 409 |
| Hạng vé | 1.336 | 1.346 |

Không có hạng vé gắn sai sự kiện/suất. Có 156 hạng nguồn sold_out được tạo với sold_quantity=100. Import ghi 26 cảnh báo dữ liệu: 25 suất thiếu mã nguồn hợp lệ và một giờ kết thúc sai; các trường hợp này đều được xử lý theo quy tắc ở trên.

Đã kiểm tra trực tiếp frontend Docker với API PostgreSQL thật: sự kiện APL 2026 có 14 suất, đổi suất cập nhật đúng hạng vé, hiển thị ban tổ chức, kết nối STOMP thật và chặn mua suất quá ngày. Trình duyệt không có lỗi JavaScript. Backend cũng khởi động thành công với `spring.jpa.hibernate.ddl-auto=validate`.
