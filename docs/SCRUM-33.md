# SCRUM-33 — Dashboard doanh thu và danh sách khách tham dự Excel

Nhánh triển khai: `feature/SCRUM-33-admin-dashboard-excel`.

Dashboard lấy số liệu từ PostgreSQL đang dùng của ứng dụng. API quản trị được bảo
vệ bởi quyền `ADMIN`; dữ liệu biểu đồ, bảng và Excel cùng sử dụng mô hình
sự kiện → suất diễn → hạng vé hiện có. Phần này không thay migration V1–V6 và
không nạp hoặc sửa dữ liệu trong các thư mục import.

## 1. Quy tắc tính số liệu

| Số liệu | Cách tính |
|---|---|
| Doanh thu trong kỳ | Tổng `order_items.subtotal` của đơn `PAID`, có `payment_status=SUCCEEDED` hoặc trạng thái thanh toán NULL của dữ liệu cũ |
| Đơn đã thanh toán | `COUNT(DISTINCT orders.id)` trong cùng phạm vi và điều kiện doanh thu |
| Vé phát hành trong kỳ | Số bản ghi `tickets` thuộc các đơn đủ điều kiện ở trên |
| Vé đã check-in trong kỳ | Các vé trong tập trên có trạng thái lưu `USED` |
| Vé đã bán hiện tại | Tổng `ticket_types.sold_quantity` của các suất chưa `CANCELLED` |
| Sức chứa hiện tại | Tổng `ticket_types.total_quantity` của các suất chưa `CANCELLED` |
| Tỷ lệ lấp đầy hiện tại | `vé đã bán / sức chứa × 100`, làm tròn hai chữ số; sức chứa 0 trả 0 |
| Đơn cần đối soát | Đơn có `payment_status=REVIEW_REQUIRED` trong kỳ và phạm vi được chọn |

Giá tiền dùng snapshot `unit_price` và `subtotal` trong dòng đơn, không lấy lại
giá hiện tại từ hạng vé. Số bán là snapshot tồn kho, tách biệt với số vé phát hành
trong kỳ. Vì dữ liệu nhập có thể có số bán từ nguồn ngoài, tỷ lệ lấp đầy có thể
lớn hơn 0 trong khi hệ thống chưa có đơn thanh toán trong khoảng ngày đang xem.

`HOLDING`, `PENDING`, `CANCELLED`, `EXPIRED`, thanh toán thất bại và giao dịch
`REVIEW_REQUIRED` không được cộng vào doanh thu. Vé miễn phí có doanh thu 0,
nhưng vẫn tăng số đơn và số vé đã phát hành. Dữ liệu cũ `PAID` với trạng thái
thanh toán NULL được tính; nếu thiếu `paid_at`, ngày báo cáo dùng `created_at`.

Ngày được hiểu theo `bookingClock` ở `Asia/Ho_Chi_Minh`. Bộ lọc từ ngày A đến B
lấy từ A 00:00 đến trước B+1 00:00. Biểu đồ có đủ từng ngày trong khoảng, ngày
không có doanh thu trả 0. Số tiền được cộng bằng PostgreSQL `NUMERIC` và Java
`BigDecimal`. Tỷ lệ tổng là tỷ lệ của tổng số bán trên tổng sức chứa, không lấy
trung bình tỷ lệ của từng sự kiện.

Các truy vấn tiền, tồn kho và vé được tổng hợp riêng để tránh nhân doanh thu khi
một đơn có nhiều dòng hoặc nhiều vé. Dashboard chạy trong transaction chỉ đọc
với mức cô lập `REPEATABLE_READ`. Trạng thái hoàn tiền chưa có sổ giao dịch riêng
trong mô hình hiện tại; báo cáo phản ánh đơn đã thanh toán theo các quy tắc trên.

## 2. API dashboard

Hai prefix `/api/v1/admin` và `/api/admin` cùng được hỗ trợ. Các ví dụ dưới đây
dùng prefix có phiên bản. Gọi bằng JWT của tài khoản ADMIN đang hoạt động.

```http
GET /api/v1/admin/dashboard?from=2026-10-01&to=2026-10-31&eventId=12&showingId=34
Authorization: Bearer <access_token>
```

Không truyền ngày: lấy 30 ngày gần nhất, bao gồm hôm nay. Chỉ truyền `to`: lấy
30 ngày kết thúc ở ngày đó. Khoảng biểu đồ tối đa 366 ngày. Ngày đảo thứ tự,
ID không dương và suất không thuộc sự kiện trả 400; ID không tồn tại trả 404.
Nếu chỉ chọn `showingId`, backend tự xác định sự kiện của suất.

