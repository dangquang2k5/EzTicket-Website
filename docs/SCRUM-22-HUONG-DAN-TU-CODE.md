# SCRUM-22: Hướng dẫn tự lập trình từ SCRUM-21 đến thanh toán hoàn chỉnh

Tài liệu này dành cho trường hợp bạn tự nhận ticket SCRUM-22 và muốn biết phải đọc gì, tạo file nào trước, viết đoạn code nào, vì sao viết như vậy và kiểm tra kết quả bằng cách nào. Ví dụ dùng chính cấu trúc EzTicket, Spring Boot 3.3.5 và Java 21 của dự án.

Điểm xuất phát là SCRUM-21 tại commit `1935c62`: đã đăng nhập được, giữ vé được trong 600 giây và có dữ liệu `Order`/`OrderItem`. Phần hướng dẫn dưới đây mô tả cách đi từ điểm xuất phát đó đến mã SCRUM-22 hiện có.

Các đoạn Java có ghi “đoạn trích” được đặt vào class đang được giải thích, không tạo thành một file Java riêng. Mỗi bước có link tới file đầy đủ để bạn đối chiếu package, import, constructor và các method còn lại. Mục tiêu là tự gõ và hiểu luồng, sau đó so sánh với bản hoàn chỉnh trong repository.

Tài liệu đi cùng:

- [SCRUM-21: cơ chế giữ vé làm nền](SCRUM-21.md).
- [SCRUM-22: hợp đồng API và hướng dẫn vận hành](SCRUM-22.md).
- [Request HTTP để thử thủ công](SCRUM-22.http).

## Lộ trình đọc và thực hành

| Chặng | Mục cần làm | Khi nào có thể chuyển tiếp? |
| --- | --- | --- |
| A | Bước 01–04: hiểu bài toán, chuẩn bị nhánh, đọc nền | Giải thích được giữ vé khác thanh toán ở đâu |
| B | Bước 05–08: database, repository, cấu hình, DTO | Biết mỗi cột và mỗi mã phản hồi dùng cho việc gì |
| C | Bước 09–12: checksum, gateway, checkout | Tạo được URL thanh toán có chữ ký đúng |
| D | Bước 13–17: transaction, xử lý IPN, controller, worker | Order, tồn kho và Ticket được cập nhật cùng giao dịch |
| E | Bước 18–22: kiểm thử, thử Sandbox, debug, review | Chứng minh được không bán trùng và rollback đúng |

## Bước 01 — Chuyển tiêu chuẩn Jira thành kết quả đo được

Ví dụ người mua giữ 2 vé VIP, mỗi vé 100.000 đồng:

```text
Trước thanh toán:
  Order.status = HOLDING
  Order.totalAmount = 200000.00
  TicketType.soldQuantity = 0
  Vé đang giữ cho Order này = 2
  Số Ticket đã phát hành = 0

Sau callback thanh toán hợp lệ:
  Order.status = PAID
  Order.paymentStatus = SUCCEEDED
  TicketType.soldQuantity = 2
  Vé đang giữ cho Order này = 0
  Số Ticket đã phát hành = 2, mã UUID khác nhau
```

Nếu tạo vé thứ hai gặp lỗi, kết quả phải quay về dữ liệu trước khi xử lý IPN: Order còn HOLDING/PENDING, `soldQuantity` chưa tăng, không còn Ticket nào của lần xử lý thất bại. Yêu cầu thanh toán đã tạo trước đó vẫn tồn tại để xử lý lại callback.

Tách yêu cầu Jira thành bốn việc cần chứng minh:

| Tiêu chuẩn | Bạn cần viết | Bạn cần kiểm tra |
| --- | --- | --- |
| Xác thực callback Sandbox | Kiểm tra chữ ký, merchant, số tiền và trạng thái | Sửa một tham số làm callback bị từ chối |
| Pessimistic lock cho TicketType | Method repository có `@Lock(PESSIMISTIC_WRITE)` | Hai giao dịch không cùng cập nhật dòng tồn kho |
| Một transaction cho ba nhóm dữ liệu | PAID + soldQuantity + Ticket cùng transaction | Không thể chỉ commit một phần |
| Rollback khi có lỗi | Cho ngoại lệ đi ra khỏi transaction | Lỗi sau Ticket đầu tiên vẫn xóa mọi thay đổi của giao dịch |

Rollback ở đây là rollback database của EzTicket. Database của bạn không thể tự hoàn lại khoản tiền đã thu tại ngân hàng. Thanh toán có tiền nhưng không còn chỗ phải được lưu để đối soát, được giải thích ở Bước 13.

## Bước 02 — Chuẩn bị một nơi tự làm lại

Nếu bắt đầu công việc trên nhánh SCRUM-21 sạch, có thể tạo nhánh tính năng từ đó. Trong workspace hiện tại đã có thay đổi SCRUM-22, cách thuận tiện để luyện lại là tạo worktree riêng từ commit nền:

```powershell
# Chạy từ thư mục gốc EzTicket_Website.
# Chọn tên nhánh/thư mục khác nếu bạn đã dùng các tên này trước đó.
git worktree add -b practice/SCRUM-22 ../EzTicket_SCRUM22_Practice 1935c62
cd ../EzTicket_SCRUM22_Practice
```

Worktree mới cho bạn một thư mục mã nguồn bắt đầu từ SCRUM-21. Giữ tài liệu này mở từ workspace gốc để đọc hướng dẫn và đối chiếu bản SCRUM-22 hoàn chỉnh.

Môi trường cần có:

- JDK 21, `JAVA_HOME` trỏ đúng JDK.
- Git và Maven Wrapper đã có trong backend.
- PostgreSQL và Redis cho lúc chạy ứng dụng thủ công.
- Thông tin merchant VNPay Sandbox cho bước thử thật; các kiểm thử tự động dùng cấu hình riêng.

Từ thư mục `ezticket-backend`:

```powershell
java -version
.\mvnw.cmd -v
.\mvnw.cmd -B -ntp test
```

Tại mốc SCRUM-21 đã có 58 test. Kiểm thử tích hợp tự khởi động PostgreSQL/Redis riêng. Nếu Wrapper báo `Cannot index into a null array`, xem cách sửa ở Bước 21 trước khi tiếp tục.

## Bước 03 — Đọc phần nền, không viết lại phần đã có

Đường dẫn Java bên dưới bắt đầu tại `ezticket-backend/src/main/java/huce/fit/ezticket_backend/`.

| File nền | Đọc để biết điều gì? |
| --- | --- |
| [entity/Order.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/entity/Order.java) | Chủ đơn, giá, trạng thái và hạn giữ vé nằm ở đâu |
| [entity/OrderItem.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/entity/OrderItem.java) | Mỗi hạng vé giữ bao nhiêu, giá được chụp lúc đặt ra sao |
| [entity/TicketType.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/entity/TicketType.java) | `totalQuantity` và `soldQuantity` là gì |
| [service/booking/BookingService.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/booking/BookingService.java) | SCRUM-21 đã tạo Order HOLDING và OrderItem như thế nào |
| [service/booking/TicketInventoryLock.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/booking/TicketInventoryLock.java) | Cùng key Redis và thứ tự lấy khóa cần được tái sử dụng |
| [service/booking/ReservationStore.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/booking/ReservationStore.java) | Marker Redis của đơn được xóa bằng API nào |
| [service/TicketsService.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/TicketsService.java) | Đã có hàm sinh Ticket UUID và QR, chỉ cần gọi đúng transaction |
| [event/TicketIssuanceListener.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/event/TicketIssuanceListener.java) | Worker cũ phát vé/PDF sau commit; SCRUM-22 cần chuyển việc tạo Ticket vào transaction thanh toán |
| [security/SecurityConfig.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/security/SecurityConfig.java) | API nào đòi JWT, callback nào cần mở cho VNPay |

Công thức tồn của SCRUM-21:

```text
Khả dụng = totalQuantity - soldQuantity - tổng số vé của các Order HOLDING còn hạn
```

Giữ vé chưa làm tăng `soldQuantity`. Khi thanh toán, bạn tăng `soldQuantity` và chuyển Order khỏi HOLDING trong cùng transaction. Vì vậy phần vé đó được chuyển từ “đang giữ” sang “đã bán”, không bị tính hai lần sau commit.

## Bước 04 — Vẽ luồng trước khi tạo class

