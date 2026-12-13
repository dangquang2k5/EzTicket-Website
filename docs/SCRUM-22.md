# SCRUM-22 — Thanh toán VNPay, khóa tồn kho và phát hành vé trong một transaction

Nhánh `feature/SCRUM-22-transactional-payment` xuất phát từ commit SCRUM-21 `1935c62`.
Nếu muốn tự triển khai lại và hiểu từng bước viết code, đọc [hướng dẫn tự lập trình SCRUM-22](SCRUM-22-HUONG-DAN-TU-CODE.md). Tài liệu đó giải thích thứ tự tạo file, transaction/lock, kiểm thử và nghiệm thu Sandbox.
SCRUM-22 dùng API giữ vé hiện có. Khi review trước lúc SCRUM-21 được merge, tạo PR vào nhánh SCRUM-21 để chỉ thấy thay đổi thanh toán; sau khi SCRUM-21 được merge có thể đổi base PR sang develop.

## Nghiệm thu

| Yêu cầu | Triển khai |
| --- | --- |
| Nhận và xác thực callback Sandbox | `VnpayGateway`: HMAC-SHA512, merchant, kiểu dữ liệu, số tiền, thời gian và mã giao dịch; chống tham số lặp |
| Khóa bi quan TicketType | `TicketTypeRepository.findByIdForUpdate` có `@Lock(LockModeType.PESSIMISTIC_WRITE)` |
| Order PAID + trừ tồn + Ticket UUID cùng giao dịch | `PaymentTransactionService.apply`, `@Transactional(rollbackFor = Exception.class, timeout = 15)` |
| Lỗi bất kỳ trong transaction rollback dữ liệu | Lỗi ký QR, insert vé, checked exception, constraint tại commit đều trả IPN 99; giữ lại đơn HOLDING và reservation |

