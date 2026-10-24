# SCRUM-35 — Kiểm thử đặt vé đồng thời, QR và PDF

Tài liệu này mô tả bộ test SCRUM-35 sau khi tích hợp với mô hình nhiều suất diễn
và luồng thanh toán VNPay của `develop`. Bản cập nhật ngày **24/10/2026** thay thế
báo cáo ngày 20/10/2026 vốn kiểm tra một phiên bản backend cũ. Không dùng kết quả
`20/20` hoặc `57/57` của bản cũ để kết luận bản merge hiện tại chạy đúng.

## 1. Phạm vi và hợp đồng nghiệp vụ

### Giữ vé và tồn kho

- `POST /api/v1/bookings/hold` yêu cầu JWT của tài khoản đang hoạt động. Một đơn
  chỉ chứa các hạng vé thuộc **cùng sự kiện và cùng suất diễn**.
- Request có 1–10 dòng, mỗi dòng gồm `ticketTypeId` và `quantity`; giá tiền được
  lấy từ backend. Response có `orderId`, `orderCode`, `status`, `totalAmount`,
  `serverTime` và `expiresAt`; thời gian gửi cho frontend có múi giờ.
- Đơn `HOLDING` giữ vé 600 giây. Tồn khả dụng được tính từ PostgreSQL:
  `total_quantity - sold_quantity - tổng quantity của đơn HOLDING chưa hết hạn`.
- `holding:order:{id}` trong Redis là **string marker có TTL**. Không dùng Redis
  counter để tính tồn kho và không đọc marker này dưới dạng hash.
- Hold, thanh toán VNPay và xác nhận vé miễn phí dùng chung khóa
  `lock:ticket_type:{id}`, lấy theo thứ tự ID tăng dần trước khi mở transaction.
  Redisson `tryLock(0, 600, SECONDS)` trả ngay khi khóa bận. Lease 600 giây giới
  hạn thời gian phục hồi khóa khi tiến trình gặp lỗi; khóa được mở sau transaction,
  không giữ khóa suốt 10 phút khách chọn phương thức thanh toán.
- Khi tranh mua, `409 TICKET_BUSY` và `409 TICKET_SOLD_OUT` đều hợp lệ tùy thời
  điểm xử lý. Retry trong test phải có giới hạn và chỉ retry trường hợp khóa bận.

### Thanh toán và phát hành vé

1. Người mua gọi `POST /api/v1/payments/vnpay/orders/{id}/checkout` để nhận URL
   thanh toán cho đơn của mình.
2. VNPay gọi `GET /api/v1/payments/vnpay/ipn`. Backend kiểm tra HMAC-SHA512,
   merchant, mã tham chiếu, số tiền và trạng thái giao dịch trước khi xử lý.
3. Trong cùng transaction: khóa các hạng vé và đơn, kiểm tra hạn giữ chỗ cùng
   trạng thái suất diễn, tăng `sold_quantity`, chuyển đơn `PAID`, đặt trạng thái
   thanh toán `SUCCEEDED` và tạo đủ bản ghi vé cùng QR. Lỗi sinh QR hoặc lưu vé
   phải rollback cả đơn, tồn kho và vé.
4. Sau commit, worker tạo PDF rồi phát sự kiện gửi email. Worker không chịu
   trách nhiệm tạo bản ghi vé. Lỗi PDF/email không được làm mất giao dịch đã commit.

Không sử dụng `POST /api/v1/orders/{id}/payment` để tự đánh dấu thanh toán thành
công. API này của phiên bản SCRUM-35 cũ đã được loại bỏ. Trang return của trình
duyệt cũng không có quyền tự chuyển đơn sang `PAID`.

IPN phản hồi HTTP 200 theo giao thức VNPay; cần kiểm tra **`RspCode` trong body**:

| RspCode | Ý nghĩa trong test |
|---|---|
| `00` | Đã tiếp nhận và xử lý thông báo hợp lệ |
| `02` | Thông báo trùng cho đơn đã xử lý; không trừ kho hoặc tạo vé lần nữa |
| `99` | Chưa áp dụng được, ví dụ khóa tồn kho đang bận; cổng thanh toán có thể retry |

Một thông báo giao dịch thành công đến sau hạn giữ chỗ vẫn cần ghi nhận thông tin
thanh toán. Backend đặt `REVIEW_REQUIRED`, không lấy vé của người mua khác và
không phát hành vé cho đơn không thể đáp ứng. `RspCode = 00` trong trường hợp này
là xác nhận đã nhận thông báo, không đồng nghĩa đơn đã có vé.

Đơn tổng tiền 0 dùng `POST /api/v1/payments/orders/{id}/confirm-free` của chủ đơn;
không cần giả lập thanh toán VNPay cho vé miễn phí. Bộ kiểm thử hồi quy hiện có
kiểm tra luồng này cùng tính idempotent và rollback khi sinh QR lỗi.

### Soát vé và realtime

- `POST /api/v1/tickets/verify` cần `qrContent` và **`showingId`**; `eventId` là
  tùy chọn. Chỉ tài khoản `ADMIN` được soát vé.
- `POST /api/v1/tickets/{code}/check-in` cần **`showingId`**; `gate` là tùy chọn.
  Check-in cập nhật nguyên tử từ `VALID` sang `USED`, không chấp nhận quét lặp.
- Khi giữ vé, thanh toán, hủy giữ chỗ hoặc hết hạn, backend phát
  `InventoryChangedEvent` trong transaction. Broadcaster gửi trạng thái đã commit
  tới `/topic/events/{eventId}`, có tồn kho tách riêng cho từng suất diễn.
- Hết hạn được kiểm tra bằng `bookingClock` của hệ thống. Job
  `OrderExpiryService.expireOverdueHolds()` cập nhật trạng thái đơn và phát tin
  tồn kho; phép tính tồn kho đã bỏ qua hold hết hạn ngay cả trước khi job chạy.

## 2. Môi trường và dữ liệu kiểm thử

| Thành phần | Cách dùng |
|---|---|
| Java / Spring Boot | JDK 21 / Spring Boot 3.3.5 |
| PostgreSQL | Embedded PostgreSQL qua `io.zonky.test:embedded-postgres:2.2.2` |
| Redis | Embedded Redis qua `com.github.codemonstur:embedded-redis:1.4.3` |
| HTTP | `TestRestTemplate`, server cổng ngẫu nhiên và JWT thật |
| Schema | Flyway chạy các migration thực tế V1–V6 |
| PDF và QR | OpenPDF production; đọc bằng PDFBox 2.0.31, giải mã bằng ZXing 3.5.3 |
| Secret QR test | `test-only-qr-secret`; chỉ dùng trong profile test |
| VNPay | Merchant/secret giả riêng cho test; tự ký IPN HMAC-SHA512 độc lập với production |
| Email trong test SCRUM-35 | Mock `OrderMailService` ở các test thanh toán; D04 không phát sự kiện gửi mail |

`IntegrationTestSupport` khởi động PostgreSQL/Redis tạm và ghi đè datasource,
Redis host/port/username/password/SSL bằng `DynamicPropertySource`. Profile test
không nạp `.env`. Không dùng DB Neon, Redis của developer hoặc VNPay thật.

`DatabaseTestSupport` chờ worker/broadcaster hoàn thành, xóa dữ liệu các bảng
nghiệp vụ bằng `TRUNCATE ... RESTART IDENTITY CASCADE` và xóa Redis DB tạm trước
mỗi test. Fixture phải tạo `EventShowing` rồi gán `TicketType.showing`, phù hợp
ràng buộc `showing_id NOT NULL` và quan hệ với sự kiện trong V5.

