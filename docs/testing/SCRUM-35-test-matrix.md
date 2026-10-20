# SCRUM-35 — Test Matrix: Tranh mua dong thoi, toan ven QR va PDF ve

- **Scrum:** SCRUM-35 — Integration test cho luong dat ve dong thoi + QR/PDF ve dien tu
- **Nhanh:** `feature/SCRUM-35-concurrent-booking-qr-test-cases`
- **Ngay chay:** 2026-10-20
- **Ket qua tong hop:** 20/20 test SCRUM-35 PASS, 57/57 test toan bo module backend PASS
- **Lenh chay:** `cd ezticket-backend && ./mvnw test` (Windows: `.\mvnw.cmd test`)

## 1. Moi truong kiem thu

| Thanh phan | Gia tri |
|---|---|
| JDK | Eclipse Temurin 21.0.12.1 |
| Spring Boot | 3.3.5 |
| Postgres | Embedded PostgreSQL 14.22.0 (zonky `embedded-postgres` 2.2.2) |
| Redis | Embedded Redis 5.0.14.1 (`com.github.codemonstur:embedded-redis` 1.4.3) |
| HTTP client | `TestRestTemplate` + JWT that (Security filter chain day du) |
| PDF/QR doc lai | Apache PDFBox 2.0.31 + ZXing 3.5.3 |
| Secret QR test | `test-secret-123` (`ticket.qr.secret`) |
| Cau hinh | `src/test/resources/application-test.yaml` |
| Lop ha tang | `src/test/java/.../support/IntegrationTestSupport.java` |

**Vi sao khong dung Testcontainers:** tai lieu SAD va mot so scrum truoc gia dinh co
Docker/Testcontainers, nhung may chay test hien tai **khong co WSL2** nen Docker
Desktop khong khoi dong duoc engine Linux. Vi vay SCRUM-35 dung Postgres + Redis
nhung (embedded) de test van la **integration test that** (DB that, Redis that, HTTP
that). Khi CI co Docker chi can thay phan khoi tao trong `IntegrationTestSupport`,
khong phai sua test.

Moi test bat dau bang `TRUNCATE ... RESTART IDENTITY CASCADE` + `FLUSHALL` Redis nen
cac test doc lap voi nhau.

## 2. Bang Test Matrix

> Cot "Ket qua thuc te" ghi nhan ket qua lan chay that trong log
> `target/surefire-reports/*.txt` ngay 2026-10-20.