Tài liệu giao thức: [VNPay PAY 2.1.0](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html), [vai trò IPN và Return](https://sandbox.vnpayment.vn/apis/docs/faqs/). Khóa repository dùng [Spring Data JPA Locking](https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html); transaction gọi qua bean riêng theo [Spring Transactional](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html).

## Cấu hình Sandbox

Điền các biến sau trong `ezticket-backend/.env` bằng thông tin merchant Sandbox của nhóm:

```dotenv
VNPAY_ENABLED=true
VNPAY_TMN_CODE=<ma-merchant-8-ky-tu>
VNPAY_HASH_SECRET=<secret-do-VNPay-cap>
VNPAY_PAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
VNPAY_RETURN_URL=https://<public-backend-host>/api/v1/payments/vnpay/return
```

Đăng ký IPN URL với VNPay: `https://<public-backend-host>/api/v1/payments/vnpay/ipn`. IPN cần endpoint HTTPS công khai để server VNPay gọi vào; không truyền IPN URL trong request tạo thanh toán. Return URL dùng khi quay về trình duyệt. [Đặc tả VNPay](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html) mô tả hai đường xử lý này.

Mặc định `VNPAY_ENABLED=false`: API checkout trả 503 `PAYMENT_UNAVAILABLE`, IPN trả 99. Bật VNPay với cấu hình thiếu/sai sẽ làm ứng dụng fail khi khởi động. Không có merchant hoặc secret thật trong mã nguồn; key trong test chỉ dùng cho kiểm thử nội bộ.

V4 thêm metadata thanh toán và unique constraint cho mã yêu cầu. Các cột mới cho phép null để tương thích đơn cũ. `payment_ref` hiện có lưu `VNPAY:<transactionNo>` và vẫn có unique constraint để một giao dịch ngân hàng không được dùng cho hai đơn.

## Luồng API

1. Đăng nhập bằng `POST /api/auth/login`, lấy access token.
2. Giữ vé bằng `POST /api/v1/bookings/hold`, lấy `orderId`.
3. Gọi `POST /api/v1/payments/vnpay/orders/{orderId}/checkout` với Bearer token và body `{}` hoặc `{"bankCode":"NCB","locale":"vn"}`.
4. Chuyển trình duyệt đến `data.paymentUrl` để thanh toán trên Sandbox.
5. VNPay gửi IPN; backend commit dữ liệu và khởi động pipeline PDF/email.
6. Frontend đọc `GET /api/v1/payments/orders/{orderId}` hoặc `GET /api/v1/tickets/my` bằng token của người mua.

Checkout chỉ cho chủ đơn đang hoạt động, đơn HOLDING và còn hạn. Giá và hạn thanh toán lấy từ snapshot trong database; không nhận số tiền, người mua hay trạng thái PAID từ frontend. Request lặp dùng lại `paymentRequestRef` của đơn. `vnp_Amount` dùng đơn vị nhân 100, xử lý bằng BigDecimal/long, không dùng float.

Ví dụ response checkout:

```json
{
  "success": true,
  "message": "Tạo URL thanh toán thành công",
  "data": {
    "orderId": 42,
    "orderCode": "ORD-<uuid>",
    "paymentRequestRef": "EZ<32-hex-characters>",
    "paymentUrl": "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?...",
    "expiresAt": "2026-10-21T16:10:00+07:00"
  }
}
```

`GET /api/v1/payments/vnpay/return` là endpoint công khai nhưng bắt buộc callback có chữ ký hợp lệ. Endpoint trả envelope chứa trạng thái database; nếu IPN chưa tới thì hiển thị đang chờ xác nhận. Return không cập nhật Order, tồn kho hoặc Ticket. Dùng status API để đọc lại sau đó. Backend không tự chuyển sang PAID chỉ vì URL chứa `vnp_ResponseCode=00`.

Tại mốc SCRUM-22, các trang checkout frontend còn dùng dữ liệu mẫu; phạm vi commit SCRUM-22 là backend thanh toán và tài liệu/kiểm thử. Việc nối trang đặt vé với ID thật và cập nhật tồn realtime được bổ sung ở [SCRUM-23](SCRUM-23.md).

## IPN và tính nhất quán

`GET /api/v1/payments/vnpay/ipn` công khai theo giao thức server-to-server; HMAC là điều kiện xác thực trước mọi truy vấn nghiệp vụ. Response HTTP 200, không bọc `ApiResponse`:

```json
{"RspCode":"00","Message":"Confirm Success"}
```

| RspCode | Xử lý |
| --- | --- |
| 00 | Đã ghi nhận kết quả, gồm thành công, thất bại hoặc cần đối soát |
| 01 | Không có mã yêu cầu thanh toán tương ứng |
| 02 | Callback đã được ghi nhận trước đó, không trừ tồn hay phát vé lại |
| 04 | Số tiền không khớp snapshot của đơn |
| 97 | Chữ ký hoặc merchant không hợp lệ |
| 99 | Tham số lỗi, khóa bận, Redis/DB lỗi hoặc transaction thất bại; yêu cầu retry |

VNPay kết thúc luồng với 00/02 và retry với các mã còn lại hoặc timeout theo [đặc tả IPN](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html). Các mã này xác nhận việc merchant xử lý callback; `RspCode=00` không đồng nghĩa mọi đơn đều được cấp vé. Xem `paymentStatus` để phân biệt kết quả nghiệp vụ.

Trình tự xử lý nội bộ:

1. Xác thực HMAC, merchant, tham số, mã giao dịch và ngày thanh toán GMT+7. Chỉ coi là thành công khi **cả** response code và transaction status đều là `00`.
2. Lấy Redis inventory locks của SCRUM-21 theo thứ tự ID tăng dần, rồi gọi bean transaction riêng. Không catch ngoại lệ trong transaction để trả thành công giả.
3. Trong transaction, khóa TicketType bằng PESSIMISTIC_WRITE theo cùng thứ tự, khóa dòng Order rồi kiểm tra lại mã yêu cầu, số tiền, trạng thái, snapshot và deadline sau khi đã có tất cả khóa.
4. Kiểm tra tồn bền vững và các chỗ giữ của người khác; tăng `sold_quantity`, chuyển Order thành PAID/SUCCEEDED và gọi `TicketsService.generateTickets`. Method này tham gia transaction hiện tại, sinh đủ UUID + QR và flush dữ liệu.
5. Chỉ sau commit mới xóa marker Redis, mở khóa inventory và chạy worker PDF/email qua `OrderPaidEvent`. Worker đọc Ticket đã commit, không tạo bản ghi vé sau commit nữa.

Callback lặp được chặn bằng khóa dòng Order và payment status. Constraint unique của payment request/payment reference là lớp bảo vệ bổ sung. Nếu Redis mất một khóa trong lúc đang xử lý, khóa dòng PostgreSQL vẫn bảo vệ tồn. Nếu lỗi ở ký QR, insert hoặc commit, Order, sold_quantity và mọi Ticket đã tạo cùng rollback; marker giữ chỗ vẫn còn để retry.

PDF và email là tác vụ sau commit, không thuộc transaction database. Lỗi PDF/email không hoàn tác đơn đã thanh toán; cơ chế retry bền vững cho worker hoặc hoàn tiền tự động thuộc công việc riêng, chưa được thêm trong nhánh này.

## Các trạng thái thanh toán

| paymentStatus | Order và tồn kho |
| --- | --- |
| PENDING | Đã tạo yêu cầu Sandbox; Order vẫn HOLDING |
| SUCCEEDED | Callback thành công và giữ chỗ còn hợp lệ; Order PAID, tồn đã trừ, Ticket đã có |
| FAILED | Callback thất bại thông thường; hủy/expire đơn HOLDING, không trừ tồn |
| REVIEW_REQUIRED | Thanh toán đến sau hạn giữ chỗ, không đủ tồn sau điều chỉnh, sự kiện đóng, hoặc mã giao dịch đáng ngờ; không phát hành vé mới |

Callback thành công đến muộn được ghi lại payment_ref, paid_at và REVIEW_REQUIRED, trả 00 để xác nhận đã lưu. Order hết hạn vẫn EXPIRED; vé đang giữ của người khác được giữ nguyên. Đơn này cần nhóm xử lý đối soát/hoàn tiền với VNPay. Trường hợp thất bại đã ghi nhận rồi nhận callback thành công sau đó cũng chuyển sang REVIEW_REQUIRED.

Có thể tìm các ca cần xử lý bằng:

```sql
SELECT id, order_code, payment_request_ref, payment_ref, paid_at,
       payment_response_code, payment_transaction_status, status
FROM orders
WHERE payment_status = 'REVIEW_REQUIRED';
```

## Kiểm thử và bàn giao

```powershell
cd ezticket-backend
./mvnw.cmd -B -ntp clean verify
```

Các test dùng PostgreSQL và Redis riêng, không cần merchant thật. IPN được ký bằng key chỉ dành cho test với một hàm tham chiếu độc lập; unit test checksum có vector đối chiếu từ .NET. Luồng tài liệu/email được mock trong các test thanh toán để kiểm tra thời điểm AFTER_COMMIT và tránh SMTP/network. Bộ unit test PDF/mail hiện có vẫn chạy riêng.

Kết quả local ngày 21/10/2026, Windows/JDK 21: `./mvnw.cmd -B -ntp clean verify` **BUILD SUCCESS**, **86 tests**, 0 failures/errors/skips; tạo thành công Spring Boot JAR. Có 28 test mới cho thanh toán bên cạnh 58 test hiện có. `git diff --check` đạt.

Đã kiểm tra: tạo URL ký số và giới hạn chủ đơn; callback giả mạo/merchant sai/số tiền sai/tham số lặp; Return chỉ đọc; callback lặp tuần tự và 20 callback đồng thời; nhiều đơn tranh tồn; giữ vé và thanh toán song song; khóa PostgreSQL thật và kiểm tra deadline sau chờ khóa; rollback sau một phần Ticket, checked exception và lỗi tại commit; retry sau rollback; hết hạn và các ca cần đối soát.

Sửa kèm Maven Wrapper trên Windows để không đọc `Target[0]` của thư mục `.m2` khi giá trị Target là null. Test support chờ worker hoàn tất trước khi dọn database để tránh tranh chấp với job sau commit.

Chưa thực hiện giao dịch trực tiếp với hệ thống Sandbox của VNPay vì chưa có merchant credentials/public IPN URL được cấu hình cho lần chạy này. Cấu hình `.env` theo phần trên để nghiệm thu với tài khoản Sandbox thật; không gửi secret vào commit hoặc frontend.