`VnpayTestSupport` chia sẻ thao tác checkout và ký/gửi IPN. `PaymentTestSupport`
mock PDF/email cho các regression cần mô phỏng lỗi giao dịch;
`Scrum35TestSupport` giữ PDF/QR thật để kiểm tra nội dung vé. Các helper HTTP trong
SCRUM-35 dùng tên riêng như `getJson` để không ghi đè helper khác kiểu trả về của
`DatabaseTestSupport`.

## 3. Ma trận 23 tình huống SCRUM-35

Đây là **kết quả mong đợi**, không phải khẳng định test đã chạy thành công.
Kết quả chạy thực tế được ghi riêng ở mục 5.

| Mã | Tình huống | Thực hiện và kết quả mong đợi |
|---|---|---|
| TC-A01 | 30 người tranh vé cuối | Gửi 30 hold đồng thời; đúng 1 response `201`, các response còn lại `409 TICKET_BUSY/TICKET_SOLD_OUT`; một đơn giữ vé, `sold = 0`, tồn khả dụng = 0. |
| TC-A02 | 30 người tranh 5 vé | Gửi đồng thời và retry có giới hạn khi `TICKET_BUSY`; đúng 5 đơn giữ được vé; tổng số vé giữ không vượt kho; không có số lượng âm. Không yêu cầu mọi request thắng ngay trong đợt đầu. |
| TC-A03 | Một người bấm giữ vé cuối hai lần | Hai request đồng thời cùng JWT; một request giữ được vé, request còn lại bị từ chối; chỉ có một đơn và không vượt kho. Đây là trường hợp tranh vé cuối, không phải bảo đảm idempotency chung cho mọi lần đặt vé. |
| TC-A04 | 5 đơn thanh toán đồng thời | Tạo 5 hold, checkout cho từng chủ đơn rồi gửi IPN đã ký đồng thời; retry `99`; cuối cùng cả 5 đơn `PAID/SUCCEEDED`, `sold = 5`, đúng 5 vé và tồn khả dụng = 0. |
| TC-A05 | 10 IPN trùng cho một đơn | Gửi cùng IPN đã ký đồng thời; chấp nhận `00/02/99`, retry `99`; chỉ một lần tăng `sold`, đúng một bộ vé, lần replay cuối trả `02`. |
| TC-B01 | Hủy hold hoàn tồn kho | Chủ đơn hủy hold còn hạn; nhận `CANCELLED`, marker được xóa sau commit, tồn kho được giải phóng và người khác giữ được vé. |
| TC-B02 | Hold quá hạn | Đưa hạn giữ về quá khứ bằng thời gian hệ thống, gọi `expireOverdueHolds()`; đơn thành `EXPIRED`, tồn kho khả dụng phục hồi; gọi lại job không xử lý thêm lần nữa. |
| TC-B03 | Checkout sau hạn giữ | Cho hold hết hạn rồi checkout; trả `409 HOLD_EXPIRED`, không trừ kho/không cấp vé. Tồn khả dụng đã phục hồi trước khi job chạy; `expireOverdueHolds()` cập nhật trạng thái đúng một lần. |
| TC-B04 | Hủy đơn đã thanh toán | Thanh toán qua IPN hợp lệ rồi hủy; bị từ chối `INVALID_ORDER_STATUS`; đơn, tồn kho và bộ vé đã phát hành giữ nguyên. |
| TC-B05 | Người khác truy cập đơn | JWT người khác gọi xem và hủy đơn; cả hai bị `403 FORBIDDEN`, dữ liệu đơn không thay đổi. |
| TC-B06 | Admin xem đơn | JWT `ADMIN` xem được đơn của người dùng khác và đúng thông tin chi tiết. |
| TC-C01 | Chữ ký QR đúng HMAC-SHA256 | Phát hành vé qua IPN; tính HMAC độc lập bằng secret test, so với DB; verify kèm `showingId` trả vé hợp lệ. Format là `ticketCode.eventId.epochSec.signature`. |
| TC-C02 | Payload QR bị sửa | Đổi `eventId` trong payload nhưng giữ chữ ký, gửi kèm suất diễn hợp lệ; trả `400 INVALID_SIGNATURE`. |
| TC-C03 | Chữ ký QR bị sửa | Đổi ký tự chữ ký, giữ payload và suất diễn hợp lệ; trả `400 INVALID_SIGNATURE`. |
| TC-C04 | Check-in lặp | Check-in hai lần cùng `showingId`; lần đầu `USED`, lần sau `409 ALREADY_USED`; verify lại cũng báo đã dùng; chỉ một lần ghi nhận soát vé. |
| TC-C05 | Sai sự kiện | QR đúng chữ ký nhưng `eventId` gửi kèm không khớp; trả `400 WRONG_EVENT`. |
| TC-C06 | Vé của tôi | Sau khi thanh toán, `GET /tickets/my` không filter và có `upcoming=true` đều trả đúng vé của chủ sở hữu; người khác không thấy vé này. |
| TC-C07 | QR đúng nhưng sai suất diễn | Tạo thêm suất diễn trong cùng sự kiện; verify và check-in vé của suất đầu bằng `showingId` suất còn lại trả `400 WRONG_SHOWING`; vé vẫn `VALID`. |
| TC-C08 | Bỏ trống suất diễn khi soát vé | Verify và check-in không gửi `showingId` đều trả `400 VALIDATION_ERROR`; không tiêu thụ vé hợp lệ. |
| TC-D01 | Nội dung PDF | Đợi worker hoàn thành PDF, dùng PDFBox đọc text; đúng mã vé, người giữ, tên sự kiện và hạng vé trong DB. |
| TC-D02 | QR trong PDF | Render PDF và giải mã QR bằng ZXing; chuỗi đúng `qr_payload + "." + qr_signature`, chữ ký khớp HMAC độc lập. |
| TC-D03 | QR riêng cho từng vé | Thanh toán đơn 2 vé; có đúng 2 vé với payload và chữ ký khác nhau, không dùng chung mã. |
| TC-D04 | PDF chạy đồng thời với check-in | Dùng hai latch để chặn `QrImageService` sau khi worker đọc vé `VALID`; check-in HTTP và commit `USED`, rồi cho PDF chạy tiếp. `pdf_url` được lưu, trạng thái/thời điểm/cổng/nhân viên soát vé không bị ghi đè; quét lại trả `409 ALREADY_USED`. |

