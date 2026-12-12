# EzTicket – 8 Sequence Diagrams (PlantUML) - Đã đối soát 100% mã nguồn

> Dán từng khối `@startuml … @enduml` vào **[PlantText.com](https://www.planttext.com)** hoặc draw.io (Insert -> Advanced -> PlantUML).
> - Style chuẩn theo các sơ đồ gốc: `skinparam responseMessageBelowArrow true`, stereotype `actor / boundary / control / database`.
> - Đánh số thứ tự phân cấp rõ ràng: `1:`, `1.1:`, `1.1.1:`, `1.1.2a:`, `1.1.2b:`.
> - Giữ đúng **5 – 6 cột lifeline** mỗi sơ đồ, không bị rối, các utility nội bộ (BCrypt, HMAC, Cloudinary) thể hiện qua self-call.

---

## SD1 – Đăng ký tài khoản

```plantuml
@startuml
skinparam responseMessageBelowArrow true

actor "Người dùng" as User
boundary "View : RegisterPage" as View
control "AuthController" as AC
control "AuthService" as AS
database "PostgreSQL" as DB

User -> View : Nhập họ tên, email, mật khẩu
View -> AC : 1: POST /api/auth/register\n{fullName, email, password, phone}
AC -> AS : 1.1: register(registerRequest)
AS -> DB : 1.1.1: existsByEmail(normalizedEmail)
DB --> AS : 1.1.1: false / true

alt 1.1.2a: Email đã tồn tại
    AS --> AC : throw 409 CONFLICT\n"EMAIL_EXISTS"
    AC --> View : 409 Conflict\n"Email đã được sử dụng"
    View --> User : ❌ Thông báo email đã tồn tại
else 1.1.2b: Email hợp lệ
    AS -> AS : 1.1.3: passwordEncoder.encode(password)
    AS -> DB : 1.1.4: save(user{role=USER, status=ACTIVE})
    DB --> AS : 1.1.4: User saved
    AS --> AC : 1.1.5: void (thành công)
    AC --> View : 201 Created\n"Đăng ký tài khoản thành công"
    View --> User : ✅ Đăng ký thành công → Chuyển sang Đăng nhập
end
@enduml
```

---

## SD2 – Đăng nhập & cấp JWT

```plantuml
@startuml
skinparam responseMessageBelowArrow true

actor "Người dùng" as User
boundary "View : LoginPage" as View
control "AuthController" as AC
control "AuthService" as AS
database "PostgreSQL" as DB

User -> View : Nhập email, mật khẩu
View -> AC : 1: POST /api/auth/login\n{email, password}
AC -> AS : 1.1: login(loginRequest)
AS -> DB : 1.1.1: findByEmail(normalizedEmail)
DB --> AS : 1.1.1: User | null

alt 1.1.2a: Không tìm thấy email hoặc sai mật khẩu
    AS --> AC : throw 401 UNAUTHORIZED\n"INVALID_CREDENTIALS"
    AC --> View : 401 Unauthorized\n"Email hoặc mật khẩu không chính xác"
    View --> User : ❌ Sai thông tin đăng nhập
else 1.1.2b: Tài khoản bị khoá
    AS --> AC : throw 403 FORBIDDEN\n"ACCOUNT_LOCKED"
    AC --> View : 403 Forbidden\n"Tài khoản của bạn hiện đang bị khóa"
    View --> User : ❌ Tài khoản bị khoá
else 1.1.2c: Đăng nhập thành công
    AS -> AS : 1.1.3: jwtUtils.generateAccessToken(user)\njwtUtils.generateRefreshToken(user)
    AS --> AC : 1.1.4: ResponseEntity<AuthResponse>\n(body=AuthResponse, header=Set-Cookie)
    AC --> View : 200 OK + Set-Cookie: refreshToken\n(HttpOnly, SameSite=Strict, Path=/api/auth/refresh)
    View --> User : ✅ Đăng nhập thành công (Lưu AccessToken vào bộ nhớ)
end
@enduml
```

---

## SD3 – Tìm kiếm & xem chi tiết sự kiện

```plantuml
@startuml
skinparam responseMessageBelowArrow true

actor "Người dùng" as User
boundary "View : EventListPage" as View
control "EventsController" as EC
control "EventsService" as ES
control "InventoryQueryService" as IQS
database "PostgreSQL" as DB

User -> View : Truy cập trang sự kiện / Lọc theo từ khóa, thể loại
View -> EC : 1: GET /api/events?page=0&size=100
EC -> ES : 1.1: listPublicEvents(page, size)
ES -> IQS : 1.1.1: listEvents(page, size)
IQS -> DB : 1.1.2: SELECT events + showings\n+ ticket_types + held_quantity\n(MVCC snapshot, 1 raw SQL query)
DB --> IQS : 1.1.2: Raw rows
IQS --> ES : 1.1.3: List<PublicEventResponse>
ES --> EC : 1.1.4: List<PublicEventResponse>
EC --> View : 200 OK (Danh sách sự kiện mở bán)
View -> View : Lọc / Tìm kiếm cục bộ (Client-side search)
View --> User : Hiển thị danh sách sự kiện

User -> View : Bấm chọn 1 sự kiện xem chi tiết
View -> EC : 2: GET /api/events/by-slug/{slug}
EC -> ES : 2.1: getBySlug(slug)
ES -> IQS : 2.1.1: eventBySlug(slug)
IQS -> DB : 2.1.2: SELECT event + showings\n+ ticket_types + held_quantity (MVCC)
DB --> IQS : 2.1.2: Single Event Row
IQS --> ES : 2.1.3: PublicEventResponse
ES --> EC : 2.1.4: PublicEventResponse
EC --> View : 200 OK (Chi tiết sự kiện, suất diễn, giá vé khả dụng)
View --> User : Hiển thị trang chi tiết & bảng giá vé
@enduml
```

---

## SD4 – Đặt vé giữ chỗ (Hold Ticket)

```plantuml
@startuml
skinparam responseMessageBelowArrow true

actor "Người dùng" as User
boundary "View : BookingPage" as View
control "OrdersController" as OC
control "OrdersService" as OS
control "BookingService" as BS
database "PostgreSQL" as DB

User -> View : Chọn số lượng vé từng hạng → Nhấn "Tiếp tục"
View -> OC : 1: POST /api/orders/hold\n{items: [{ticketTypeId, quantity}]}
OC -> OS : 1.1: createHoldOrder(email, req)
OS -> BS : 1.1.1: hold(email, req)
BS -> BS : 1.1.2: Sắp xếp ticketTypeIds tăng dần (chống deadlock)
BS -> BS : 1.1.3: TicketInventoryLock.withLocks()\n(Redisson lock: "lock:ticket_type:{id}")

alt 1.1.4a: Không lấy được khóa phân tán (Redisson timeout)
    BS --> OS : throw 409 CONFLICT\n"TICKET_BUSY"
    OS --> OC : BookingException.busy()
    OC --> View : 409 Conflict "Vé đang được giao dịch khác xử lý"
    View --> User : ❌ Vé đang bận, vui lòng thử lại
else 1.1.4b: Lấy khóa thành công (@Transactional timeout=15s)
    BS -> DB : 1.1.5: SELECT ticket_types FOR UPDATE NOWAIT
    DB --> BS : 1.1.5: TicketTypes (kiểm tra tồn kho khả dụng)

    alt 1.1.6a: Số vé còn lại không đủ đáp ứng
        BS --> OS : throw 409 CONFLICT\n"TICKET_SOLD_OUT"
        OC --> View : 409 Conflict "Số lượng vé khả dụng không đủ"
        View --> User : ❌ Vé đã hết hoặc không đủ số lượng
    else 1.1.6b: Đủ vé giữ chỗ
        BS -> DB : 1.1.7: INSERT orders\n(status=HOLDING, hold_expires_at=now+600s)
        BS -> DB : 1.1.8: INSERT order_items (chi tiết hạng vé, số lượng, giá)
        DB --> BS : 1.1.8: Order đã lưu
        BS -> BS : 1.1.9: reservations.create() (Ghi Redis marker giữ chỗ 10p)
        BS -> BS : 1.1.10: publishEvent(InventoryChangedEvent)\n→ Broadcast WebSocket STOMP
        BS --> OS : 1.1.11: HoldTicketResponse {orderId, expiresAt, ...}
        OS --> OC : HoldTicketResponse
        OC --> View : 201 Created {orderId, orderCode, expiresAt}
        View --> User : ✅ Giữ chỗ thành công (Bắt đầu đếm ngược 10:00)
    end
end
@enduml
```

---

## SD5 – Thanh toán & phát hành vé (Checkout)

```plantuml
@startuml
skinparam responseMessageBelowArrow true

actor "Người dùng" as User
boundary "View : PaymentPage" as View
control "PaymentsController" as PC
control "PaymentsService" as PS
control "PaymentTransactionService" as PTS
database "PostgreSQL" as DB

User -> View : Chọn phương thức & nhấn "Xác nhận thanh toán"
View -> PC : 1: POST /api/payments/orders/{id}/checkout?method=VIETQR
PC -> PS : 1.1: confirmCheckout(orderId, email, isAdmin, method, details)
PS -> PS : 1.1.1: items.findTicketTypeIdsByOrderId(orderId)\nTicketInventoryLock.withLocks(ids)

alt 1.1.2a: Đơn hết hạn giữ chỗ / không ở trạng thái HOLDING
    PS --> PC : throw 409 CONFLICT\n"ORDER_NOT_HOLDING" / "HOLD_EXPIRED"
    PC --> View : 409 Conflict
    View --> User : ❌ Phiên giữ chỗ đã hết hạn
else 1.1.2b: Thanh toán hợp lệ (@Transactional timeout=15s)
    PS -> PTS : 1.1.3: confirmMock(orderId, ids, email, isAdmin, method)
    PTS -> DB : 1.1.4: SELECT ticket_types FOR UPDATE\nSELECT order FOR UPDATE
    PTS -> DB : 1.1.5: UPDATE ticket_types SET sold_quantity += qty
    PTS -> DB : 1.1.6: UPDATE orders SET status='PAID',\npayment_status='SUCCEEDED', paid_at=now
    PTS -> PTS : 1.1.7: ticketsService.generateTickets(orderId)\n(UUID v4 ticketCode + HMAC-SHA256 QR)
    PTS -> DB : 1.1.8: INSERT tickets (status='VALID')
    DB --> PTS : 1.1.8: Tickets saved
    PTS -> PTS : 1.1.9: afterCommit [@Async]:\n- reservations.remove(orderId)\n- publishEvent(OrderPaidEvent) → Sinh PDF & gửi Email vé\n- Broadcast STOMP cập nhật kho
    PTS --> PS : 1.1.10: PaymentStatusResponse {orderId, status=PAID}
    PS --> PC : PaymentStatusResponse
    PC --> View : 200 OK "Thanh toán thành công"
    View --> User : ✅ Đặt vé thành công! (Vé điện tử gửi về email)
end
@enduml
```

---

## SD6 – Soát vé & Check-in tại cổng (Admin / Staff)

```plantuml
@startuml
skinparam responseMessageBelowArrow true

actor "Nhân viên soát vé\n(ADMIN)" as Staff
boundary "View : ScannerApp" as View
control "TicketsController" as TC
control "TicketsService" as TS
database "PostgreSQL" as DB

Staff -> View : Quét mã QR trên vé của khách
View -> TC : 1: POST /api/tickets/verify\n{qrContent, eventId, showingId}\n@PreAuthorize("hasRole('ADMIN')")
TC -> TS : 1.1: verify(qrContent, eventId, showingId)
TS -> TS : 1.1.1: qrPayloadCodec.verify(qrContent)\n(Kiểm tra chữ ký HMAC-SHA256)

alt 1.1.2a: Chữ ký QR giả mạo / không hợp lệ
    TS --> TC : throw 400 BAD_REQUEST\n"INVALID_SIGNATURE"
    TC --> View : 400 Bad Request
    View --> Staff : ❌ VÉ KHÔNG HỢP LỆ (Sai chữ ký)
else 1.1.2b: Chữ ký QR hợp lệ
    TS -> DB : 1.1.3: findDetailByTicketCode(ticketCode)
    DB --> TS : 1.1.3: Ticket (eager fetch event, showing, type)
    TS -> TS : 1.1.4: assertShowing(showingId)\nassertUsable(ticket)

    alt 1.1.5a: Sai suất diễn / Vé đã hết hạn / Vé bị hủy
        TS --> TC : throw 400/409\n"WRONG_SHOWING" / "EXPIRED" / "CANCELLED"
        TC --> View : 400/409 Bad Request/Conflict
        View --> Staff : ❌ VÉ KHÔNG HỢP LỆ (Sai suất hoặc hết hạn)
    else 1.1.5b: Vé hoàn toàn hợp lệ
        TS --> TC : 1.1.6: VerifyResponse {valid=true, code, buyer, ticketType}
        TC --> View : 200 OK (HỢP LỆ)
        View --> Staff : ✅ VÉ HỢP LỆ (Hiển thị tên khách & hạng vé)

        Staff -> View : Bấm nút "Xác nhận Check-in"
        View -> TC : 2: POST /api/tickets/{code}/check-in\n{showingId, gate}\n@PreAuthorize("hasRole('ADMIN')")
        TC -> TS : 2.1: checkIn(code, showingId, gate, staffEmail)
        TS -> DB : 2.1.1: UPDATE tickets SET status='USED',\nchecked_in_at=now, gate=?, staff_id=?\nWHERE ticket_code=? AND showing_id=? AND status='VALID'
        DB --> TS : 2.1.1: rowsAffected (số dòng cập nhật)

        alt 2.1.2a: rowsAffected = 0 (Vé đã bị check-in trước đó)
            TS --> TC : throw 409 CONFLICT\n"ALREADY_USED" (kèm thời gian đã quét)
            TC --> View : 409 Conflict
            View --> Staff : ⚠️ CẢNH BÁO: VÉ ĐÃ SỬ DỤNG LÚC [HH:mm:ss]
        else 2.1.2b: rowsAffected = 1 (Thành công)
            TS --> TC : 2.1.3: CheckInResponse {code, status='USED', checkInAt}
            TC --> View : 200 OK (HỢP LỆ)
            View --> Staff : ✅ CHECK-IN THÀNH CÔNG → Mời khách vào
        end
    end
end
@enduml
```

---

## SD7 – Quản lý sự kiện & cấu hình hạng vé (Admin)

```plantuml
@startuml
skinparam responseMessageBelowArrow true

actor "Admin" as Admin
boundary "View : AdminEventForm" as View
control "EventsController" as EC
control "EventsService" as ES
database "PostgreSQL" as DB

Admin -> View : Chọn file ảnh banner sự kiện
View -> EC : 1: POST /api/admin/events/banner\n(MultipartFile file, folder)\n@PreAuthorize("hasRole('ADMIN')")
EC -> ES : 1.1: uploadBanner(file, folder)
ES -> ES : 1.1.1: SHA-256 hash dedup → Upload Cloudinary
ES --> EC : 1.1.2: BannerUploadDto {url, reused}
EC --> View : 200 OK {bannerUrl}
View --> Admin : Hiển thị preview banner đã tải lên

Admin -> View : Điền thông tin sự kiện & thêm các hạng vé → Bấm "Tạo sự kiện"
View -> EC : 2: POST /api/admin/events\n{EventReq: title, startTime, endTime, ..., ticketTypes: [TierReq]}
EC -> ES : 2.1: createEvent(eventReq, creator)

ES -> DB : 2.1.1: INSERT events (status=DRAFT)
DB --> ES : 2.1.1: Event id

ES -> DB : 2.1.2: INSERT event_showings (status=OPEN, event_id)
DB --> ES : 2.1.2: Showing id

ES -> DB : 2.1.3: loop lưu ticket_types\n(name, price, totalQuantity, maxPerOrder, zone)
DB --> ES : 2.1.3: TicketTypes saved

alt 2.1.4: targetStatus != DRAFT (ví dụ OPEN)
    ES -> DB : 2.1.4: UPDATE events SET status=targetStatus
end
ES -> ES : 2.1.5: publishEvent(InventoryChangedEvent)

alt 2.1.6a: Dữ liệu không hợp lệ (thời gian kết thúc trước bắt đầu, tên trống)
    ES --> EC : throw 400 BAD_REQUEST
    EC --> View : 400 Bad Request
    View --> Admin : ❌ Thông báo lỗi tạo sự kiện
else 2.1.6b: Thành công
    ES --> EC : 2.1.7: EventDto
    EC --> View : 201 Created {eventId, slug, status}
    View --> Admin : ✅ Tạo sự kiện và cấu hình hạng vé thành công!
end
@enduml
```

---

## SD8 – Quên mật khẩu & đặt lại mật khẩu

```plantuml
@startuml
skinparam responseMessageBelowArrow true

actor "Người dùng" as User
boundary "View : ForgotPasswordPage" as View
control "AuthController" as AC
control "AuthService" as AS
database "PostgreSQL" as DB

User -> View : Nhập email tài khoản
View -> AC : 1: POST /api/auth/forgot-password\n{email}
AC -> AS : 1.1: forgotPassword(req)
AS -> DB : 1.1.1: findByEmail(normalizedEmail)
DB --> AS : 1.1.1: User | null

alt 1.1.2: User tìm thấy và status == ACTIVE
    AS -> AS : 1.1.2.1: jwtUtils.generatePasswordResetToken\n(15 phút, ràng buộc với currentPasswordHash)
    AS -> AS : 1.1.2.2: @Async mailSender.send(email có resetLink)
end
AS --> AC : 1.1.3: void (Luôn thành công để chống dò tài khoản)
AC --> View : 200 OK "Nếu email tồn tại, liên kết đặt lại mật khẩu đã được gửi"
View --> User : ✅ Vui lòng kiểm tra hộp thư email của bạn

User -> View : Mở link trong email, nhập mật khẩu mới
View -> AC : 2: POST /api/auth/reset-password\n{token, newPassword}
AC -> AS : 2.1: resetPassword(req)
AS -> AS : 2.1.1: jwtUtils.getEmailFromToken(token)
AS -> DB : 2.1.2: findByEmail(email)
DB --> AS : 2.1.2: User

AS -> AS : 2.1.3: jwtUtils.verifyPasswordResetToken(token, user.getPasswordHash())

alt 2.1.4a: Token hết hạn, sai chữ ký, hoặc mật khẩu đã bị đổi trước đó
    AS --> AC : throw 400 BAD_REQUEST\n"INVALID_RESET_TOKEN"
    AC --> View : 400 Bad Request\n"Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn"
    View --> User : ❌ Liên kết không hợp lệ hoặc đã hết hạn
else 2.1.4b: Token hợp lệ
    AS -> AS : 2.1.5: passwordEncoder.encode(newPassword)
    AS -> DB : 2.1.6: save(user{passwordHash=newHash})
    DB --> AS : 2.1.6: User saved
    AS --> AC : 2.1.7: void
    AC --> View : 200 OK "Đặt lại mật khẩu thành công"
    View --> User : ✅ Mật khẩu đã được cập nhật → Đăng nhập ngay
end
@enduml
```

---

## Tóm tắt đối soát kỹ thuật với EzTicket Backend

| STT | Sơ đồ | Điểm chốt khớp với mã nguồn |
|---|---|---|
| **SD1** | Đăng ký | `AuthService.register()` trả về `void`, ném `409 CONFLICT` với mã lỗi `"EMAIL_EXISTS"`. `AuthController` trả `201 CREATED`. |
| **SD2** | Đăng nhập | Tìm user bằng `normalizedEmail`, kiểm tra BCrypt, kiểm tra `status == ACTIVE`. Trả `Set-Cookie` `refreshToken` với thuộc tính `HttpOnly`, `SameSite=Strict`, `Path=/api/auth/refresh`. |
| **SD3** | Xem/Lọc sự kiện | `EventsController` nhận `page, size` (tìm kiếm/lọc keyword diễn ra ở Client). Gọi `InventoryQueryService` với 1 câu SQL raw MVCC gom events, showings, tiers và held_quantity. |
| **SD4** | Giữ chỗ | Sắp xếp `ticketTypeIds` tăng dần chống deadlock, khóa Redisson `lock:ticket_type:{id}`, chạy `SELECT FOR UPDATE NOWAIT`, kiểm tra tồn kho, tạo đơn `HOLDING` (10 phút), lưu Redis marker và broadcast STOMP. |
| **SD5** | Thanh toán | Chạy `@Transactional(timeout=15)`, khóa `ticketTypes` và `orders` FOR UPDATE, cập nhật `soldQuantity`, sinh mã vé UUID v4 + ký HMAC-SHA256 QR. Sau commit (`afterCommit`): xóa Redis marker, bắn `@Async OrderPaidEvent` gửi mail PDF vé. |
| **SD6** | Soát vé (Check-in) | Quyền `@PreAuthorize("hasRole('ADMIN')")`. Bước verify kiểm tra chữ ký HMAC trước khi đụng CSDL. Bước check-in dùng atomic SQL `UPDATE ... WHERE status='VALID'` để chống quét vé 2 lần đồng thời. |
| **SD7** | Quản lý sự kiện | Tải banner có hash SHA-256 tránh upload trùng Cloudinary. Tạo sự kiện lưu tuần tự: `events (DRAFT)` → `event_showings (OPEN)` → `ticket_types` → cập nhật trạng thái sự kiện lên `OPEN`. |
| **SD8** | Quên mật khẩu | Luôn trả `200 OK` ở bước yêu cầu để chống enumeration. Token reset có TTL 15 phút và bọc kèm `passwordHash` (nếu đổi mật khẩu thì token cũ tự vô hiệu). Trả về `400 BAD_REQUEST` nếu token hỏng/hết hạn. |