Trong dự án này, IPN dùng để xác nhận thanh toán tại server; Return URL dùng để đọc kết quả khi trình duyệt quay về. Vai trò của hai URL được mô tả trong [FAQ VNPay](https://sandbox.vnpayment.vn/apis/docs/faqs/).

```mermaid
sequenceDiagram
    participant U as Người mua
    participant C as PaymentController
    participant N as VnpayNotificationService
    participant T as PaymentTransactionService
    participant D as PostgreSQL
    participant V as VNPay Sandbox
    participant W as Worker PDF/email
    U->>C: Checkout với orderId + JWT
    C-->>U: paymentUrl đã ký
    U->>V: Mở URL, thanh toán
    V->>C: IPN với chữ ký
    C->>N: notify(parameters)
    N->>N: Xác thực HMAC, lấy Redis locks
    N->>T: apply qua Spring proxy
    T->>D: BEGIN + khóa TicketType/Order
    T->>D: Cập nhật PAID, soldQuantity, tạo Ticket
    T->>D: COMMIT
    par Công việc sau commit
        T-->>W: Spring kích hoạt AFTER_COMMIT
    and Hoàn tất IPN
        T-->>N: Kết quả đã xử lý
        N->>N: Giải phóng Redis locks
        N-->>V: RspCode 00
    end
    V-->>U: Quay về Return URL
    U->>C: Đọc trạng thái đã lưu
```

Trong sơ đồ, PostgreSQL không tự gửi event. Spring kích hoạt listener AFTER_COMMIT khi transaction manager đã commit thành công. Worker có thể bắt đầu trước khi HTTP response IPN về đến VNPay; điều cần giữ là worker chỉ chạy sau khi dữ liệu đã commit. Return và IPN có thể tới theo thứ tự khác nhau.

Các class chia theo trách nhiệm:

```text
PaymentController
  ├─ VnpayCheckoutService       tạo URL, kiểm tra chủ đơn, đọc trạng thái
  └─ VnpayNotificationService   xác thực callback, điều phối khóa và phản hồi IPN
        ├─ VnpayGateway        tạo/đọc tham số theo giao thức
        │    └─ VnpayChecksum  tạo chuỗi chuẩn và HMAC-SHA512
        ├─ TicketInventoryLock
        └─ PaymentTransactionService
              ├─ Order/TicketType/OrderItem repositories
              ├─ TicketsService.generateTickets
              └─ OrderPaidEvent → worker PDF/email
```

Bạn không cần cài thêm SDK VNPay để thực hiện phiên bản hiện tại. Việc tạo URL và xác thực dùng API chuẩn của Java; Maven đã có Spring Web, JPA, Security và Validation từ các phần trước.

## Bước 05 — Thêm metadata thanh toán vào database và entity

Phân biệt ba mã trước khi đặt tên cột:

| Giá trị | Ví dụ | Ai sinh? | Dùng làm gì? |
| --- | --- | --- | --- |
| `orderCode` | `ORD-<uuid>` | BookingService | Mã đơn người mua thấy |
| `paymentRequestRef` | `EZ<32 ký tự hex>` | Checkout service | Gửi sang VNPay qua `vnp_TxnRef`, tìm lại đúng đơn khi nhận IPN |
| `paymentRef` | `VNPAY:12345678` | Ghép prefix với mã VNPay trả về | Chống dùng cùng một giao dịch ngân hàng cho nhiều đơn |

### 05.1. Viết migration mới

Tạo [V4__vnpay_payment_metadata.sql](../ezticket-backend/src/main/resources/db/migration/V4__vnpay_payment_metadata.sql) trong `src/main/resources/db/migration`:

```sql
ALTER TABLE orders
    ADD COLUMN payment_request_ref VARCHAR(50),
    ADD COLUMN payment_requested_at TIMESTAMP WITHOUT TIME ZONE,
    ADD COLUMN payment_status VARCHAR(20),
    ADD COLUMN payment_response_code VARCHAR(2),
    ADD COLUMN payment_transaction_status VARCHAR(2),
    ADD CONSTRAINT uq_orders_payment_request_ref UNIQUE (payment_request_ref),
    ADD CONSTRAINT chk_orders_payment_status CHECK
        (payment_status IS NULL OR payment_status IN
            ('PENDING', 'SUCCEEDED', 'FAILED', 'REVIEW_REQUIRED'));

CREATE INDEX idx_orders_payment_review ON orders(payment_status)
WHERE payment_status = 'REVIEW_REQUIRED';
```

`payment_requested_at` giúp phát hiện ngày thanh toán bất hợp lý so với lúc tạo yêu cầu. Hai cột code lưu lại kết quả provider để đối soát. Các cột mới cho phép null vì đơn cũ chưa có metadata này. `payment_ref` đã có unique constraint từ schema trước nên không tạo lại.

Đặt thay đổi ở V4 để Flyway ghi nhận lịch sử nâng cấp; không sửa các migration V1–V3 đã được áp dụng.

### 05.2. Thêm enum và mapping JPA

Tạo [entity/enums/PaymentStatus.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/entity/enums/PaymentStatus.java):

```java
package huce.fit.ezticket_backend.entity.enums;

public enum PaymentStatus {
    PENDING, SUCCEEDED, FAILED, REVIEW_REQUIRED
}
```

Thêm vào `Order.java` các field tương ứng. Đây là đoạn trích; import thêm `PaymentStatus`:

```java
@Column(name = "payment_request_ref", unique = true, length = 50)
private String paymentRequestRef;

@Column(name = "payment_requested_at")
private LocalDateTime paymentRequestedAt;

@Enumerated(EnumType.STRING)
@Column(name = "payment_status", length = 20)
private PaymentStatus paymentStatus;

@Column(name = "payment_response_code", length = 2)
private String paymentResponseCode;

@Column(name = "payment_transaction_status", length = 2)
private String paymentTransactionStatus;
```

`OrderStatus` mô tả đơn hàng; `PaymentStatus` mô tả kết quả xử lý thanh toán. Một đơn có thể là `EXPIRED` nhưng thanh toán là `REVIEW_REQUIRED`: tiền đã được báo về sau khi quyền giữ chỗ hết hạn.

**Tự kiểm tra:** tên cột trong `@Column` khớp SQL, enum lưu bằng STRING và không đặt default SUCCEEDED. Khi application/test khởi động với database riêng, Flyway phải áp dụng V4 thành công.

## Bước 06 — Viết repository khóa dòng và các truy vấn cần thiết

### 06.1. Khóa TicketType

Thêm method sau vào [TicketTypeRepository.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/repository/TicketTypeRepository.java):

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@Query("select t from TicketType t where t.id = :id")
Optional<TicketType> findByIdForUpdate(@Param("id") Long id);
```

Import `jakarta.persistence.LockModeType` và `org.springframework.data.jpa.repository.Lock`. Đây là câu JPQL: `TicketType` là tên entity, `t.id` là thuộc tính Java.

Giữ method `findByIdForUpdateNowait` của SCRUM-21 cho luồng hold. Method thanh toán ở trên dùng pessimistic write; Hibernate/PostgreSQL sẽ thực hiện khóa dòng tương ứng. Trong [PostgreSQL](https://www.postgresql.org/docs/17/explicit-locking.html), khóa dòng ghi ngăn giao dịch khác sửa dòng đó đến khi transaction kết thúc; SELECT thông thường có thể vẫn đọc phiên bản đã commit.

Annotation không tự mở transaction. Bạn phải gọi repository này bên trong service có transaction, được viết ở Bước 13.

### 06.2. Tìm đơn từ mã request và khóa Order

Trong [OrderRepository.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/repository/OrderRepository.java), đã có `findByIdForUpdate` từ SCRUM-21. Thêm:

```java
Optional<Order> findByPaymentRequestRef(String paymentRequestRef);

@Query("select o.id from Order o where o.paymentRequestRef = :reference")
Optional<Long> findIdByPaymentRequestRef(@Param("reference") String reference);

boolean existsByPaymentRef(String paymentRef);
```

Lấy ID dạng scalar trước khi mở transaction thanh toán giúp bộ điều phối không phải giữ entity LAZY ngoài transaction. Kiểm tra mã tham chiếu một lần nữa sau khi khóa Order để tránh dựa hoàn toàn vào dữ liệu đọc trước khóa.

### 06.3. Biết cần khóa những hạng vé nào

Thêm vào [OrderItemRepository.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/repository/OrderItemRepository.java):

```java
@Query("select distinct i.ticketType.id from OrderItem i "
        + "where i.order.id = :orderId order by i.ticketType.id")
List<Long> findTicketTypeIdsByOrderId(@Param("orderId") Long orderId);
```

Bạn sẽ dùng danh sách này để lấy Redis lock và PostgreSQL lock theo cùng thứ tự tăng dần. Nếu đơn A yêu cầu `[1,2]`, đơn B yêu cầu `[2,1]` mà mỗi giao dịch khóa theo thứ tự input, hai giao dịch có thể giữ một khóa và chờ khóa còn lại. Sắp xếp ID giúp tránh vòng chờ do cách lấy nhiều khóa của luồng này.

**Tự kiểm tra:** không gọi method khóa rồi đóng transaction trước khi cập nhật. Khóa phải còn hiệu lực xuyên suốt thao tác kiểm tra tồn, tăng số đã bán và tạo vé.

## Bước 07 — Viết cấu hình VNPay có thể bật/tắt

Tạo [VnpayProperties.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/config/VnpayProperties.java) trong package `config` với:

```java
@Component
@ConfigurationProperties(prefix = "app.payment.vnpay")
@Validated
@Getter
@Setter
public class VnpayProperties {
    private boolean enabled;
    private String tmnCode = "";
    private String hashSecret = "";
    private String payUrl = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
    private String returnUrl = "http://localhost:8080/api/v1/payments/vnpay/return";

    // Xem file đầy đủ để thêm isConfigurationValid() và validUrl().
}
```

Method `isConfigurationValid()` có `@AssertTrue`: khi tắt VNPay thì cho phép không có merchant; khi bật phải có TMN 8 ký tự, secret và URL hợp lệ. Kiểm tra URL trong bản hiện tại cho phép HTTPS, hoặc HTTP cho localhost/127.0.0.1 khi chạy local; từ chối user-info, fragment và query có sẵn. Đây là các ràng buộc cấu hình mà dự án chọn, không phải toàn bộ giới hạn URL của giao thức VNPay.

Thêm dưới khối `app` có sẵn trong [application.yaml](../ezticket-backend/src/main/resources/application.yaml), không tạo hai khối `app` trùng nhau:

```yaml
app:
  payment:
    vnpay:
      enabled: ${VNPAY_ENABLED:false}
      tmn-code: ${VNPAY_TMN_CODE:}
      hash-secret: ${VNPAY_HASH_SECRET:}
      pay-url: ${VNPAY_PAY_URL:https://sandbox.vnpayment.vn/paymentv2/vpcpay.html}
      return-url: ${VNPAY_RETURN_URL:http://localhost:8080/api/v1/payments/vnpay/return}
```

Thêm các biến mẫu vào [.env.example](../ezticket-backend/.env.example). Khi thử Sandbox thật, dùng `.env` local:

```dotenv
VNPAY_ENABLED=true
VNPAY_TMN_CODE=<ma-do-VNPay-cap>
VNPAY_HASH_SECRET=<secret-do-VNPay-cap>
VNPAY_PAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
VNPAY_RETURN_URL=https://<public-backend-host>/api/v1/payments/vnpay/return
```

`hashSecret` chỉ được backend dùng để ký và xác thực. Response API không trả secret. Chia sẻ `.env.example` cho nhóm, còn giá trị thật đặt trong cấu hình local/deploy.

**Tự kiểm tra:** tắt VNPay thì ứng dụng vẫn chạy; bật với cấu hình rỗng phải báo lỗi cấu hình khi khởi động; các test cấu hình merchant riêng và không dùng `.env` thật.

## Bước 08 — Tạo DTO và lỗi nghiệp vụ trước khi viết service

Tạo package `dto.payment` và các record sau. Record là dữ liệu request/response; không cần biến entity `Order` thành JSON trực tiếp.

### 08.1. Request và response cho người mua

[CreatePaymentRequest.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/dto/payment/CreatePaymentRequest.java):

```java
public record CreatePaymentRequest(
        @Pattern(regexp = "[A-Za-z0-9]{2,20}") String bankCode,
        @Pattern(regexp = "vn|en") String locale) { }
```

Hai field được phép null; body `{}` nghĩa là dùng tiếng Việt và để VNPay cho chọn phương thức. Không có field `amount`, `userId` hay `paid` trong request này.

[CheckoutResponse.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/dto/payment/CheckoutResponse.java):

```java
public record CheckoutResponse(Long orderId, String orderCode,
        String paymentRequestRef, String paymentUrl, OffsetDateTime expiresAt) { }
```

[PaymentStatusResponse.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/dto/payment/PaymentStatusResponse.java):

```java
public record PaymentStatusResponse(Long orderId, String orderCode,
        OrderStatus orderStatus, PaymentStatus paymentStatus,
        BigDecimal totalAmount, String message) { }
```

### 08.2. Response dành riêng cho VNPay

[VnpayIpnResponse.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/dto/payment/VnpayIpnResponse.java):

```java
public record VnpayIpnResponse(
        @JsonProperty("RspCode") String responseCode,
        @JsonProperty("Message") String message) {
    public static VnpayIpnResponse accepted() {
        return new VnpayIpnResponse("00", "Confirm Success");
    }
    public static VnpayIpnResponse duplicate() {
        return new VnpayIpnResponse("02", "Order already confirmed");
    }
    // Thêm notFound(), wrongAmount(), invalidSignature(), retry()
    // với các mã 01, 04, 97, 99 như file đầy đủ.
}
```

`@JsonProperty` giữ đúng tên `RspCode`/`Message`. API cho frontend dùng `ApiResponse`; IPN dùng định dạng này theo hợp đồng provider. [Đặc tả IPN VNPay](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html) mô tả định dạng phản hồi và ý nghĩa mã xác nhận.

### 08.3. PaymentException

Tạo [PaymentException.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/exception/PaymentException.java) kế thừa `RuntimeException`, có `HttpStatus httpStatus` và `String errorCode`. Thêm ba factory:

| Method | Error code cho API |
| --- | --- |
| `invalidNotification()` | INVALID_PAYMENT_NOTIFICATION |
| `invalidSignature()` | INVALID_PAYMENT_SIGNATURE |
| `unavailable()` | PAYMENT_UNAVAILABLE |

Trong [GlobalExceptionHandler.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/exception/GlobalExceptionHandler.java), thêm handler trả `ApiResponse.fail` theo `httpStatus` cho checkout/Return/status. Riêng bộ điều phối IPN sẽ chuyển lỗi thành `RspCode`, được viết ở Bước 14.

**Tự kiểm tra:** phân biệt HTTP status với `RspCode`. Callback có chữ ký sai vẫn nhận HTTP 200 kèm `RspCode=97`; điều đó không có nghĩa thanh toán được chấp nhận.

## Bước 09 — Viết và kiểm thử checksum trước khi kết nối Sandbox

Mở [VnpayChecksum.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/VnpayChecksum.java). Đây là utility thuần Java, chưa cần Spring hoặc database.

### 09.1. Tạo chuỗi chuẩn để ký

Đoạn trích cốt lõi:

```java
public static String canonicalQuery(Map<String, String> parameters) {
    return new TreeMap<>(parameters).entrySet().stream()
            .filter(e -> !"vnp_SecureHash".equals(e.getKey())
                    && !"vnp_SecureHashType".equals(e.getKey()))
            .filter(e -> e.getValue() != null && !e.getValue().isEmpty())
            .map(e -> URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8)
                    + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8))
            .collect(Collectors.joining("&"));
}
```

`TreeMap` sắp xếp tên tham số. Loại trường chữ ký vì không thể đưa kết quả chữ ký vào chính chuỗi cần ký. URL encode một lần sau khi nhận dữ liệu đã decode từ Spring.

Ví dụ:

```text
Input:
  vnp_TmnCode = TESTCODE
  vnp_OrderInfo = Thanh toan ve EZ+01
  vnp_Amount = 10000000

Chuỗi chuẩn:
vnp_Amount=10000000&vnp_OrderInfo=Thanh+toan+ve+EZ%2B01&vnp_TmnCode=TESTCODE
```

Dấu cách trở thành `+`, dấu cộng thật trở thành `%2B`. Nếu encode sớm rồi encode lại, `%2B` có thể thành `%252B` và checksum khác đi. Quy tắc ký HMAC của gateway được đối chiếu với [hướng dẫn VNPay](https://sandbox.vnpayment.vn/apis/docs/chuyen-doi-thuat-toan/changeTypeHash.html).

### 09.2. Tính HMAC-SHA512 và so sánh

Trong method `hmac`, dùng `Mac.getInstance("HmacSHA512")`, khởi tạo bằng bytes UTF-8 của secret và tính trên bytes UTF-8 của chuỗi chuẩn. `sign` đổi bytes kết quả sang hex bằng `HexFormat`.

Trong `matches`, kiểm tra input là 128 ký tự hex rồi dùng `MessageDigest.isEqual` trên hai mảng bytes. Secret sai hoặc một field khác đi thì kết quả phải false.

### 09.3. Viết test có đáp án độc lập

Xem [VnpayChecksumTest.java](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/service/payment/VnpayChecksumTest.java). Với input ở trên và secret chỉ dành cho test `reference-test-secret`, đáp án đã đối chiếu từ .NET là:

```text
9b91db11e1e1623a5f0bf60c6e17c29e2a50def8bf7b262e01a856e07ba27234d66ffd11387505d57ecb7c09d447a056d8fc600d87929a593bfac7b60bc34811
```

Test cần so sánh với chuỗi cố định đó, sau đó thử sửa `vnp_Amount` và thử chữ ký sai định dạng. Chỉ dùng chính `sign()` để tạo đáp án rồi `matches()` để kiểm tra sẽ khó phát hiện trường hợp cả hai cùng encode sai.

```powershell
.\mvnw.cmd -B -ntp "-Dtest=VnpayChecksumTest" test
```

**Tự kiểm tra:** ba test checksum chạy qua trước khi tiếp tục viết luồng thanh toán.

## Bước 10 — Viết dữ liệu callback đã xác thực và VnpayGateway

Tạo [VerifiedVnpayNotification.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/VerifiedVnpayNotification.java) trong `service.payment`:

```java
public record VerifiedVnpayNotification(String requestReference, long amount,
        String transactionNo, String responseCode, String transactionStatus,
        LocalDateTime payDate) {
    public boolean successful() {
        return "00".equals(responseCode) && "00".equals(transactionStatus);
    }
    public boolean needsReview() {
        return "07".equals(responseCode) || "07".equals(transactionStatus)
                || "04".equals(transactionStatus);
    }
    public boolean hasTransactionNumber() {
        return Long.parseLong(transactionNo) > 0;
    }
    public String paymentReference() {
        return "VNPAY:" + transactionNo;
    }
}
```

Tên `Verified...` thể hiện dữ liệu này được tạo sau khi kiểm tra callback trong `VnpayGateway.verify`. Controller không tự dựng record từ các tham số rồi gọi thẳng transaction.

Trong [VnpayGateway.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/VnpayGateway.java), inject `VnpayProperties` và `Clock bookingClock`. Clock đã có từ `BookingConfig`, dùng múi giờ `Asia/Ho_Chi_Minh` để nhất quán với các cột thời gian hiện tại của dự án.

Ba method chính cần viết:

| Method | Việc thực hiện |
| --- | --- |
| `requireConfigured()` | Từ chối tạo URL/xác thực khi gateway chưa bật hoặc cấu hình sai |
| `paymentUrl(...)` | Tạo tham số thanh toán, ký và trả URL |
| `verify(...)` | Xác thực dữ liệu callback trước khi đưa vào nghiệp vụ |

### 10.1. Đổi số tiền

```java
long value = amount.movePointRight(2).longValueExact();
```

`200000.00` trở thành `20000000`. Trong bản hiện tại, `amountInMinorUnits` kiểm tra số nguyên dương trong giới hạn 12 chữ số của dữ liệu thanh toán được hỗ trợ. Giá 0, giá quá lớn hoặc không đổi chính xác được phải bị từ chối ở checkout. Đây không phải API phát vé miễn phí.

### 10.2. Kiểm tra callback

`verify` nhận `MultiValueMap<String,String>`, không dùng ngay `Map<String,String>`. Nếu request có hai `vnp_Amount`, bạn cần thấy cả hai để từ chối thay vì ngầm lấy một giá trị.

Viết theo thứ tự sau, đối chiếu file đầy đủ khi gõ:

1. Gọi `requireConfigured()`.
2. Giới hạn số field, độ dài tên/giá trị; yêu cầu mỗi field chỉ có một giá trị và có prefix `vnp_`.
3. Tạo map đơn rồi kiểm tra HMAC và `vnp_TmnCode`.
4. Nếu có `vnp_SecureHashType`, chỉ chấp nhận HmacSHA512 trong implementation này.
5. Kiểm tra định dạng reference, amount, response code, transaction status và transaction number.
6. Chuẩn hóa transaction number bằng parse số rồi đổi về string; `000123` và `123` được coi là cùng mã lưu trong database.
7. Parse `vnp_PayDate` theo `uuuuMMddHHmmss`, chế độ STRICT; callback thành công phải có ngày và mã giao dịch khác 0.
8. Từ chối ngày quá xa trong tương lai, kiểm tra currency nếu provider có gửi.
9. Trả `VerifiedVnpayNotification`.

Kiểm tra amount trong `verify` chỉ là kiểm tra cấu trúc. So sánh số tiền với Order phải thực hiện sau khi khóa dòng Order trong transaction.

**Tự kiểm tra:** callback bị sửa field nhưng không ký lại phải hỏng HMAC trước khi truy vấn đơn; callback có HMAC đúng nhưng sai amount của Order phải nhận mã 04 khi xử lý nghiệp vụ.

## Bước 11 — Viết URL thanh toán và service checkout

### 11.1. Tạo bộ tham số gửi sang VNPay

Trong `VnpayGateway.paymentUrl`, tạo `TreeMap<String,String>` với các giá trị sau:

| Field | Nguồn dữ liệu trong dự án |
| --- | --- |
| `vnp_Version`, `vnp_Command` | `2.1.0`, `pay` |
| `vnp_TmnCode` | Cấu hình backend |
| `vnp_Amount` | Tổng tiền snapshot của Order nhân 100 |
| `vnp_CurrCode` | `VND` |
| `vnp_TxnRef` | `Order.paymentRequestRef` |
| `vnp_OrderInfo` | Chuỗi ASCII mô tả đơn |
| `vnp_OrderType` | `other` |
| `vnp_Locale`, `vnp_BankCode` | Request hợp lệ hoặc giá trị mặc định |
| `vnp_ReturnUrl` | Cấu hình backend |
| `vnp_IpAddr` | Remote address mà server nhận được |
| `vnp_CreateDate` | `paymentRequestedAt` |
| `vnp_ExpireDate` | Hạn giữ vé của Order |

Kết quả:

```java
return properties.getPayUrl() + "?" + VnpayChecksum.canonicalQuery(fields)
        + "&vnp_SecureHash=" + VnpayChecksum.sign(fields, properties.getHashSecret());
```

Không tự gia hạn giữ vé thêm 10 phút tại checkout. `vnp_ExpireDate` vẫn theo thời hạn do SCRUM-21 tạo.

### 11.2. Viết VnpayCheckoutService.create

File đầy đủ: [VnpayCheckoutService.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/VnpayCheckoutService.java).

Inject `OrderRepository`, `VnpayGateway` và `Clock`. Method public `create` có:

```java
@Transactional(rollbackFor = Exception.class, timeout = 15)
public CheckoutResponse create(Long orderId, String email,
        CreatePaymentRequest request, String ipAddress) {
    // Gõ nội dung theo trình tự bên dưới, đối chiếu file hoàn chỉnh.
}
```

Trình tự:

1. Kiểm tra gateway đã được cấu hình.
2. Lấy Order bằng `findByIdForUpdate`.
3. So sánh `email` lấy từ JWT với `order.user.email`; kiểm tra tài khoản ACTIVE.
4. Kiểm tra Order HOLDING và còn hạn. URL VNPay dùng thời gian đến giây nên bản hiện tại tránh tạo URL khi hạn được làm tròn đến giây đã hết.
5. Kiểm tra số tiền có thể gửi sang VNPay.
6. Nếu chưa có request reference thì tạo và lưu metadata.
7. Tạo URL và trả DTO.

Đoạn tạo mã:

```java
if (order.getPaymentRequestRef() == null) {
    order.setPaymentRequestRef("EZ" + UUID.randomUUID().toString().replace("-", ""));
    order.setPaymentRequestedAt(now.truncatedTo(ChronoUnit.SECONDS));
    order.setPaymentMethod("VNPAY");
    order.setPaymentStatus(PaymentStatus.PENDING);
}
```

Khóa dòng Order đảm bảo hai lần bấm checkout đồng thời không tạo hai reference khác nhau. Lần gọi sau dùng lại metadata đã lưu.

Bạn không thấy `orders.save(order)` ở cuối method vì Order được tải trong transaction và đang được JPA quản lý. Khi transaction flush/commit, JPA phát hiện thay đổi field và ghi UPDATE. Cơ chế đó chỉ áp dụng cho entity đang được quản lý trong transaction, không phải mọi object Java có setter.

**Tự kiểm tra:** thử checkout hai lần; `paymentRequestRef` phải giống nhau. Tổng tiền trong URL phải khớp database, chưa có Ticket và `soldQuantity` chưa tăng.

## Bước 12 — Hiểu phạm vi của @Transactional trước khi viết phần trừ tồn

Mục tiêu là:

```text
Bắt đầu transaction
  Khóa TicketType và Order
  Kiểm tra dữ liệu
  Tăng soldQuantity
  Đổi Order thành PAID
  Tạo đủ Ticket
Commit transaction
```

Không chia ba nhóm UPDATE/INSERT này thành ba method `REQUIRES_NEW`. Nếu một method commit riêng, method sau lỗi không thể rollback phần đã commit.

Trong dự án, `PaymentTransactionService.apply` gọi `TicketsService.generateTickets`, vốn có `@Transactional` mặc định REQUIRED. Khi được gọi qua Spring bean trên cùng thread, method tạo vé tham gia transaction đang có; nó không commit độc lập. `@Async` không được đặt vào bước tạo bản ghi Ticket vì thread mới không mang theo transaction của thread gọi.

`rollbackFor = Exception.class` bổ sung rollback cho checked exception. Cơ chế mặc định và phạm vi transaction theo thread được mô tả trong [Transactional của Spring 6.1.14](https://docs.spring.io/spring-framework/docs/6.1.14/javadoc-api/org/springframework/transaction/annotation/Transactional.html).

Một điểm dễ sai là tự gọi method trong cùng object:

```java
// Ví dụ lỗi thiết kế để nhận biết, không dùng trong phần triển khai.
public VnpayIpnResponse notify(...) {
    return this.apply(...);
}

@Transactional
public VnpayIpnResponse apply(...) {
    // ...
}
```

Trong cơ chế proxy thông thường của Spring, `this.apply(...)` không đi qua proxy nên annotation ở method được gọi không mở transaction như bạn kỳ vọng. Vì vậy phần triển khai có **hai bean riêng**: `VnpayNotificationService` gọi `PaymentTransactionService`. Xem [Spring về proxy và self-invocation](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html).

`timeout = 15` cấu hình timeout transaction cho phần database; nó không phải lệnh cưỡng bức ngắt mọi đoạn Java hoặc bảo đảm mọi tác vụ luôn dừng đúng giây thứ 15.

**Tự kiểm tra:** bạn phải chỉ ra được method nào mở transaction và vì sao hàm sinh vé nằm trong transaction đó.

## Bước 13 — Viết PaymentTransactionService: phần cốt lõi của SCRUM-22

File hoàn chỉnh để đối chiếu: [PaymentTransactionService.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/PaymentTransactionService.java).

Tạo class `@Service`, dùng constructor injection. Các dependency là `OrderRepository`, `OrderItemRepository`, `TicketTypeRepository`, `TicketRepository`, `TicketsService`, `ReservationStore`, `ApplicationEventPublisher` và `Clock`.

Chia method `apply` thành các bước dưới đây và viết theo đúng thứ tự. Toàn bộ các bước nằm trong một method public có `@Transactional(rollbackFor = Exception.class, timeout = 15)`.

### 13.1. Khóa dòng TicketType rồi khóa Order

Đoạn mở đầu của method:

```java
Map<Long, TicketType> locked = new TreeMap<>();
for (Long id : expectedTypeIds.stream().distinct().sorted().toList()) {
    locked.put(id, ticketTypes.findByIdForUpdate(id)
            .orElseThrow(PaymentException::invalidNotification));
}

Order order = orders.findByIdForUpdate(orderId)
        .orElseThrow(PaymentException::invalidNotification);
```

Giữ thứ tự này nhất quán giữa các request thanh toán. `locked` chứa các entity được quản lý trong transaction; sau này cập nhật setter trên các object này sẽ được JPA ghi xuống database.

### 13.2. Kiểm tra lại mã request, phương thức, số tiền và thời gian

```java
if (!notification.requestReference().equals(order.getPaymentRequestRef())
        || !"VNPAY".equals(order.getPaymentMethod())) {
    throw PaymentException.invalidNotification();
}
if (notification.amount() != VnpayGateway.amountInMinorUnits(order.getTotalAmount())) {
    return VnpayIpnResponse.wrongAmount();
}
if (notification.payDate() != null
        && (order.getPaymentRequestedAt() == null
        || notification.payDate().isBefore(order.getPaymentRequestedAt()))) {
    throw PaymentException.invalidNotification();
}
```

Không ghi metadata thành công trước các kiểm tra này. HMAC hợp lệ chỉ chứng minh dữ liệu được ký bởi bên có secret; bạn vẫn phải xác nhận nội dung phù hợp với đơn đang xử lý.

### 13.3. Chặn callback đã xử lý

Kiểm tra `paymentStatus` khi đã có khóa Order:

| Trạng thái đang lưu | Callback mới | Xử lý hiện tại |
| --- | --- | --- |
| SUCCEEDED | Cùng giao dịch thành công | Trả 02, không tăng soldQuantity hoặc tạo Ticket |
| SUCCEEDED | Mã giao dịch thành công khác | Từ chối để không ghi đè paymentRef |
| REVIEW_REQUIRED | Callback lặp | Giữ trạng thái đối soát, thường trả 02 |
| REVIEW_REQUIRED chưa có paymentRef | Sau đó nhận thành công có mã giao dịch | Bổ sung paymentRef/paidAt, vẫn giữ REVIEW_REQUIRED |
| FAILED | Callback thất bại lặp | Trả 02 |
| FAILED | Sau đó nhận thành công | Xử lý tiếp nhưng đơn đã hủy/hết hạn sẽ vào đối soát |
| PENDING | Callback đầu tiên | Xử lý tiếp |

Code cho các trường hợp trên đã có ở đầu method `apply`. Khi tự viết, bắt đầu với PENDING/SUCCEEDED và test callback lặp; sau đó bổ sung FAILED/REVIEW_REQUIRED trước khi coi hoàn tất.

Không chỉ kiểm tra “đã có Ticket chưa” ở ngoài khóa. Hai request có thể đồng thời thấy chưa có Ticket. Khóa Order khiến request sau phải quan sát trạng thái sau khi request trước kết thúc, hoặc nhận lỗi khóa để retry.

### 13.4. Đọc và kiểm tra snapshot OrderItem

```java
List<OrderItem> lines = orderItems.findByOrderId(orderId);
SortedMap<Long, Long> quantities = validateLines(order, lines, locked.keySet());
LocalDateTime now = LocalDateTime.now(bookingClock);
```

Viết helper `validateLines` để:

- Từ chối đơn không có dòng vé.
- Yêu cầu quantity dương, unitPrice không âm, subtotal không null.
- Kiểm tra `unitPrice * quantity == subtotal` cho từng dòng.
- Kiểm tra tổng subtotal bằng `Order.totalAmount`.
- Cộng quantity theo TicketType và bảo đảm tập ID khớp các dòng đã khóa.

Không lấy giá hiện tại của `TicketType` để tính lại tiền thanh toán. Giá của hạng vé có thể đã đổi sau lúc người mua giữ chỗ; OrderItem là snapshot mà người mua đã đặt.

Đọc `now` sau khi lấy **tất cả khóa database**. Một transaction có thể đã phải chờ khóa; hạn còn hiệu lực lúc request bắt đầu chưa chắc còn hiệu lực lúc bắt đầu trừ tồn.

### 13.5. Xử lý callback thất bại và mã cần đối soát

Lưu hai code từ notification. Nếu không đồng thời là 00/00:

- Thất bại thông thường: đặt paymentStatus FAILED; đơn HOLDING chuyển CANCELLED hoặc EXPIRED tùy deadline.
- Các mã mà implementation coi cần xem xét (`07` hoặc transaction status `04`): đặt REVIEW_REQUIRED; nếu có mã giao dịch hợp lệ thì lưu lại để đối soát.
- Không tăng soldQuantity, không tạo Ticket.
- Đăng ký xóa marker sau commit, trả 00 xác nhận đã ghi nhận thông báo.

HTTP response thành công cho provider ở trường hợp này nghĩa là EzTicket đã lưu kết quả, không phải người mua đã được cấp vé. Trạng thái người mua đọc nằm ở `PaymentStatusResponse`.

### 13.6. Ghi mã giao dịch ngân hàng và kiểm tra quyền giữ chỗ

Helper `recordPaymentReference` kiểm tra `existsByPaymentRef`, sau đó đặt `paymentRef` và `paidAt`. Unique constraint trên cột này vẫn là lớp bảo vệ cuối cùng nếu có một cuộc đua giữa những đơn khác nhau.

Điều kiện để phát hành vé:

```java
boolean canFulfill = order.getStatus() == OrderStatus.HOLDING
        && order.getHoldExpiresAt() != null
        && order.getHoldExpiresAt().isAfter(now);
```

Với từng TicketType của đơn, bản hiện tại kiểm tra thêm:

```java
long heldByOthers = orderItems.heldQuantity(type.getId(), now) - requestedQuantity;
long afterSale = (long) type.getSoldQuantity() + requestedQuantity;

boolean stockOkay = heldByOthers >= 0
        && afterSale <= type.getTotalQuantity()
        && afterSale + heldByOthers <= type.getTotalQuantity();
```

`requestedQuantity` ở đoạn trích là quantity của hạng vé trong đơn đang trả tiền, tương ứng `entry.getValue()` ở file đầy đủ. Chỉ dùng phép trừ lượng của chính đơn sau khi đã xác nhận đơn HOLDING còn hạn.

Ví dụ total=10, sold=4, các đơn còn hạn giữ 5 vé, trong đó đơn đang thanh toán giữ 2. Khi thanh toán:

```text
heldByOthers = 5 - 2 = 3
afterSale = 4 + 2 = 6
afterSale + heldByOthers = 9 <= 10: đủ tồn
```

Ngoài tồn, bản hiện tại kiểm tra hạng vé không CLOSED, sự kiện OPEN và chưa bắt đầu. Nếu một điều kiện không còn phù hợp, lưu REVIEW_REQUIRED và kết thúc mà không phát hành vé mới. Đơn hết hạn chuyển EXPIRED, còn đơn HOLDING không thể hoàn tất vì điều kiện khác chuyển CANCELLED.

Chính sách này là lựa chọn nghiệp vụ của EzTicket trong implementation hiện tại. Nó tránh lấy vé đã được người khác giữ khi callback đến muộn, đồng thời lưu được thông tin để đội vận hành đối soát/hoàn tiền. Hoàn tiền qua API ngân hàng không nằm trong transaction này.

### 13.7. Tăng soldQuantity, cập nhật PAID và tạo đủ Ticket

Đoạn trích từ nhánh thành công:

```java
for (var entry : quantities.entrySet()) {
    TicketType type = locked.get(entry.getKey());
    int sold = Math.toIntExact(type.getSoldQuantity() + entry.getValue());
    type.setSoldQuantity(sold);
    if (sold == type.getTotalQuantity()) {
        type.setStatus(TicketTypeStatus.SOLD_OUT);
    }
}

order.setStatus(OrderStatus.PAID);
order.setPaymentStatus(PaymentStatus.SUCCEEDED);

List<Ticket> issued = ticketsService.generateTickets(orderId);
long expected = quantities.values().stream().mapToLong(Long::longValue).sum();
if (issued.size() != expected) {
    throw new IllegalStateException("Incomplete ticket issuance");
}
tickets.flush();

removeMarkerAfterCommit(orderId);
events.publishEvent(new OrderPaidEvent(orderId));
return VnpayIpnResponse.accepted();
```

Đặt Order thành PAID trước khi gọi `generateTickets` vì hàm sinh vé kiểm tra trạng thái này. Việc setter đã đổi PAID không đồng nghĩa database đã commit: mọi thay đổi vẫn thuộc transaction đang chạy.

`flush()` đưa các thay đổi đang chờ xuống database để kiểm tra nhiều lỗi sớm hơn, nhưng flush **không phải commit**. Constraint deferred vẫn có thể lỗi tại commit; vì thế bộ điều phối phải bắt lỗi ở bên ngoài Spring transaction proxy.

### 13.8. Xóa marker Redis sau commit

Helper được dùng trong method trên:

```java
private void removeMarkerAfterCommit(Long orderId) {
    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                reservations.remove(orderId);
            }
        }
    );
}
```

Đừng xóa marker ngay trước lúc database commit. Nếu commit thất bại, đơn vẫn phải có quyền giữ chỗ cho lần xử lý lại. `ReservationStore.remove` hiện có xử lý lỗi Redis và để TTL dọn marker nếu cần; nguồn tính tồn vẫn là Order/OrderItem trong database.

### 13.9. Vì sao không có nhiều lời gọi save?

Order và TicketType vừa được repository tải vào transaction nên được JPA quản lý. Setter làm chúng trở thành dirty; flush/commit ghi UPDATE. Ticket là object mới nên `TicketsService.generateTickets` phải gọi repository save để INSERT.

Đừng viết một bản `apply` chỉ gọi các repository riêng lẻ bên ngoài transaction rồi nghĩ mỗi `save()` sẽ đủ ACID cho cả quy trình. Transaction của ba nhóm dữ liệu phải là cùng một giao dịch bao ngoài.

**Tự kiểm tra:** đọc cả file và xác định vị trí của BEGIN, kiểm tra idempotency, PAID, tạo vé, flush và commit. Commit xảy ra khi lời gọi qua Spring proxy kết thúc thành công, không nằm ở câu `return` trong thân method.

## Bước 14 — Viết bộ điều phối IPN và đặt Redis lock bên ngoài transaction

File: [VnpayNotificationService.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/VnpayNotificationService.java).

Bean này inject `VnpayGateway`, `OrderRepository`, `OrderItemRepository`, `TicketInventoryLock`, `PaymentTransactionService`. Method `notify` **không** có `@Transactional`:

```java
public VnpayIpnResponse notify(MultiValueMap<String, String> parameters) {
    try {
        VerifiedVnpayNotification notification = gateway.verify(parameters);
        Long orderId = orders.findIdByPaymentRequestRef(notification.requestReference())
                .orElse(null);
        if (orderId == null) return VnpayIpnResponse.notFound();

        var ids = items.findTicketTypeIdsByOrderId(orderId);
        if (ids.isEmpty()) return VnpayIpnResponse.retry();

        return inventoryLocks.withLocks(ids,
                () -> transactions.apply(orderId, ids, notification));
    } catch (PaymentException e) {
        return "INVALID_PAYMENT_SIGNATURE".equals(e.getErrorCode())
                ? VnpayIpnResponse.invalidSignature()
                : VnpayIpnResponse.retry();
    } catch (RuntimeException e) {
        log.warn("VNPay IPN not applied; provider may retry: {}",
                e.getClass().getSimpleName());
        return VnpayIpnResponse.retry();
    }
}
```

Ba mốc cần hiểu:

```text
withLocks lấy Redis locks
  → gọi Spring proxy của transactions.apply
      → mở transaction database
      → khóa dòng, xử lý, tạo vé
      → commit hoặc rollback
  → proxy trả kết quả hoặc ném lỗi