| Mã TC | Mô tả | Điều kiện tiên quyết | Bước thực hiện | Kết quả mong đợi | Kết quả thực tế | Pass/Fail | Ghi chú |
|---|---|---|---|---|---|---|---|
| TC-A01 | 30 người cùng mua vé cuối cùng | Sự kiện `OPEN`, hạng vé `VIP` còn đúng 1 vé, 30 user có JWT | 1) Gửi đồng thời 30 request `POST /api/v1/bookings/hold` (mỗi người 1 vé) bằng `CountDownLatch` 2) Đếm mã HTTP 3) Đọc `errorCode` 4) Tính tồn kho khả dụng | Đúng 1 request `201`, 29 request `409` với `errorCode = TICKET_SOLD_OUT`; tồn khả dụng = 0; `sold_quantity` vẫn 0; chỉ 1 đơn được tạo | 1×201, 29×409 `TICKET_SOLD_OUT`; khả dụng 0; `sold_quantity` = 0; 1 đơn trong `orders` | **Pass** | Chạy 18.4s cho cả lớp; không có request nào trả 500 |
| TC-A02 | Số người mua lớn hơn số vé (N > K) | Hạng vé `Standard` còn 5 vé, 30 user | Gửi đồng thời 30 request giữ chỗ 1 vé; kiểm tra số thành công và ràng buộc `0 ≤ sold ≤ total` | Đúng 5 request `201`, 25 request `409`; khả dụng = 0; không bản ghi nào vi phạm ràng buộc tồn kho | 5×201, 25×409; khả dụng 0; `0` bản ghi vi phạm `sold_quantity` | **Pass** | Ràng buộc `chk_ticket_types_sold_qty` của V1 là chốt chặn cuối ở tầng DB |
| TC-A03 | Một người bấm đặt 2 lần đồng thời | Vé cuối cùng, 1 user, 2 request song song | Gửi 2 request `hold` đồng thời cùng JWT; đếm đơn trong DB | Đúng 1 request `201`, 1 request `409`; chỉ 1 đơn của user; khả dụng = 0 | 1×201, 1×409 `TICKET_SOLD_OUT`; 1 đơn; khả dụng 0 | **Pass** | Chống double-submit ở tầng nghiệp vụ (khóa Redis theo `ticket_type`) |
| TC-A04 | Nhiều đơn thanh toán đồng thời | 5 vé, 5 user đã giữ chỗ thành công | Gửi đồng thời 5 request `POST /api/v1/orders/{id}/payment` | Cả 5 request `200`; `sold_quantity` = 5; khả dụng = 0 | 5×200; `sold_quantity` = 5; khả dụng 0 | **Pass** | Khóa bi quan `SELECT ... FOR UPDATE` trên `ticket_types` |
| TC-A05 | Bấm thanh toán 1 đơn 10 lần đồng thời | 1 đơn `HOLDING` còn hạn | Gửi đồng thời 10 request `payment` cho cùng `orderId` | Đúng 1 request `200`; 9 request `400/409` có `errorCode`; `sold_quantity` = 1; chỉ 1 đơn `PAID` | 1×200; 9×400 `INVALID_ORDER_STATUS`; `sold_quantity` = 1; 1 đơn `PAID` | **Pass** | Idempotent theo trạng thái đơn + khóa dòng `orders` |
| TC-B01 | Hủy đơn giữ chỗ phải hoàn kho | 1 vé, user A đang giữ | A gọi `POST /orders/{id}/cancel`; sau đó B gọi `hold` | `200` + `status = CANCELLED`; khả dụng trở lại 1; B giữ được vé | `200 CANCELLED`; khả dụng 1; B nhận `201` | **Pass** | Hoàn kho chạy `afterCompletion` sau khi commit |
| TC-B02 | Đơn `HOLDING` quá hạn | 1 vé, 1 đơn `HOLDING` | Đẩy `hold_expires_at` về quá khứ, gọi `OrderExpiryService.expireOverdue(now)`; user khác `hold` | Đơn chuyển `EXPIRED`; khả dụng trở lại 1; user khác giữ được | `EXPIRED`; khả dụng 1; user khác nhận `201` | **Pass** | Job quét thật (`@Scheduled`) được tắt trong test, gọi service trực tiếp để tất định |
| TC-B03 | Thanh toán đơn quá hạn | 1 đơn `HOLDING` đã quá hạn | Gọi `payment`; sau đó chạy job hết hạn | `400 HOLD_EXPIRED`; không trừ kho; sau job thì hoàn kho | `400 HOLD_EXPIRED`; `sold` = 0; sau job khả dụng = 2 | **Pass** | Request thanh toán **không** tự hoàn kho — chờ job (≤ 30s). Xem ghi chú GH-02 |
| TC-B04 | Không cho hủy đơn đã thanh toán | 1 đơn đã `PAID` | Gọi `POST /orders/{id}/cancel` | `400 INVALID_ORDER_STATUS`; đơn vẫn `PAID` | `400 INVALID_ORDER_STATUS`; đơn vẫn `PAID` | **Pass** | Theo API Spec 8.5 (cần quy trình hoàn tiền riêng) |
| TC-B05 | Người khác không được xem/hủy đơn | 1 đơn của A, user B đăng nhập | B gọi `GET /orders/{id}` và `POST /orders/{id}/cancel` | Cả hai `403 FORBIDDEN`; đơn vẫn `HOLDING` | Cả hai `403 FORBIDDEN`; đơn vẫn `HOLDING` | **Pass** | BR-17 |
| TC-B06 | Admin xem được đơn của người khác | 1 đơn của user, 1 tài khoản `ADMIN` | Admin gọi `GET /orders/{id}` | `200` + đúng `orderId` | `200` + đúng `orderId` | **Pass** | Phân quyền theo `ROLE_ADMIN` |
| TC-C01 | Chữ ký QR khớp HMAC-SHA256 | 1 đơn đã thanh toán, worker đã sinh vé | Tính lại `Base64URL(HMAC-SHA256(payload, secret))` độc lập; so với `qr_signature` trong DB; gọi `POST /tickets/verify` | Chữ ký DB = chữ ký tính lại; QR có 4 phần `code.eventId.epochSec.signature`; verify `200`, `valid = true` | Khớp hoàn toàn; `200`; `valid = true` | **Pass** | Test tự cài HMAC, không gọi lại code production |
| TC-C02 | Sửa payload QR | Vé hợp lệ | Đổi `eventId` trong payload, giữ nguyên chữ ký; gọi `verify` | `400 INVALID_SIGNATURE` | `400 INVALID_SIGNATURE` | **Pass** | |
| TC-C03 | Sửa chữ ký QR | Vé hợp lệ | Đổi ký tự cuối của chữ ký; gọi `verify` | `400 INVALID_SIGNATURE` | `400 INVALID_SIGNATURE` | **Pass** | So sánh bằng `MessageDigest.isEqual` (chống timing attack) |
| TC-C04 | Quét lại vé đã sử dụng | Vé `VALID` | `check-in` lần 1; `check-in` lần 2; `verify` lại | Lần 1 `200 USED`; lần 2 `409 ALREADY_USED`; verify `409 ALREADY_USED`; trạng thái vẫn `USED` | Đúng như mong đợi; `checked_in_at` có giá trị | **Pass** | Check-in là `UPDATE ... WHERE status='VALID'` nguyên tử |
| TC-C05 | Vé đúng chữ ký nhưng sai sự kiện | Vé của sự kiện A | Gọi `verify` với `eventId` của sự kiện khác | `400 WRONG_EVENT` | `400 WRONG_EVENT` | **Pass** | |
| TC-C06 | Danh sách vé của tôi (hồi quy BUG-02) | 1 user có 1 vé đã phát hành, 1 user khác | `GET /tickets/my` (không tham số), `?upcoming=true`, rồi gọi bằng JWT người khác | Cả 2 lần `200`; `totalElements = 1`; đúng `code`; người khác thấy `0` vé | `200`; `totalElements = 1`; `200` với `upcoming=true`; người khác `0` | **Pass** | Trước khi sửa: `500` (SQL 42P18) rồi bị `/error` trả `403`. Xem BUG-02 |
| TC-D01 | PDF chứa đúng thông tin trong DB | Vé đã có PDF | Sinh/đọc PDF, dùng PDFBox trích text | PDF bắt đầu `%PDF`; text chứa mã vé, tên người giữ, tên sự kiện, hạng vé | Khớp toàn bộ 4 trường | **Pass** | |
| TC-D02 | QR nhúng trong PDF khớp DB | Vé đã có PDF | Render trang PDF 300 DPI, giải mã QR bằng ZXing | Chuỗi giải mã = `qr_payload + "." + qr_signature` trong DB; chữ ký khớp HMAC tính lại | Khớp tuyệt đối | **Pass** | |
| TC-D03 | Mỗi vé có QR riêng | Đơn 2 vé | So sánh payload/chữ ký của 2 vé | 2 payload khác nhau, 2 chữ ký khác nhau | 2/2 khác nhau | **Pass** | `ticketCode` là UUID v4 nên payload luôn khác |