Hai TC-C07/C08 bổ sung cho mô hình nhiều suất diễn. TC-D04 nằm trong
`PdfCheckInConcurrencyIntegrationTest.generatingPdfCannotUndoCommittedCheckIn`,
tách khỏi 22 test trong bốn lớp gốc. Ngoài 23 test trên, các test API đơn hàng
và WebSocket bảo vệ lỗi merge: từ chối đường thanh toán cũ,
kiểm tra request hủy, phân quyền, tồn kho sau hủy, dữ liệu theo suất diễn và
WebSocket khi hủy giữ chỗ. Các regression thanh toán kiểm tra thêm IPN thành công
đến sau hạn giữ hoặc sau khi hủy: ghi nhận `REVIEW_REQUIRED`, không cấp vé và
không lấy tồn kho đã được giải phóng. Danh sách chính xác nằm trong source test
và báo cáo Surefire của lần chạy tương ứng.

## 4. Những khác biệt đã thống nhất với phiên bản SCRUM-35 cũ

| Nội dung cũ | Hành vi hiện tại |
|---|---|
| Tạo đơn `PAID` từ request `paymentMethod=VN_PAY_SANDBOX` | Chỉ IPN VNPay đã xác thực hoặc xác nhận đơn thực sự miễn phí được hoàn tất đơn |
| Sinh vé trong worker sau commit | Bản ghi vé và QR được tạo trong transaction thanh toán; worker chỉ tạo PDF/email |
| Tính tồn kho bằng Redis counter | Tính từ số bán và các order item giữ chỗ chưa hết hạn trong PostgreSQL |
| Đọc `holding:order:{id}` như hash | Redis string marker; không có thao tác cộng/trừ Redis counter |
| Chỉ có event, không gán suất diễn khi tạo fixture | Tạo showing và gán quan hệ đầy đủ trước khi giữ vé |
| Soát vé chỉ cần QR hoặc mã vé | Bắt buộc chọn `showingId` khi verify và check-in |
| Chỉ chấp nhận lỗi sold-out khi tranh mua | Khóa fail-fast có thể trả busy; test kiểm tra cả hai và retry busy khi cần |
| Chờ job để giải phóng tồn kho hết hạn | Truy vấn tồn kho loại hold hết hạn ngay; job cập nhật trạng thái và broadcast |
| Bỏ thời gian hiện tại khỏi query `/tickets/my`, dùng mốc 1970 | Giữ đủ `now` và `upcomingAfter`; JPQL có cast để xử lý tham số thời gian null |
| Báo cáo lỗi lazy-loading email chưa sửa từ phiên bản cũ | Luồng hiện tại dùng `findForMail` và entity graph cho vé; kết quả gửi mail cần xem regression tương ứng, không kế thừa kết luận cũ |

