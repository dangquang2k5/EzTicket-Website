# SCRUM-30 — JUnit 5, Mockito và các lỗi nền tảng

Nhánh: `feature/SCRUM-30-regression-unit-tests`, tạo từ `origin/develop` ở commit `797b729` sau khi PR #27 được gộp.

Công việc gồm hai phần: sửa các lỗi đã xác nhận trong báo cáo rà soát, sau đó hoàn thiện unit test cho tính tiền, kiểm tra/trừ tồn kho và QR. Test tích hợp kiểm tra thêm transaction và hành vi HTTP; test trình duyệt kiểm tra các luồng frontend đã thay đổi.

## 1. Các lỗi đã sửa

| Vấn đề | Cách sửa |
|---|---|
| Menu soát vé dẫn đến màn hình mô phỏng | Menu mở `/admin/scan`; `/admin/scanner` chuyển hướng về cùng trang thật. Chỉ hiển thị thành công sau API check-in thành công |
| Vé của suất khác có thể được check-in | Bắt buộc `showingId` ở verify và check-in; đối chiếu tại service và câu UPDATE nguyên tử |
| Email lỗi lazy loading | Query email tải đủ `event`, `ticketType`, `ticketType.showing`; kiểm tra các vé thuộc cùng đơn trước khi gửi |
| Token cũ giữ quyền khi tài khoản đã bị khóa/hạ quyền | Filter đọc trạng thái và role hiện tại trong DB. Tài khoản khóa/xóa không được xác thực; role cũ trong token không cấp quyền cao hơn DB |
| Lọc trạng thái vé khác với dữ liệu trả về | Query lọc theo trạng thái hiệu lực trước khi phân trang và đếm tổng; cùng quy tắc với DTO |
| Vé miễn phí giữ được nhưng không hoàn tất được | Thêm xác nhận đơn miễn phí; dùng chung phần kiểm tra tồn và phát hành vé trong transaction |
| Danh sách bị cắt ở 100 sự kiện | API hỗ trợ `page`/`size`; frontend lấy tiếp các trang. Danh sách ưu tiên sự kiện còn suất mở bán |
| Xử lý giờ phụ thuộc múi giờ máy chủ | Dùng `bookingClock` Việt Nam cho kiểm tra sắp diễn/check-in/seed; DTO vé trả thời gian có offset |
| Quay về từ VNPay hiện JSON | Request HTML được xác minh rồi redirect về trang kết quả frontend; JSON vẫn hỗ trợ cho client yêu cầu `application/json` |
| “Vé của tôi” chỉ hiện 10 vé | Thêm chuyển trang, tổng số vé và lọc trạng thái CANCELLED; đổi bộ lọc trở về trang đầu |
| Access token hết hạn nhưng UI vẫn giữ phiên cũ | Refresh chủ động trước hạn hoặc khi API trả 401; gộp các refresh đồng thời, retry tối đa một lần, xóa phiên khi refresh bị từ chối |

Phản hồi refresh đến sau khi đăng xuất không được khôi phục phiên. Kết quả poll HOLDING đến muộn cũng không được ghi đè trạng thái PAID/SUCCEEDED mà giao diện đã xác nhận.

Không sửa migration V1–V6 hoặc dữ liệu trong `importDataTicketBox`. Các đề xuất tăng ràng buộc/index CSDL trong báo cáo rà soát là công việc riêng; lượt này sửa các lỗi chức năng mà không thay đổi cấu trúc DB. Quy tắc giờ mở cổng và thời điểm hết hạn của suất có `end_time=NULL` vẫn cần quy định nghiệp vụ nếu muốn thay đổi.

## 2. Hợp đồng API cần biết

**Verify QR** — ADMIN, `POST /api/v1/tickets/verify`:

```json
{
  "qrContent": "<nội dung đầy đủ của QR có chữ ký>",
  "eventId": 1,
  "showingId": 11
}
```

`showingId` bắt buộc; `eventId` là bộ lọc bổ sung. Sai suất trả `400 WRONG_SHOWING`. Thiếu suất hoặc ID không dương trả 400. Nội dung UUID đơn lẻ không thay thế cho QR có chữ ký.

**Check-in** — ADMIN, `POST /api/v1/tickets/{code}/check-in`:

```json
{ "showingId": 11, "gate": "A1" }
```

`gate` tùy chọn, tối đa 50 ký tự. UPDATE yêu cầu vé VALID, đúng suất, suất chưa hủy và chưa qua giờ kết thúc nếu có giờ kết thúc. Chỉ một request đồng thời đổi được VALID → USED. Lượt quét lại trả 409.

**Vé miễn phí** — chủ đơn, `POST /api/v1/payments/orders/{orderId}/confirm-free`:

- Lấy giá và tổng tiền từ DB; chỉ chấp nhận tổng bằng 0. Request không nhận giá hay số lượng mới.
- Khóa các hạng vé theo thứ tự ID bằng Redis trước khi mở transaction, sau đó khóa dòng PostgreSQL và đơn.
- Xác minh chủ đơn còn hoạt động, hạn giữ chỗ, snapshot dòng đơn, suất diễn và phần tồn còn lại sau các hold khác.
- Thành công: đơn `PAID`, `paymentStatus=SUCCEEDED`, `paymentMethod=FREE`, có `paidAt`; trừ tồn và phát hành UUID/QR trong cùng transaction.
- Không tạo giao dịch ngân hàng giả: `paymentRef` và `paymentRequestRef` vẫn NULL.
- Gọi lại cùng đơn đã xác nhận trả lại kết quả; không tăng số bán hay phát hành vé lần hai. Lỗi phát hành vé rollback toàn bộ.
- Hoạt động khi VNPay đang tắt. Đơn có tổng dương không thể dùng endpoint này để bỏ qua thanh toán.

**Danh sách sự kiện:** `GET /api/events?page=0&size=100`. Response giữ dạng `data: []` để tương thích; trang bắt đầu từ 0, size từ 1 đến 100. Frontend đọc tiếp đến trang ngắn hơn size.

**Thời gian:** `eventTime`, `checkedInAt`, `checkInAt` trong DTO vé dùng ISO 8601 có offset `+07:00`. Response giữ vé dùng trường `serverTime`, `expiresAt` theo DTO backend.

**Khóa tài khoản:** token của tài khoản LOCKED hoặc đã xóa không được xác thực, API được bảo vệ trả 401. Tài khoản ACTIVE thiếu quyền trả 403; endpoint đăng nhập/refresh vẫn trả 403 cho tài khoản bị khóa.

**VNPay return:** trình duyệt nhận 303 về `PAYMENT_RESULT_URL?order=<id>`. Giá trị mặc định là `http://localhost:3000/payments/result`; biến cấu hình nằm trong `.env.example`. Địa chỉ kết quả là cấu hình tin cậy, không lấy từ callback. Return chỉ xác minh và điều hướng; chỉ IPN hợp lệ được ghi nhận thanh toán. Trang kết quả đọc trạng thái qua API có xác thực/quyền sở hữu.

## 3. Unit test SCRUM-30

| Nhóm | Test chính | Nội dung |
|---|---|---|
| Tính tiền/giữ vé | [BookingServiceTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/service/booking/BookingServiceTest.java) | BigDecimal với giá thập phân, nhiều hạng vé, giá 0, số lớn; snapshot giá; trừ hold đang hoạt động; biên tồn; dữ liệu không hợp lệ; trạng thái đóng/hủy; chống trộn suất |
| Trừ kho/thanh toán | [PaymentTransactionServiceTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/service/payment/PaymentTransactionServiceTest.java) | Trừ đúng số lượng, vé cuối, giá catalog thay đổi, sai tiền, callback lặp, thiếu vé phát hành, snapshot sai, hết hạn giữ, tồn thuộc người khác, đối soát, xác nhận miễn phí |
| Đơn vị tiền VNPay | [VnpayAmountTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/service/payment/VnpayAmountTest.java) | Chuyển đơn vị chính xác; chặn giá trị 0/âm, thập phân không biểu diễn được và tràn giới hạn |
| HMAC QR | [HmacQrSecurityTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/service/qr/HmacQrSecurityTest.java) | Chữ ký mẫu độc lập, Clock cố định, sửa payload/chữ ký, ID lỗi, UUID lỗi, phần dữ liệu thừa và giới hạn BIGINT |
| Ảnh QR | [QrImageServiceTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/service/qr/QrImageServiceTest.java) | PNG hợp lệ, kích thước tối thiểu; dùng ZXing đọc lại PNG ra đúng nội dung QR đã ký |
| Xác thực | [JwtAuthenticationFilterTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/security/JwtAuthenticationFilterTest.java) | Role hiện tại, khóa/xóa tài khoản, từ chối refresh token làm access token, lỗi token khi parse lại |

Các test JUnit 5/Mockito hiện có cho phát hành vé, soát vé, seed, PDF và email vẫn được giữ. Các dependency được mock để kiểm tra quyết định nghiệp vụ; unit test không chứng minh được rollback DB chỉ bằng việc kiểm tra object Java. Phần đó được kiểm tra bằng test tích hợp thật.

Trong quá trình bổ sung test, phát hiện và sửa thêm parser QR: `String.split` mặc định bỏ đoạn rỗng cuối nên QR nối thêm dấu chấm có thể vẫn hợp lệ. Parser hiện giữ các đoạn rỗng, yêu cầu đúng bốn phần, UUID chuẩn, ID hợp lệ và chữ ký base64url đúng định dạng.