withLocks chạy finally, mở Redis locks
```

Vì vậy Redis lock còn được giữ đến lúc transaction kết thúc. Nếu đặt `@Transactional` trên method ngoài rồi unlock trước khi method ngoài return, database có thể chưa commit mà người mua khác đã lấy được Redis lock.

Không bọc phần nghiệp vụ bằng try/catch ngay trong `apply` rồi trả 00 khi lỗi. Điều đó có thể làm caller hiểu sai kết quả và làm mất tín hiệu cần rollback. Với cấu trúc hiện tại, lỗi ở flush hoặc commit đi ra khỏi proxy, bộ điều phối mới đổi thành 99.

Khi Redis lock đang bận, SCRUM-21 dùng chờ 0 giây. Với API hold, tình huống này là HTTP 409. Với IPN, bộ điều phối chuyển sang `RspCode=99` để provider có thể gọi lại. Callback đến sau khi đơn đã commit sẽ nhận 02 và không phát hành thêm vé.

Lỗi log ở đây chỉ ghi loại ngoại lệ. Không in toàn bộ query string callback hay secret.

**Tự kiểm tra:** đảm bảo bạn inject một `PaymentTransactionService` bean khác, không gọi `this.apply`, không mở transaction trước `withLocks` và không trả 00 từ catch lỗi transaction.

## Bước 15 — Tạo controller và cấu hình bảo vệ endpoint

File đầy đủ: [PaymentController.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/controller/PaymentController.java).

Class có `@RestController`, `@RequestMapping("/api/v1/payments")`, `@RequiredArgsConstructor`; inject hai service checkout và notification. Viết bốn endpoint:

| Endpoint | Người gọi | Tác dụng |
| --- | --- | --- |
| POST `/vnpay/orders/{orderId}/checkout` | Chủ đơn có JWT | Tạo URL thanh toán |
| GET `/vnpay/ipn` | VNPay với chữ ký | Áp dụng kết quả vào database |
| GET `/vnpay/return` | Trình duyệt với callback có chữ ký | Đọc kết quả đã lưu |
| GET `/orders/{orderId}` | Chủ đơn hoặc admin có JWT | Đọc trạng thái đơn/thanh toán |

Hai đoạn controller quan trọng:

```java
@PostMapping("/vnpay/orders/{orderId}/checkout")
public ApiResponse<CheckoutResponse> create(@PathVariable Long orderId,
        @Valid @RequestBody(required = false) CreatePaymentRequest request,
        Authentication authentication, HttpServletRequest servletRequest) {
    return ApiResponse.ok("Tạo URL thanh toán thành công", checkout.create(
            orderId, authentication.getName(), request,
            servletRequest.getRemoteAddr()));
}