## 3. Tong hop ket qua chay that

```
huce.fit...booking.ConcurrentBookingTest       Tests run: 5, Failures: 0, Errors: 0
huce.fit...booking.OrderLifecycleTest          Tests run: 6, Failures: 0, Errors: 0
huce.fit...ticket.TicketQrIntegrityTest        Tests run: 6, Failures: 0, Errors: 0
huce.fit...ticket.TicketPdfIntegrityTest       Tests run: 3, Failures: 0, Errors: 0
-------------------------------------------------------------
SCRUM-35 moi                                20 test, 0 fail
Toan bo module backend                      57 test, 0 fail
BUILD SUCCESS (39.9s)
```

**Ghi chu ve do on dinh cua ha tang test:** lan chay dau tien cua bo test phat hien
`TRUNCATE` bi deadlock voi thread `@Async` sinh ve/PDF cua test truoc do. Da sua
trong `IntegrationTestSupport`: `@AfterEach` doi `ticketTaskExecutor` ve 0 thread
dang chay (toi da 30s) va `TRUNCATE` duoc retry 3 lan. Sau khi sua, 57/57 test PASS
on dinh qua 2 lan chay lien tiep.

## 4. Bug / van de phat hien (bao cao trung thuc)

| Ma | Muc do | Mo ta | Anh huong | Trang thai |
|---|---|---|---|---|
| BUG-01 | Cao | `OrderMailServiceImpl` chay trong `@Async` + `AFTER_COMMIT` nhung doc `order.getUser().getFullName()/getEmail()` tren entity da detached, gay `LazyInitializationException`. Listener bat exception va chi log WARN, nen **email xac nhan kem PDF khong bao gio duoc gui** trong luong that. | SCRUM-28 (gui mail) khong dat AC tren thuc te | **Chua sua** — ngoai pham vi SCRUM-35; de xuat sua bang `JOIN FETCH` trong `OrderRepository.findById` hoac nap `user` truoc khi giao cho thread async |
| BUG-02 | Cao | `GET /api/v1/tickets/my` tra `500` voi moi request khong truyen tham so loc: JPQL `(:upcomingAfter IS NULL OR e.startTime > :upcomingAfter)` truyen `LocalDateTime` null nen PostgreSQL bao `could not determine data type of parameter $4` (SQLState 42P18). Spring dispatch sang `/error`, bi `anyRequest().authenticated()` chan nen client chi nhan `403` rong. | Toan bo man "Ve cua toi" (US-KH-06 AC-01) khong dung duoc | **Da sua trong SCRUM-35** — thay tham so null bang moc `1970-01-01` (`TicketsService.listMine`) va doi ten tham so thanh `:after` (`TicketRepository.searchMine`); co test hoi quy TC-C06 |
| GH-01 | Trung binh | `PaymentResponse.tickets` luon rong vi ve duoc sinh `AFTER_COMMIT` + `@Async`, trong khi API Spec 8.4 mong doi tra ve `tickets:[{code, qrUrl}]` ngay trong response thanh toan | Frontend phai goi them `GET /tickets/my` | Ghi nhan — can thong nhat lai contract voi SCRUM-13 |
| GH-02 | Thap | Khi khach bam thanh toan tren don da qua han, he thong tra `400 HOLD_EXPIRED` nhung khong hoan kho ngay; kho chi duoc giai phong o lan quet ke tiep (toi da 30s) | Ton kho bi giu them ≤ 30s | Ghi nhan — hanh vi hien tai duoc test TC-B03 xac nhan |
| GH-03 | Thap | API Spec 8.1/8.4/8.5 chi neu ma HTTP (400/409) chu **khong dat ten `errorCode`**. Module dung bo ma rieng: `TICKET_SOLD_OUT`, `TICKET_BUSY`, `HOLD_EXPIRED`, `INVALID_ORDER_STATUS`, `UNSUPPORTED_PAYMENT_METHOD`, `FORBIDDEN`... | Can bo sung bang ma loi vao tai lieu API | Ghi nhan — da dung on dinh trong test |