## 4. Cách chạy và xem coverage

Mở terminal tại `ezticket-backend`, dùng JDK 21:

```powershell
# JUnit 5/Mockito; không cần bật Docker, PostgreSQL, Redis hoặc SMTP.
.\mvnw.cmd -B -ntp -Punit-tests clean verify

# Toàn bộ test, gồm PostgreSQL và Redis tạm do test tự khởi động.
.\mvnw.cmd -B -ntp clean verify
```

Linux/macOS thay `mvnw.cmd` bằng `./mvnw`. Lần đầu Maven cần tải dependency; các test không dùng DB_URL hay Redis đang vận hành của bạn.

- Unit coverage: `ezticket-backend/target/site/jacoco-unit/index.html`.
- Coverage toàn bộ: `ezticket-backend/target/site/jacoco/index.html`.
- Kết quả JUnit: `ezticket-backend/target/surefire-reports/`.

JaCoCo 0.8.14 tạo báo cáo HTML/XML/CSV. Profile `unit-tests` chỉ chạy test trong các package `service`, `security`, `config`; không khởi động Spring context hay PostgreSQL/Redis. Profile kiểm tra tối thiểu **80% line coverage** cho từng lớp `BookingService`, `PaymentTransactionService`, `HmacQrPayloadCodec`. Chỉ số này áp dụng cho ba lớp trọng tâm, không đại diện cho coverage của toàn bộ backend. [Tài liệu JaCoCo Maven](https://www.jacoco.org/jacoco/trunk/doc/maven.html), [coverage check](https://www.jacoco.org/jacoco/trunk/doc/check-mojo.html).

Lệnh `clean` xóa báo cáo cũ trong `target`. CI tải unit coverage lên artifact trước khi chạy clean cho bộ tích hợp; sau đó tải coverage tổng và báo cáo JUnit lên artifact riêng.

Frontend, tại `ezticket-frontend`:

```powershell
npm.cmd run lint
npm.cmd run build
# Mở frontend trước; cấu hình Playwright local mặc định truy cập localhost:3000.
npm.cmd run test:e2e
```

CI tự mở Next.js ở cổng 3100 và dùng Chromium. Windows local mặc định dùng Edge. Các test trình duyệt mô phỏng API/STOMP; backend integration test kiểm tra HTTP/JPA/PostgreSQL/Redis thật trong môi trường tạm riêng.

## 5. Kết quả xác minh ngày 23/10/2026

| Kiểm tra | Kết quả |
|---|---|
| `mvnw.cmd -B -ntp -Punit-tests clean verify` | **153 test đạt**, coverage check đạt |
| `mvnw.cmd -B -ntp clean verify` | **246 test đạt**, 0 failure, 0 error, 0 skip; đóng gói backend thành công |
| `npm run build` | Thành công, bao gồm TypeScript |
| `npm run lint` | 0 lỗi; 81 cảnh báo còn lại chủ yếu ở các màn hình/dữ liệu mẫu |
| Playwright trên Edge | **16/16 test đạt** |

Coverage **chỉ từ unit test**, chưa cộng phần chạy tích hợp:

| Lớp | Line coverage | Branch coverage |
|---|---:|---:|
| `BookingService` | 98,70% | 93,10% |
| `PaymentTransactionService` | 93,55% | 75,78% |
| `HmacQrPayloadCodec` | 89,36% | 87,50% |

[Scrum30RegressionIntegrationTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/Scrum30RegressionIntegrationTest.java) có 11 ca hồi quy: tài khoản khóa/xóa/hạ quyền, chọn sai suất, lọc trạng thái và phân trang, máy chủ UTC, danh sách hơn 100 sự kiện, email với repository thật, xác nhận miễn phí/idempotency/quyền sở hữu/hết hạn/rollback/đồng thời. Test return HTML và callback không hợp lệ nằm trong `PaymentIntegrationTest`.

[regressions.spec.ts](../ezticket-frontend/tests/e2e/regressions.spec.ts) bổ sung 9 ca trình duyệt bên cạnh 7 ca realtime cũ: soát vé thật và alias, phân trang vé, refresh đồng thời cho JSON/PDF, refresh bị từ chối, đăng xuất trong lúc refresh, vé miễn phí, trang kết quả thanh toán, phản hồi HOLDING đến muộn và danh sách qua trang thứ hai.

PostgreSQL nhúng dùng trong lượt kiểm thử là 14.22. Không kết nối hay nâng cấp Neon, không gửi thư tới khách thật và không thực hiện giao dịch với merchant VNPay thật. Kiểm tra GitHub Actions chỉ có thể xác nhận sau khi nhánh/PR được đẩy lên; lượt này xác minh các lệnh CI trên máy local.