@GetMapping("/vnpay/ipn")
public VnpayIpnResponse ipn(
        @RequestParam MultiValueMap<String, String> parameters) {
    return notifications.notify(parameters);
}
```

Lấy email từ `Authentication`, không nhận email người mua do request tự khai báo. Code hiện tại dùng `getRemoteAddr()` để không tự tin vào header do client đặt; nếu triển khai qua reverse proxy, cấu hình proxy/forwarded headers cần được thống nhất khi deploy.

Thêm vào `SecurityConfig` trước rule `anyRequest().authenticated()`:

```java
.requestMatchers(HttpMethod.GET,
        "/api/v1/payments/vnpay/ipn",
        "/api/v1/payments/vnpay/return").permitAll()
```

VNPay không có access token của người mua nên IPN được mở ở lớp JWT, sau đó service bắt buộc kiểm tra chữ ký. Không permit toàn bộ `/api/v1/payments/**`, vì checkout/status vẫn cần phân quyền.

Admin có thể đọc status đơn qua rule trong controller/service; checkout vẫn yêu cầu đúng chủ đơn. Bản hiện tại không dùng quyền admin để thanh toán thay một chủ đơn khác.

**Tự kiểm tra:** gọi checkout không có token phải nhận 401; token của người khác phải nhận 403; gọi IPN không có JWT được vào service nhưng thiếu chữ ký không thể cập nhật đơn.

## Bước 16 — Chuyển việc tạo Ticket vào transaction, để PDF/email chạy sau

Hàm [TicketsService.generateTickets](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/TicketsService.java) đã có từ phần trước. Giữ annotation `@Transactional` REQUIRED của hàm và gọi nó trực tiếp từ `PaymentTransactionService.apply`.

Trong hàm sinh vé, mỗi đơn vị quantity tạo một UUID và QR:

```java
String ticketCode = UUID.randomUUID().toString();
QrPayloadCodec.SignedQr signed = qrPayloadCodec.sign(ticketCode, eventId);
Ticket ticket = Ticket.builder()
        .ticketCode(ticketCode)
        .order(order)
        .orderItem(item)
        .ticketType(item.getTicketType())
        .user(order.getUser())
        .event(item.getTicketType().getEvent())
        .holderName(order.getUser().getFullName())
        .qrPayload(signed.payload())
        .qrSignature(signed.signature())
        .status(TicketStatus.VALID)
        .build();
created.add(ticketRepository.save(ticket));
```

Đoạn này nằm trong hai vòng lặp OrderItem và quantity ở file đầy đủ. Cột ticket_code đã unique từ schema V1; nếu INSERT bị lỗi thì transaction thanh toán cũng lỗi.

Thêm hàm chỉ đọc để worker lấy vé đã được phát hành:

```java
@Transactional(readOnly = true)
public List<Ticket> findIssuedTickets(Long orderId) {
    return ticketRepository.findByOrderId(orderId);
}
```

Sửa [TicketIssuanceListener.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/event/TicketIssuanceListener.java):

```java
@Async("ticketTaskExecutor")
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
public void onOrderPaid(OrderPaidEvent event) {
    // Lấy Ticket đã commit bằng findIssuedTickets.
    // Sinh PDF cho từng Ticket.
    // Phát TicketsReadyEvent để OrderMailListener gửi mail.
}
```

Đổi lời gọi cũ `generateTickets(orderId)` trong worker thành `findIssuedTickets(orderId)`. Nếu vẫn để worker tạo Ticket thì Order/stock có thể đã commit trước, Ticket tạo thất bại sau đó — không đáp ứng yêu cầu “cùng một transaction” của SCRUM-22.

Giữ việc sinh file và gửi email ra ngoài transaction database: email đã gửi và file đã ghi không tự rollback như INSERT. Bản hiện tại dùng event Spring trong tiến trình; nếu tiến trình dừng sau commit trước khi worker hoàn tất, vẫn cần quy trình retry/recovery riêng. Khi dự án yêu cầu bảo đảm xử lý lại qua restart, đó là lúc thêm outbox hoặc hàng đợi bền vững.

**Tự kiểm tra:** sau IPN thành công, database phải có đủ Ticket ngay, dù PDF/email còn đang chạy. Nếu transaction rollback, worker PDF/mail không được khởi chạy từ event đó.

## Bước 17 — Viết Return và API đọc trạng thái đúng vai trò

Trong `VnpayCheckoutService`, viết `browserReturn` với `@Transactional(readOnly = true)`:

1. `gateway.verify(parameters)` để kiểm tra callback.
2. Tìm Order theo paymentRequestRef.
3. Kiểm tra amount khớp Order.
4. Dựng `PaymentStatusResponse` từ database.

Không gọi `transactions.apply` trong hàm này. Người dùng có thể đóng trình duyệt, mở lại URL hoặc Return tới trước IPN; trạng thái đơn được xác nhận tại server phải dựa vào luồng IPN.

`status(orderId, email, admin)` đọc Order bằng ID và kiểm tra chủ đơn/admin. Đây là API frontend có thể gọi lại để nhận kết quả mới nhất.

| Tình huống | Kết quả frontend nên hiểu |
| --- | --- |
| Return hợp lệ, IPN chưa xử lý | Chờ xác nhận, chưa hiển thị là đã có vé |
| PAID/SUCCEEDED | Có thể tải danh sách vé đã tạo |
| FAILED | Giao dịch không thành công |
| REVIEW_REQUIRED | Liên hệ hỗ trợ đối soát, không tự thử cấp vé vào chỗ của người khác |
| Hold đã quá hạn dù job chưa đổi trạng thái | Dựa thêm vào expiresAt của luồng giữ vé khi hiển thị thời gian |

Các trang frontend hiện vẫn có dữ liệu mẫu. Khi tích hợp, dùng ID thật từ hold, mở `data.paymentUrl` và đọc status API; không đổi Order thành PAID bằng một `setTimeout` ở frontend.

## Bước 18 — Tự viết kiểm thử thay vì chỉ bấm thử một lần

Kiểm thử được xây từ nhỏ đến lớn. Các file hiện tại là ví dụ hoàn chỉnh để bạn tái tạo.

### 18.1. Nền kiểm thử

Đọc theo thứ tự:

| File | Mục đích |
| --- | --- |
| [IntegrationTestSupport.java](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/support/IntegrationTestSupport.java) | Khởi động PostgreSQL và Redis trên port riêng, inject cấu hình |
| [DatabaseTestSupport.java](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/support/DatabaseTestSupport.java) | Dọn database test, tạo user/event, helper HTTP/JWT |
| [PaymentTestSupport.java](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/support/PaymentTestSupport.java) | Merchant chỉ dành cho test, helper hold/checkout và ký callback độc lập |

`DatabaseTestSupport` chờ worker sau mỗi test và trước khi dọn dữ liệu. Nếu dọn ngay khi worker PDF/email còn đang query, bạn có thể tạo deadlock hoặc để worker của test trước đọc nhầm dữ liệu test sau.

Các test thanh toán mock `TicketPdfService` và `OrderMailService` để kiểm tra lời gọi sau commit mà không cần SMTP hoặc ghi file thật. PostgreSQL, Redis, HTTP endpoint, chữ ký, repository và transaction vẫn được dùng để kiểm chứng luồng chính. Bộ test PDF/mail có sẵn kiểm tra riêng phần render/gửi mail với các dependency phù hợp.

### 18.2. Nhóm test chức năng

Trong [PaymentIntegrationTest.java](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/PaymentIntegrationTest.java), viết lần lượt:

1. Checkout sinh URL đúng tổng tiền, ref và deadline.
2. Callback 00/00 hợp lệ tạo PAID, trừ đúng quantity và sinh đủ UUID.
3. Nhiều hạng vé cùng đơn được xử lý toàn bộ theo giá snapshot.
4. Gửi lại cùng callback không làm tăng soldQuantity hay số Ticket.
5. Chữ ký/merchant/số tiền sai không đổi dữ liệu.
6. Trường trùng, ngày không tồn tại hoặc thiếu tham số bị từ chối.
7. Reference không có trong database trả 01.
8. Callback thất bại giải phóng chỗ mà không phát vé.
9. Callback thành công đến sau hạn giữ chỗ vào REVIEW_REQUIRED.
10. Một mã giao dịch ngân hàng không dùng được cho hai đơn.
11. Return có chữ ký đúng vẫn chỉ đọc trạng thái.
12. Người khác không checkout hoặc đọc status đơn của bạn được.

Ví dụ khung của test callback lặp, đặt trong class kế thừa `PaymentTestSupport`:

```java
@Test
void callbackReplayDoesNotSellOrIssueAgain() {
    var type = ticketType("VIP", 3);
    Long id = hold(type, 2);
    checkout(id);
    var notification = success(id);

    assertThat(responseCode(notify(notification))).isEqualTo("00");
    assertThat(responseCode(notify(notification))).isEqualTo("02");
    assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity())
            .isEqualTo(2);
    assertThat(tickets.findByOrderId(id)).hasSize(2);
}
```

Các helper `success`/`notify` nằm trong PaymentTestSupport. `signedQuery` ở helper không gọi `VnpayChecksum.sign` của mã production, để giảm nguy cơ hàm test lặp lại cùng lỗi ký.

### 18.3. Chứng minh rollback giữa chừng

Mở [PaymentRollbackIntegrationTest.java](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/PaymentRollbackIntegrationTest.java).

Dùng `@SpyBean QrPayloadCodec qr`, cho lần ký thứ nhất chạy thật và lần thứ hai lỗi:

```java
AtomicInteger signed = new AtomicInteger();
doAnswer(call -> {
    if (signed.incrementAndGet() == 2) {
        throw new IllegalStateException("Injected failure after first insert");
    }
    return call.callRealMethod();
}).when(qr).sign(anyString(), anyLong());
```

Chuẩn bị đơn có ít nhất hai vé, tạo checkout rồi gửi IPN thành công. Sau response 99, xác nhận:

```text
Order.status vẫn HOLDING
Order.paymentStatus vẫn PENDING
paymentRef, paidAt và response code chưa được lưu từ lần IPN lỗi
soldQuantity của mọi hạng trong đơn vẫn như trước
Số Ticket đã tạo bởi lần xử lý này = 0
Marker Redis của đơn vẫn tồn tại
PDF và email chưa được gọi
```

Sau đó bỏ lỗi giả lập và gửi lại cùng callback: phải thành công và chỉ có đúng số Ticket cần có.

Viết thêm test checked exception, vì đây là lý do dùng `rollbackFor = Exception.class`.

### 18.4. Chứng minh lỗi tại commit cũng rollback

Trong database kiểm thử riêng, test hiện tại đổi foreign key `fk_orders_users` thành deferred, rồi tạo user_id không tồn tại **sau khi hàm tạo vé đã chạy**. Constraint phát hiện lỗi khi commit.

Mục tiêu là chứng minh không chỉ lỗi lúc chạy Java/INSERT mới rollback. Test phải nhận 99, không còn vé/tồn đã tăng và không chạy worker. Test khôi phục constraint trong `finally`. Chỉ chạy tình huống này trên database do test support khởi tạo.

### 18.5. Chứng minh an toàn khi có nhiều request

Mở [PaymentConcurrencyIntegrationTest.java](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/PaymentConcurrencyIntegrationTest.java). Dùng ExecutorService và CountDownLatch để bắt đầu 20 tác vụ gần cùng lúc:

```java
try (var pool = Executors.newFixedThreadPool(20)) {
    CountDownLatch start = new CountDownLatch(1);
    var futures = IntStream.range(0, 20).mapToObj(i -> pool.submit(() -> {
        start.await();
        return responseCode(notify(parameters));
    })).toList();

    start.countDown();
    // Đọc từng future với timeout; assert đúng một lần áp dụng thành công.
}
```

Trong đợt đồng thời, 00 nghĩa là đã áp dụng, 02 là đã xử lý trước đó, 99 có thể do inventory lock đang bận. Không ép cả 19 request còn lại phải trả 02 ngay, vì policy Redis là không chờ khóa. Sau khi đợt đầu xong, retry cùng callback phải nhận 02 và database vẫn chỉ có một lần bán.

Test thêm ba tình huống:

- Nhiều đơn hợp lệ cùng hạng vé, retry callback bận để mọi đơn có thể hoàn tất.
- Một request giữ vé mới chạy song song với thanh toán.
- Giao dịch khác giữ PostgreSQL row lock, IPN phải chờ; thay deadline thành đã hết rồi nhả khóa để chứng minh code kiểm tra hạn **sau khi chờ khóa**.

### 18.6. Chạy test theo từng nhóm

Từ thư mục backend:

```powershell
# Khi đã viết xong checksum.
.\mvnw.cmd -B -ntp "-Dtest=VnpayChecksumTest" test

# Khi đã nối xong toàn bộ API và test support.
.\mvnw.cmd -B -ntp "-Dtest=PaymentIntegrationTest,PaymentDisabledIntegrationTest" test

# Kiểm tra transaction và concurrency sau khi đã có chức năng cơ bản.
.\mvnw.cmd -B -ntp "-Dtest=PaymentRollbackIntegrationTest,PaymentConcurrencyIntegrationTest" test

# Trước khi bàn giao.
.\mvnw.cmd -B -ntp clean verify
```

Kết quả đã ghi nhận ở lần triển khai SCRUM-22 ngày 21/10/2026: **86 test đạt**, gồm 58 test nền và 28 test thanh toán mới. Khi chỉ chỉnh tài liệu hướng dẫn, con số này là kết quả kiểm thử mã nguồn của lần triển khai, không phải một lần chạy Sandbox thật.

**Tự kiểm tra:** xác nhận có test làm hỏng vé thứ hai và test callback đồng thời, thay vì chỉ kiểm tra response thành công của một request.

## Bước 19 — Tự nghiệm thu với API và VNPay Sandbox

### 19.1. Khởi động backend với cấu hình local

Thiết lập DB/Redis/JWT trong `.env` theo `.env.example`. Nếu dùng dịch vụ local bằng Docker, chạy `docker compose up -d` từ thư mục backend; chọn DB_URL/credentials tương ứng với compose hoặc dịch vụ nhóm dùng.

```powershell
cd ezticket-backend
.\mvnw.cmd spring-boot:run
```

Ứng dụng dùng Flyway để áp dụng V4. Đọc log khởi động để xác nhận migration và kết nối Redis/database thành công.

### 19.2. Đăng nhập, giữ vé và tạo checkout bằng PowerShell

Thay tài khoản và ticketTypeId bằng dữ liệu thật của môi trường local:

```powershell
$ezticketBaseUrl = 'http://localhost:8080'

$ezticketLoginBody = @{
    email = 'your-local-account@example.com'
    password = 'your-local-password'
} | ConvertTo-Json
$ezticketLogin = Invoke-RestMethod -Method Post `
    -Uri "$ezticketBaseUrl/api/auth/login" `
    -ContentType 'application/json' -Body $ezticketLoginBody
$ezticketHeaders = @{ Authorization = "Bearer $($ezticketLogin.accessToken)" }

$ezticketHoldBody = @{
    items = @(@{ ticketTypeId = 1; quantity = 2 })
} | ConvertTo-Json -Depth 5
$ezticketHold = Invoke-RestMethod -Method Post `
    -Uri "$ezticketBaseUrl/api/v1/bookings/hold" `
    -Headers $ezticketHeaders -ContentType 'application/json' -Body $ezticketHoldBody
$ezticketOrderId = $ezticketHold.data.orderId

$ezticketCheckout = Invoke-RestMethod -Method Post `
    -Uri "$ezticketBaseUrl/api/v1/payments/vnpay/orders/$ezticketOrderId/checkout" `
    -Headers $ezticketHeaders -ContentType 'application/json' `
    -Body '{"bankCode":"NCB","locale":"vn"}'
$ezticketCheckout.data.paymentUrl
```

Auth login của dự án trả accessToken trực tiếp, còn hold/checkout trả dữ liệu dưới `data`. Đây là lý do các dòng lấy token và orderId khác nhau.

Nếu chưa bật/cấu hình VNPay, bước checkout nhận 503 theo thiết kế. Để thanh toán thật trên Sandbox, điền TMN/secret do VNPay cấp và cấu hình địa chỉ public ở bước tiếp theo.

### 19.3. Kết nối được IPN từ VNPay

Backend cần có HTTPS public URL trỏ tới đúng ứng dụng đang dùng database/Redis thử nghiệm. Đăng ký IPN URL với VNPay và cấu hình Return URL phù hợp:

```text
IPN:    https://<public-backend-host>/api/v1/payments/vnpay/ipn
Return: https://<public-backend-host>/api/v1/payments/vnpay/return
```

VNPay server không thể gọi `localhost` trên máy bạn; local URL chỉ có ý nghĩa với tiến trình chạy trên chính máy đó. Việc cần endpoint IPN công khai có SSL được nêu trong [hướng dẫn kết nối PAY](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html).

Mở `paymentUrl` trong trình duyệt và thực hiện giao dịch theo tài khoản/test data Sandbox hiện hành do VNPay cung cấp. Sau giao dịch, kiểm tra cả log IPN và dữ liệu database; chỉ thấy trang Return chưa chứng minh IPN đã vào được backend.

### 19.4. Đọc trạng thái sau IPN

```powershell
Invoke-RestMethod -Method Get `
    -Uri "$ezticketBaseUrl/api/v1/payments/orders/$ezticketOrderId" `
    -Headers $ezticketHeaders

Invoke-RestMethod -Method Get `
    -Uri "$ezticketBaseUrl/api/v1/tickets/my" `
    -Headers $ezticketHeaders
```

Với đơn còn hạn và callback thành công, mong đợi PAID/SUCCEEDED và đủ số vé. Với callback đến sau hạn, mong đợi REVIEW_REQUIRED và không tăng số vé mới của đơn đó.

### 19.5. Kiểm tra trực tiếp trong SQL console

Thay ID 42 bằng orderId đang thử:

```sql
SELECT id, order_code, status, total_amount, hold_expires_at,
       payment_method, payment_request_ref, payment_ref, payment_status,
       payment_requested_at, paid_at, payment_response_code,
       payment_transaction_status
FROM orders
WHERE id = 42;

SELECT tt.id, tt.name, tt.total_quantity, tt.sold_quantity, tt.status
FROM ticket_types tt
WHERE tt.id IN (SELECT ticket_type_id FROM order_items WHERE order_id = 42);

SELECT ticket_code, order_id, order_item_id, ticket_type_id, status
FROM tickets
WHERE order_id = 42;

SELECT count(*) AS ticket_count, count(DISTINCT ticket_code) AS unique_codes
FROM tickets
WHERE order_id = 42;
```

Chụp lại kết quả trước/sau callback để làm bằng chứng nghiệm thu. Nếu có 2 vé thì `ticket_count` và `unique_codes` đều bằng 2; gửi lại callback không được làm hai giá trị tăng tiếp.

**Giới hạn của bằng chứng:** các test tự động chứng minh xử lý nội bộ với callback đã ký và dịch vụ test riêng. Chúng không chứng minh merchant thật đã được VNPay cấu hình đúng. Cần chạy luồng Sandbox thật để kiểm tra phần kết nối bên ngoài đó.

## Bước 20 — Debug theo triệu chứng

| Triệu chứng | Kiểm tra theo thứ tự |
| --- | --- |
| Checkout 503 PAYMENT_UNAVAILABLE | VNPay đã bật chưa; TMN/secret/URL đã được đọc từ đúng file `.env` chưa |
| Bật VNPay thì ứng dụng không khởi động | Đọc lỗi binding `VnpayProperties`; xem TMN, URL và secret |
| IPN nhận 401 | Hai GET callback có nằm trong permitAll trước anyRequest chưa |
| IPN trả 97 | Secret/merchant đúng môi trường chưa; chuỗi chuẩn, thứ tự field và encode một lần đúng chưa |
| IPN trả 04 | Amount được nhân 100 chưa; dùng snapshot Order hay giá catalog hiện tại |
| IPN trả 01 | `vnp_TxnRef` có đúng paymentRequestRef được lưu khi checkout không; backend dùng đúng database không |
| IPN trả 99 | Xem loại lỗi được log; khóa bận, tham số không hợp lệ, lỗi DB/Redis, QR hoặc commit |
| PAID nhưng thiếu Ticket | Tạo Ticket có còn nằm trong worker sau commit không; propagation có bị đổi thành REQUIRES_NEW không |
| Callback lặp tăng thêm vé | Kiểm tra idempotency sau khóa Order và unique paymentRef; xem có endpoint nào bỏ qua luồng giao dịch không |
| Return báo chờ mãi | IPN public URL đã đăng ký đúng và VNPay có gọi vào được không |
| PaymentStatus REVIEW_REQUIRED | Xem deadline, trạng thái event, stock và provider codes; không tự sửa PAID để bỏ qua nghiệp vụ |
| Test đôi khi deadlock khi dọn dữ liệu | Chờ worker kết thúc trước khi TRUNCATE và sau mỗi test |

Phân biệt hai kiểu lỗi transaction:

- Nếu ngoại lệ ném trước commit và code đúng transaction, dữ liệu phải rollback.
- Nếu lỗi ở PDF/email sau commit, database thanh toán vẫn PAID; debug pipeline worker, không diễn giải đây là lỗi rollback của transaction thanh toán.

## Bước 21 — Xử lý lỗi công cụ và bàn giao Git/CI

### 21.1. Maven Wrapper trên Windows

Trong phiên bản wrapper của dự án, truy cập `.Target[0]` khi Target là null có thể gây lỗi. Thay phần xác định Maven cache bằng cách lấy mảng trước:

```powershell
$mavenPathTargets = @((Get-Item -LiteralPath $MAVEN_M2_PATH).Target)
if (!$mavenPathTargets[0]) {
    $MAVEN_WRAPPER_DISTS = "$MAVEN_M2_PATH/wrapper/dists"
} else {
    $MAVEN_WRAPPER_DISTS = $mavenPathTargets[0] + "/wrapper/dists"
}
```

Đối chiếu [mvnw.cmd](../ezticket-backend/mvnw.cmd). Đây là sửa lỗi công cụ build kèm trong nhánh, tách biệt với logic thanh toán.

### 21.2. Chia commit để tự review

Nếu bạn tự triển khai tuần tự, có thể lưu theo các mốc:

```text
feat(SCRUM-22): add payment metadata and pessimistic inventory locks
feat(SCRUM-22): add signed VNPay checkout and callback validation
feat(SCRUM-22): settle orders and issue tickets atomically
test(SCRUM-22): cover payment replay concurrency and rollback
docs(SCRUM-22): document sandbox setup and integration
```

Đó là gợi ý khi làm từng bước. Với thay đổi đang trộn trong working tree, cần xem `git diff` và chọn hunk/path để mỗi commit đủ dependency; không chỉ dựa vào tên thư mục rồi vô tình bỏ thiếu migration, DTO hoặc test support.

Nếu gộp một commit, tên gợi ý là:

```text
feat(SCRUM-22): thanh toán VNPay và trừ tồn, phát hành vé trong một transaction
```

### 21.3. CI hiện tại được kích hoạt khi nào?

File [.github/workflows/ci.yml](../.github/workflows/ci.yml) đã có job backend chạy `mvn -B -ntp clean verify`. Các test payment có merchant test riêng nên workflow không cần secret VNPay thật để chạy bộ test này.

Workflow hiện chỉ nhận push lên `main`/`develop`, hoặc Pull Request hướng vào `main`/`develop`. Vì vậy:

- Sau khi SCRUM-21 đã vào develop: PR SCRUM-22 vào develop sẽ phù hợp bộ lọc CI.
- Nếu review PR SCRUM-22 vào nhánh SCRUM-21 trước: diff sẽ gọn, nhưng bộ lọc CI hiện tại chưa bao gồm nhánh đích đó. Có thể chạy local trong thời gian chờ; nếu muốn CI cho dạng PR này thì nhóm cần bổ sung nhánh đích vào filter.

Phân biệt “đã chạy clean verify local” với “GitHub Actions đã chạy trên commit này”. Cần commit/push và sự kiện phù hợp với filter thì workflow trên GitHub mới chạy. Cách lọc nhánh được mô tả trong [GitHub Actions workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax).

## Bước 22 — Tự đánh giá đã hiểu và đã làm xong chưa

Trả lời được các câu sau trước khi review:

1. Vì sao frontend không được quyết định số tiền hoặc trạng thái PAID?
2. Nếu Return tới trước IPN, UI phải hiển thị gì?
3. Vì sao kiểm tra HMAC rồi vẫn phải so sánh amount trong database?
4. Ba mã orderCode, paymentRequestRef và paymentRef khác nhau ra sao?
5. Method nào mở transaction; `generateTickets` tham gia bằng cách nào?
6. Vì sao không đặt `@Async` lên bước tạo bản ghi Ticket?
7. Vì sao Redis lock phải bao ngoài lời gọi transaction proxy?
8. Nếu hai callback cùng thanh toán một đơn, request thứ hai quan sát trạng thái ở đâu?
9. Vì sao `flush()` không đồng nghĩa commit?
10. Nếu lỗi tại commit, catch trong thân method apply có chắc bắt được không?
11. Nếu ngân hàng báo thu tiền sau khi chỗ đã hết hạn, bạn lưu thông tin đó ở đâu?
12. Test nào chứng minh một Ticket đã INSERT vẫn bị rollback khi vé sau lỗi?

Bảng nghiệm thu để bạn tự đánh dấu:

- [ ] Migration và JPA mapping khớp, không sửa lịch sử V1–V3.
- [ ] Checkout xác thực chủ đơn, dùng giá snapshot và không gia hạn hold.
- [ ] HMAC có test vector độc lập, callback bị sửa field không qua được.
- [ ] Chỉ IPN xác thực được mới đi vào transaction thanh toán.
- [ ] Có `@Lock(PESSIMISTIC_WRITE)` trên TicketType và khóa Order khi xác nhận.
- [ ] Kiểm tra deadline sau khi đã lấy đủ khóa database.
- [ ] PAID, tồn kho và Ticket cùng commit hoặc rollback.
- [ ] Callback lặp không trừ tồn/phát hành thêm vé.
- [ ] Lỗi giữa chừng, checked exception và lỗi tại commit đều có test.
- [ ] Callback đến muộn có bản ghi đối soát, không lấy chỗ giữ của người khác.
- [ ] Worker chỉ đọc Ticket đã commit rồi sinh PDF/email.
- [ ] `clean verify` đạt; hiểu rõ kết quả local và kết quả GitHub Actions.
- [ ] Đã thử kết nối merchant/IPN thật nếu mục tiêu nghiệm thu bao gồm hệ thống VNPay bên ngoài.

## Phụ lục — Danh mục file để đối chiếu khi tự code

Từ đầu đến cuối, bạn sẽ thêm hoặc sửa các nhóm file sau:

| Nhóm | File |
| --- | --- |
| Database | `V4__vnpay_payment_metadata.sql`; `entity/Order.java`; `entity/enums/PaymentStatus.java` |
| Repository | `OrderRepository.java`; `OrderItemRepository.java`; `TicketTypeRepository.java` |
| Cấu hình | `config/VnpayProperties.java`; `application.yaml`; `.env.example` |
| DTO | `CreatePaymentRequest.java`; `CheckoutResponse.java`; `PaymentStatusResponse.java`; `VnpayIpnResponse.java` |
| Lỗi | `exception/PaymentException.java`; `GlobalExceptionHandler.java` |
| Gateway | `service/payment/VnpayChecksum.java`; `VnpayGateway.java`; `VerifiedVnpayNotification.java` |
| Service | `VnpayCheckoutService.java`; `VnpayNotificationService.java`; `PaymentTransactionService.java` |
| API và phân quyền | `controller/PaymentController.java`; `security/SecurityConfig.java` |
| Phát hành tài liệu | `service/TicketsService.java`; `event/TicketIssuanceListener.java` |
| Kiểm thử | `support/PaymentTestSupport.java`; `DatabaseTestSupport.java`; 5 file test payment/checksum ở Bước 18 |
| Công cụ và hướng dẫn | `mvnw.cmd`; `docs/SCRUM-22.md`; `docs/SCRUM-22.http`; tài liệu này |

Khi cần xem một phần đã triển khai chính xác, mở file được link trong bước tương ứng. Khi tự code lại, hoàn tất từng chặng, chạy nhóm test tương ứng và giải thích được kết quả trước khi chuyển sang chặng sau.