Response dùng envelope `ApiResponse` hiện có. `data` gồm:

```text
generatedAt, from, to
summary
  totalRevenue, paidOrders, ticketsSold, totalCapacity, occupancyRate
  issuedTickets, checkedInTickets, reviewRequiredOrders
dailyRevenue[]
  date, revenue, paidOrders, tickets
events[]
  eventId, title, slug, bannerUrl, venue, city, status
  revenue, paidOrders, ticketsSold, totalCapacity, occupancyRate
  issuedTickets, checkedInTickets, showingCount
eventOptions[]
  id, title, slug, status, bannerUrl, venue, city, organizerName
  showings[]: id, startTime, endTime, status
    ticketTypes[]: id, name, price, totalQuantity, soldQuantity
      heldQuantity, availableQuantity, maxPerOrder, status
```

`eventOptions` chứa danh mục đầy đủ để người quản trị đổi bộ lọc. Bảng `events`
và summary được giới hạn theo sự kiện/suất đang chọn. Ngày áp dụng cho doanh thu,
đơn, phát hành vé và check-in; tồn kho và tỷ lệ lấp đầy là trạng thái hiện tại.

`heldQuantity` lấy từ tổng dòng đơn `HOLDING` chưa hết hạn trong PostgreSQL;
`availableQuantity = max(0, total - sold - held)`. Redis không phải nguồn số liệu
thống kê tồn kho. Endpoint `/api/admin/stats` cũ tiếp tục trả số liệu thật
`totalEvents`, `totalTicketsSold`, `totalRevenue` và `systemStatus`.

## 3. Danh sách khách và xuất Excel

```http
GET /api/v1/admin/attendees?eventId=12&showingId=34&page=0&size=20
GET /api/v1/admin/attendees/export?eventId=12&showingId=34
```

Mỗi dòng là **một vé đã phát hành** của đơn đã thanh toán theo điều kiện ở mục 1.
Một người mua nhiều vé có nhiều dòng. Vé hiện đã hết hạn hoặc bị hủy vẫn xuất
hiện cùng trạng thái tương ứng để người quản trị có danh sách đầy đủ; file không
thay cho bước xác thực/check-in ở cổng.

Danh sách JSON trả `content`, `totalElements`, `totalPages`, `number`, `size`.
Trang bắt đầu từ 0; kích thước từ 1 đến 100. Các trường gồm mã vé, tên người giữ,
tên/email/điện thoại người mua, sự kiện, suất diễn, hạng vé, mã đơn, đơn giá
snapshot, trạng thái, giờ check-in và giờ thanh toán. Không trả QR payload,
chữ ký QR, access token hoặc thông tin bí mật từ cổng thanh toán.

`from` và `to` tùy chọn ở cả hai endpoint; nếu không truyền thì lấy **toàn bộ
thời gian**. Bộ lọc ngày mặc định của biểu đồ không tự giới hạn danh sách khách.
Excel không dùng `page`/`size` và không bị cắt ở 100 dòng hay một trang giao diện.

File `.xlsx` được tạo bằng Apache POI SXSSF:

- Đọc vé theo khóa `tickets.id` tăng dần, mỗi batch 500 dòng; giữ 100 dòng trên
  bộ nhớ ghi workbook. Không tải toàn bộ danh sách khách thành một mảng lớn.
- Khi vượt giới hạn dòng của một sheet Excel, tạo sheet tiếp theo và lặp header.
- Header tiếng Việt, cố định dòng đầu, bộ lọc cột, độ rộng phù hợp, định dạng tiền
  và ngày. Số điện thoại và mã vé là chuỗi để giữ số 0 đầu.
- Nội dung do người dùng nhập luôn dùng ô kiểu chuỗi. Tên bắt đầu bằng `=` không
  biến thành công thức Excel. Đơn giá và ngày dùng kiểu dữ liệu tương ứng.
- Có sheet thông tin về phạm vi, số vé, giờ xuất và múi giờ. File tạm SXSSF được
  đóng/dọn bằng `try-with-resources` và `dispose`.
- Response có MIME XLSX, `Content-Disposition: attachment`, `Cache-Control:
  no-store` và `X-Content-Type-Options: nosniff`.