Đợt sửa tích hợp này không thay đổi migration V1–V6 và không import lại dữ liệu
sự kiện. Không chỉnh sửa thư mục dữ liệu Ticketbox gốc.

Các phần sửa để bản merge tích hợp được với `develop`:

| Phần mã nguồn | Thay đổi |
|---|---|
| DTO hold và `BookingException` | Giữ contract mà `BookingService`, frontend và unit test đang sử dụng |
| `GlobalExceptionHandler` | Chỉ giữ một handler cho `BookingException` |
| `TicketsService.listMine` | Truyền đúng các tham số cho query theo thời gian và suất diễn |
| `application.yaml` | Chỉ có một khối `app.booking`; TTL mặc định 600 giây, job hết hạn mặc định 1000 ms |
| `OrderController` | Giữ API xem/hủy đơn; loại endpoint thanh toán tự đánh dấu `PAID` |
| `OrderService` | Dùng DB-held inventory, string marker và sự kiện realtime sau commit; trả thông tin event/showing cùng thời gian có offset |
| `TicketPdfServiceImpl` và `TicketRepository` | Cập nhật riêng `pdf_url` thay vì lưu toàn bộ entity vé đã đọc trước đó, tránh ghi đè trạng thái check-in khi worker PDF chạy đồng thời |
| Service thanh toán/Redis cũ của SCRUM-35 | Loại `PaymentService`, `ReservationService` và scheduler trùng; dùng luồng chung hiện có |
| `pom.xml` | Bỏ khai báo lặp dependency PostgreSQL/Redis/commons-lang3, giữ PDFBox ở test scope và giữ nguyên coverage gate |
| Hạ tầng test | Chia sẻ helper VNPay, khôi phục DB/Redis cô lập và tạo fixture có showing |

Test QR dùng PDF thật đã phát hiện thêm một lỗi tranh chấp: worker đọc vé khi còn
`VALID`, tạo PDF trong lúc nhân viên check-in sang `USED`, rồi lưu entity cũ để
cập nhật đường dẫn PDF. Cách lưu toàn bộ entity có thể ghi lại `VALID`, khiến vé
được check-in thêm lần nữa. Việc cập nhật riêng `pdf_url` phải giữ nguyên trạng
thái, thời điểm, cổng và nhân viên soát vé. Test hồi quy dùng barrier chủ động
dừng quá trình tạo PDF, check-in trước rồi cho worker tiếp tục để kiểm tra đúng
trường hợp này; không làm test xanh bằng cách chờ PDF hoàn thành trước khi soát.

## 5. Kết quả kiểm thử thực tế