## 5. Khac biet tai lieu vs. code (de xuat chot lai)

1. **Trang thai su kien:** Data Dictionary/SAD dung `DRAFT/OPEN/CLOSED/ENDED`, API Spec dung `ON_SALE`. Code va DB dang dung bo DD; test bam theo `OPEN`.
2. **Format QR:** tai lieu co 4 bien the; code chot `ticketCode.eventId.epochSec.signature` (4 phan) va da duoc test khoa lai o TC-C01.
3. **Khoa Redisson TTL:** DD/API ghi 600s, SAD §5.5 ghi 5s. Code dung `lock-lease-seconds = 15` (co the cau hinh) de tranh khoa mo coi khi tien trinh chet, trong khi `hold-ttl-seconds = 600` giu dung BR-01.
4. **Testcontainers:** tai lieu gia dinh co Docker; repo va may test hien tai khong co. Da thay bang embedded Postgres/Redis, giu nguyen gia tri kiem thu.
5. **Ma ve:** API Spec vi du `EZT-8f3a2c1e`, code dung UUID v4 (theo Data Dictionary). Test khong phu thuoc dinh dang ma, chi yeu cau duy nhat.

## 6. Cach chay lai

```bash
cd ezticket-backend
./mvnw test                                   # tat ca
./mvnw test -Dtest=ConcurrentBookingTest      # chi nhom A
./mvnw test -Dtest=TicketQrIntegrityTest      # chi nhom C
```

Khong can Docker, khong can Postgres/Redis cai san. Lan chay dau tien se tai
binary Postgres/Redis tu Maven Central (khoang 200 MB) va cache lai.