Controller xác thực bộ lọc trước khi đặt header và ghi file. File được ghi trực
tiếp vào `HttpServletResponse` trong request đã đi qua guard ADMIN. Cách này vẫn
ghi workbook ra OutputStream với bộ nhớ giới hạn và giữ nguyên ngữ cảnh xác
thực; không tạo một lượt ASYNC redispatch khi response đã commit. `SecurityConfig`
không bị nới quyền để phục vụ download. Người chưa đăng nhập nhận 401, USER nhận
403 ở cả endpoint JSON và Excel.

POI dùng phiên bản 5.5.1 đã xác minh từ [kho phát hành Apache](https://archive.apache.org/dist/poi/release/src/).
`commons-lang3` 3.20.0 được giữ ở compile/runtime để phục vụ thư viện nén của POI,
thay vì chỉ có trong test. Tham khảo [hướng dẫn SXSSF](https://poi.apache.org/components/spreadsheet/how-to.html#sxssf)
và [API SXSSFWorkbook](https://poi.apache.org/apidocs/dev/org/apache/poi/xssf/streaming/SXSSFWorkbook.html).

## 4. File triển khai và cách tự thực hiện

1. Tạo các record DTO trong `dto/admin`: response dashboard, khách và phân trang.
2. Viết `AdminReportFilter` để tạo điều kiện SQL có bind parameter; chỉ ghép các
   đoạn SQL cố định của chương trình, không ghép chuỗi người dùng vào câu query.
3. `AdminReportRepository` dùng `NamedParameterJdbcTemplate`: tiền từ dòng đơn,
   tồn từ hạng vé/suất, phát hành từ bảng vé, danh mục từ event/showing/ticket type.
4. `AdminReportService` xác thực bộ lọc, ghép các kết quả aggregate và bù ngày trống.
5. `AdminAttendeeExcelService` ghi batch và tạo workbook có kiểu ô/định dạng rõ ràng.
6. Thay stub trong `AdminController`, dùng guard ADMIN hiện tại cho cả hai prefix.
7. Frontend gọi API có session/token, hiển thị loading/lỗi/rỗng, lọc ngày/sự kiện/
   suất; nút Excel tải binary qua cùng cơ chế xác thực và refresh token.

Phần danh sách đơn quản trị có các file `AdminOrdersController`,
`AdminOrderQueryService`, `AdminOrderPageResponse` riêng. Các API này chỉ đọc đơn
thật; việc đánh dấu PAID vẫn thuộc callback VNPay hoặc xác nhận vé miễn phí.

## 5. Kiểm thử

`AdminReportsIntegrationTest` dùng HTTP thật, JWT thật và PostgreSQL/Redis tạm:
phân quyền 401/403, dữ liệu rỗng, snapshot tiền, tránh nhân dòng, miễn phí/legacy/
review, ranh giới ngày, phạm vi suất/sự kiện, giữ vé chưa hết hạn, bộ lọc sai,
phân trang và xuất **507 vé** qua hơn một batch. File được mở lại bằng
`XSSFWorkbook` để kiểm tra header, kiểu ô, Unicode, công thức, điện thoại, ngày,
đóng băng header và đủ tất cả các dòng.

Tại `ezticket-backend`, JDK 21:

```powershell
.\mvnw.cmd -B -ntp '-Dtest=AdminReportsIntegrationTest,AdminOrdersIntegrationTest' test
.\mvnw.cmd -B -ntp -Punit-tests clean verify
.\mvnw.cmd -B -ntp clean verify
```

Trên Linux/macOS thay `mvnw.cmd` bằng `./mvnw`. Các test tự tạo dịch vụ tạm; không
dùng DB Neon hoặc Redis đang chạy của developer.

| Kiểm tra | Kết quả lần chạy cuối |
|---|---|
| Backend compile | Pass, nằm trong `clean verify` |
| Test báo cáo/Excel/đơn quản trị | 16/16 pass |
| Unit test và coverage gate | 153/153 pass; JaCoCo đạt toàn bộ ngưỡng |
| Toàn bộ backend | 297/297 pass, `clean verify` thành công |
| Frontend production build | Pass |
| Frontend lint | 0 lỗi; 4 cảnh báo `@next/next/no-img-element` ở ảnh banner/logo sự kiện |
| Playwright browser suite | 21/21 pass, gồm 5 test admin và 1 kiểm tra menu mobile/overflow |

Các kiểm thử dùng dữ liệu giả lập và service tạm; không ghi dữ liệu vào Neon.
Báo cáo JUnit nằm trong `ezticket-backend/target/surefire-reports/`.