Kết quả dưới đây được cập nhật từ các bước kiểm tra ngày **24/10/2026**.
Lần chạy cuối `clean verify` hoàn tất lúc **07:49:00 +07:00**, tổng thời gian
**2 phút 49 giây**. Kết quả lấy từ log Maven và
`ezticket-backend/target/surefire-reports/`.

| Nhóm kiểm tra | Kết quả xác nhận |
|---|---|
| Compile backend production | PASS |
| Unit test và JaCoCo gate (`-Punit-tests clean verify`) | 153/153 PASS, 0 lỗi/thất bại/bỏ qua; JaCoCo gate đạt |
| Nhóm test SCRUM-35 | 23/23 PASS: A5 + B6 + C8 + D4, 0 lỗi/thất bại/bỏ qua |
| Toàn bộ backend (`clean verify`) | 281/281 PASS, 0 lỗi/thất bại/bỏ qua; BUILD SUCCESS |
| Frontend production build | PASS, gồm kiểm tra TypeScript |
| Frontend lint | 0 lỗi, 81 cảnh báo có sẵn |
| Browser test | 16/16 PASS, 23,1 giây; có mock API/STOMP |

153 unit test và 23 test SCRUM-35 là các phần của bộ 281 test backend.
Các test mới còn bao gồm 11 test API đơn hàng và 1 test WebSocket khi hủy giữ chỗ.
Test D04 đã thất bại trước bản sửa PDF với trạng thái bị trả về `VALID`, mất giờ,
cổng và nhân viên check-in; sau bản sửa, test giữ nguyên `USED` cùng toàn bộ thông
tin soát vé và xác nhận lượt quét lại trả `409 ALREADY_USED`.

JaCoCo dùng báo cáo riêng cho unit và toàn bộ suite. Profile unit kiểm tra tối
thiểu 80% line coverage cho `BookingService`, `PaymentTransactionService` và
`HmacQrPayloadCodec`; không loại các test đang lỗi để làm build xanh.

Line coverage của lần chạy unit đã xác nhận:

| Lớp | Line coverage |
|---|---|
| `BookingService` | 98,70% |
| `PaymentTransactionService` | 93,55% |
| `HmacQrPayloadCodec` | 89,36% |

## 6. Chạy lại trên máy và CI

Tại `ezticket-backend`, dùng JDK 21:

```bash
./mvnw -B -ntp -Punit-tests clean verify
./mvnw -B -ntp clean verify
./mvnw -B -ntp -Dtest=ConcurrentBookingTest,OrderLifecycleTest,TicketQrIntegrityTest,TicketPdfIntegrityTest,PdfCheckInConcurrencyIntegrationTest test
```

Windows PowerShell dùng `mvnw.cmd`; đặt danh sách test trong dấu nháy:

```powershell
.\mvnw.cmd -B -ntp -Punit-tests clean verify
.\mvnw.cmd -B -ntp clean verify
.\mvnw.cmd -B -ntp '-Dtest=ConcurrentBookingTest,OrderLifecycleTest,TicketQrIntegrityTest,TicketPdfIntegrityTest,PdfCheckInConcurrencyIntegrationTest' test
```

Tại `ezticket-frontend`:

```bash
npm run lint
npm run build
npm run test:e2e
```

Không cần khởi động Docker, PostgreSQL hoặc Redis riêng để chạy backend test.
Lần đầu Maven có thể cần tải dependency và binary embedded. Không chạy hai lệnh
Maven cùng lúc trong cùng thư mục vì chúng dùng chung `target`.

Workflow `.github/workflows/ci.yml` chạy unit/coverage trước, sau đó toàn bộ
backend và tải báo cáo Surefire/JaCoCo lên artifact. Job frontend kiểm tra lint,
build và browser test. Bộ browser test có mock API/STOMP, nên kết quả browser
không thay thế kiểm thử backend với DB/Redis thật và IPN đã ký.
