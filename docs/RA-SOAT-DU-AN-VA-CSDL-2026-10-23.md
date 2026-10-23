# Rà soát EzTicket và CSDL — 23/10/2026

Kết luận tại thời điểm rà soát trước SCRUM-30: cấu trúc V6 phù hợp với chức năng bán vé theo sự kiện, ban tổ chức và nhiều suất diễn đang được triển khai. Không cần thiết kế lại toàn bộ CSDL. Khi đó hệ thống còn các lỗi nghiệp vụ được mô tả bên dưới.

**Cập nhật SCRUM-30:** 11 lỗi chức năng trong phần “Các lỗi cần sửa trước” đã được xử lý và có kiểm thử hồi quy. Kết quả mới: 153 unit test, 246 test backend tổng thể và 16 test trình duyệt đạt. Xem [SCRUM-30.md](SCRUM-30.md) để biết cách sửa, API mới và cách chạy. Những đề xuất về index/ràng buộc bổ sung, hàng đợi bền vững, phân quyền ban tổ chức và các quy tắc nghiệp vụ chưa chốt vẫn là công việc riêng. Nội dung rà soát dưới đây được giữ làm lịch sử và bằng chứng tái hiện ban đầu.

Lượt rà soát chỉ chạy kiểm tra và lập báo cáo. Không sửa mã nguồn ứng dụng hoặc migration V1–V6; không chạy migration hoặc import vào Neon. Chương trình chẩn đoán nằm trong thư mục `ezticket-backend/target/` được Git bỏ qua, dùng PostgreSQL/Redis tạm riêng, sẽ bị xóa khi `mvn clean`.

Cập nhật sau rà soát: theo yêu cầu của bạn, file SQL tổng hợp đã được xóa. Cấu trúc CSDL được quản lý bằng migration V1–V6; test schema hiện dùng Flyway trực tiếp. Kết quả đối chiếu bản tổng hợp dưới đây là bằng chứng lịch sử tại thời điểm rà soát.

## Phạm vi và bằng chứng

Đã kiểm tra các migration, file SQL tổng hợp, entity/repository, giữ vé, thanh toán, phát hành vé, email/PDF, xác thực, API công khai, WebSocket, các trang frontend, cấu hình chạy và CI. Đây là rà soát mã và thử nghiệm chức năng; không phải kiểm thử tải hay kiểm toán bảo mật độc lập.

| Kiểm tra | Kết quả |
|---|---|
| Backend: `mvnw.cmd -B -ntp clean verify`, Java 21 | **119 test đạt, 0 lỗi, 0 bỏ qua; build thành công** |
| Frontend: `npm run build` | **Đạt**, bao gồm TypeScript |
| Frontend: `npm run lint` | **0 lỗi, 84 cảnh báo** |
| Playwright trên Edge | **7/7 đạt**; API và thông điệp realtime được mô phỏng trong bộ test giao diện |
| Hibernate `ddl-auto=validate` trên CSDL mới chạy migration | **Đạt** |
| So sánh bản SQL tổng hợp với kết quả Flyway V1–V6 trước khi xóa bản tổng hợp | **Đạt**: metadata cột, constraint, index, trigger |
| Nâng cấp từ V1 có lịch sử Flyway và V1 tạo thủ công với baseline 1 | **Đạt** trong `SchemaUpgradeV6Test` |
| Dữ liệu/cấu trúc thực tế trên Neon | **Chưa kiểm chứng**: lượt này không kết nối Neon |

PostgreSQL nhúng được bộ test sử dụng là **14.22**. Các kết quả này không thay thế một lần kiểm tra trên đúng phiên bản PostgreSQL/Neon khi triển khai. Lượt Playwright trên Windows bị chờ ở bước dọn Next.js server sau khi cả 7 test đã đạt; đã kết thúc đúng server tạm cổng 3100 của lượt này, sau đó lệnh trả về mã 0. Chưa chạy GitHub Actions trong lượt này.

Log trong thư mục `%TEMP%` của máy:

- `ezticket-project-audit-backend.log`
- `ezticket-project-audit-frontend-build.log`
- `ezticket-project-audit-frontend-lint.log`
- `ezticket-project-audit-frontend-e2e.log`
- `ezticket-project-audit-probe.log`

## Các lỗi cần sửa trước

P1: nên sửa trước khi dùng luồng này với khách thật. P2: lỗi chức năng cần xử lý, có điều kiện tái hiện cụ thể. Các đánh giá dưới đây phân biệt kết quả thử nghiệm với nhận xét từ mã nguồn.

### 1. P1 — Menu soát vé mở trang mô phỏng, mã không tồn tại vẫn báo hợp lệ

- Vị trí: [admin-sidebar.tsx](../ezticket-frontend/src/components/admin-sidebar.tsx), dòng 32; [admin/scanner/page.tsx](../ezticket-frontend/src/app/admin/scanner/page.tsx), dòng 59–101.
- Menu đang dẫn tới `/admin/scanner`. Trang này dùng `sampleTickets`; nếu không tìm được mã trong danh sách mẫu thì nhánh `else` vẫn báo xác thực HMAC và check-in thành công. Không có lời gọi API ghi nhận check-in.
- Cách tái hiện theo mã: đăng nhập admin, mở mục soát vé, nhập một chuỗi không nằm trong dữ liệu mẫu. Giao diện báo thành công trong khi database không được cập nhật.
- Đây là kết luận từ mã nguồn. Trang gọi API thật là [admin/scan/page.tsx](../ezticket-frontend/src/app/admin/scan/page.tsx), nhưng menu hiện không dẫn tới trang đó.
- Hướng sửa: thống nhất một màn hình soát vé thật, chỉ báo thành công khi API check-in trả thành công; bỏ khả năng chấp nhận mã tùy ý trong luồng sử dụng thật.

### 2. P1 — Soát vé chưa kiểm tra suất diễn được chọn

- Vị trí: [TicketsService.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/TicketsService.java), dòng 112, 150, 232; DTO `VerifyTicketRequest`, `CheckInRequest`; [admin/scan/page.tsx](../ezticket-frontend/src/app/admin/scan/page.tsx), dòng 43–49.
- Verify chỉ có bộ lọc `eventId` tùy chọn; check-in không nhận suất đang soát. Trang soát vé thật cũng không chọn sự kiện/suất diễn. Hai suất cùng sự kiện đều vượt qua bước đối chiếu sự kiện.
- Đã tạo hai suất A/B và phát hành vé hợp lệ cho B. Gửi verify với sự kiện đúng và thêm `showingId` của A vẫn nhận **HTTP 200**; trường này chưa có trong DTO nên không tạo kiểm tra. Check-in tiếp tục nhận **HTTP 200**, vé của B chuyển thành **USED** dù suất B ở tương lai.
- Hướng sửa: nhân viên chọn suất diễn; backend đối chiếu `ticket.ticketType.showing.id` ở bước check-in cuối cùng. Nếu cần giới hạn giờ mở cửa thì phải chốt khoảng cho phép check-in, không tự suy ra rằng chỉ được vào sau giờ bắt đầu.
- CSDL đã có đường dẫn tới suất qua `ticket_type_id`; không bắt buộc thêm một cột `showing_id` trùng lặp vào `tickets` để sửa lỗi này.

### 3. P1 — Email xác nhận gặp `LazyInitializationException`

- Vị trí: [OrderMailServiceImpl.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/mail/OrderMailServiceImpl.java), dòng 53, 70–88; [TicketRepository.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/repository/TicketRepository.java), dòng 32.
- Hàm gửi mail không có transaction bao quanh phần lấy dữ liệu. Query vé chỉ fetch `event`, nhưng sau đó truy cập `ticketType.showing.startTime`; quan hệ này chưa được tải và session đã đóng.
- Đã dùng repository thật và một mail sender giả không kết nối SMTP: log xuất hiện **`LazyInitializationException: ... TicketType ... no Session`**, số thư gửi tới sender giả bằng **0**. Lỗi xảy ra trước bước SMTP.
- Các unit test mail hiện dùng entity/mock đã có đủ quan hệ nên không bắt được lỗi này.
- Hướng sửa: tải đầy đủ dữ liệu cần cho email hoặc tạo DTO trong một transaction đọc riêng, rồi gửi SMTP ngoài transaction đó. Thêm kiểm thử tích hợp với repository thật.

### 4. P1 — Khóa tài khoản chưa vô hiệu hóa quyền của access token đang còn hạn

- Vị trí: [JwtAuthenticationFilter.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/security/JwtAuthenticationFilter.java), dòng 31–43.
- Filter xác thực chữ ký/thời hạn token và lấy role từ token, không đọc lại trạng thái tài khoản. Đăng nhập và refresh kiểm tra khóa, nhưng các request có token đã cấp vẫn được xác thực.
- Đã cấp token admin khi tài khoản ACTIVE, đổi tài khoản thành LOCKED trong DB rồi gọi `/api/admin/dashboard`: vẫn **HTTP 200**.
- Hiệu lực khóa không tức thì, có thể kéo dài tới lúc token hết hạn; cấu hình access token hiện là 15 phút. Booking/checkout có thêm kiểm tra trạng thái riêng nên hành vi giữa các API không đồng nhất.
- Hướng sửa: thống nhất quy tắc hiệu lực khóa. Nếu cần khóa ngay, kiểm tra trạng thái/quyền hiện tại cho request hoặc dùng cơ chế thu hồi/version token phù hợp; không cần thiết kế lại bảng nghiệp vụ.

### 5. P2 — Bộ lọc trạng thái vé khác với trạng thái trả về

- Vị trí: [TicketRepository.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/repository/TicketRepository.java), dòng 46; [TicketsService.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/TicketsService.java), dòng 183–191, 251.
- Repository lọc theo `tickets.status`. Service sau đó tính lại CANCELLED khi suất bị hủy, EXPIRED khi quá giờ kết thúc. Trạng thái DB có thể vẫn là VALID.
- Đã hủy suất của một vé VALID: `?status=CANCELLED` trả **0 vé**, trong khi `?status=VALID` lại trả vé có trạng thái **CANCELLED**.
- Hướng sửa: dùng cùng một quy tắc trạng thái hiệu lực ở query lọc và DTO; bảo đảm số lượng/phân trang cũng tính theo quy tắc đó. Không lọc lại sau khi đã phân trang.

### 6. P2 — Vé miễn phí giữ được nhưng chưa có luồng hoàn tất đặt vé

- Vị trí: [BookingService.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/booking/BookingService.java); [VnpayGateway.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/VnpayGateway.java), dòng 30–33; giao diện booking.
- CSDL cho phép `price = 0`; giữ vé miễn phí đã nhận **HTTP 201**, tổng tiền **0**. Nhưng hàm chuyển số tiền sang định dạng VNPay trả **`INVALID_PAYMENT_AMOUNT`** với tổng bằng 0. Chưa có luồng xác nhận miễn phí để trừ kho và phát hành vé.
- Dữ liệu nguồn đang có **24 hạng vé giá 0**, đều mang trạng thái nguồn `book_now`. Các suất trong bộ dữ liệu nguồn hiện đã qua ngày, nên không đồng nghĩa 24 hạng đó đang mở bán trên web.
- Hướng sửa tùy sản phẩm: hỗ trợ xác nhận đơn miễn phí trong transaction và phát hành vé, hoặc chủ động không cho đặt loại vé chưa hỗ trợ. Không gửi giao dịch 0 đồng sang VNPay.

### 7. P2 — Danh sách sự kiện có thể làm mất sự kiện còn mở bán

- Vị trí: [InventoryQueryService.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/inventory/InventoryQueryService.java), dòng 49; [EventRepository.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/repository/EventRepository.java), dòng 20.
- Query sắp xếp `startTime` tăng dần, bao gồm sự kiện đã kết thúc; API chỉ lấy trang đầu 100 bản ghi, không cho client lấy trang tiếp theo.
- Đã tạo 101 sự kiện cũ bên cạnh một sự kiện OPEN có suất tương lai: API trả đúng **100 sự kiện**, nhưng **không chứa sự kiện tương lai** đó.
- Hướng sửa: có phân trang/lọc rõ ràng và ưu tiên sự kiện sắp diễn ra trong danh sách bán vé.

### 8. P2 — Một số xử lý thời gian phụ thuộc múi giờ của máy chủ

- Vị trí: [TicketsService.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/TicketsService.java), dòng 157, 182; [DataSeeder.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/config/DataSeeder.java), cách gọi `LocalDateTime.now()`.
- Giữ vé và thanh toán dùng Clock Việt Nam; kiểm tra hết hạn vé cũng dùng múi giờ Việt Nam. Nhưng bộ lọc `upcoming`, thời điểm ghi check-in và seed còn dùng múi giờ mặc định của JVM.
- Đã đổi riêng JVM chẩn đoán sang UTC: `upcoming=true` vẫn trả một vé có suất **đã bắt đầu trước đó 1 giờ theo giờ Việt Nam**.
- Hướng sửa trước mắt: dùng thống nhất Clock/ZoneId đang được hệ thống quy ước. Không cần đổi toàn bộ TIMESTAMP sang TIMESTAMPTZ trong cùng một bản sửa nhỏ; đó là một quyết định migration riêng nếu muốn hỗ trợ nhiều múi giờ.

### 9. P2 — Trình duyệt quay về từ VNPay sẽ nhận JSON thay vì trang kết quả

- Vị trí: [PaymentController.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/controller/PaymentController.java), dòng 35; `app.payment.vnpay.return-url` trong `application.yaml`; [booking-client.tsx](../ezticket-frontend/src/app/booking/[slug]/booking-client.tsx), dòng 154.
- Frontend chuyển cả tab sang VNPay. Return URL mặc định trỏ về backend `/vnpay/return`, nơi trả JSON. Tab không tự quay lại trang booking để tiếp tục polling trạng thái.
- Kết luận từ mã/cấu hình; chưa thực hiện giao dịch với merchant thật trong lượt này. Xác nhận browser-return không được phép tự đánh dấu PAID là đúng; phần thiếu là điều hướng về giao diện.
- Hướng sửa: có trang kết quả hoặc redirect cố định về frontend sau khi xác minh callback; trang đó đọc trạng thái đơn qua API có quyền sở hữu. PAID vẫn chỉ được xác nhận từ xử lý IPN hợp lệ.

### 10. P2 — Trang “Vé của tôi” chưa có phân trang

- Vị trí: [TicketsController.java](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/controller/TicketsController.java), `@PageableDefault(size = 10)`; [my-tickets/page.tsx](../ezticket-frontend/src/app/my-tickets/page.tsx), dòng 28–32.
- API hỗ trợ phân trang nhưng frontend luôn lấy trang mặc định và chỉ đọc `content`; không có điều khiển chuyển trang. Người có hơn 10 vé không xem được toàn bộ vé tại màn hình này.
- Kết luận từ hợp đồng API và mã frontend. Hướng sửa: sử dụng `page`, `size`, metadata tổng số trang và thêm điều khiển giao diện.

### 11. P2 — Frontend chưa xử lý access token hết hạn

- Vị trí: [auth-context.tsx](../ezticket-frontend/src/context/auth-context.tsx), [api.ts](../ezticket-frontend/src/lib/api.ts).
- Backend đã có `/api/auth/refresh`, nhưng frontend không gọi endpoint đó khi token hết hạn, cũng không loại bỏ phiên UI dựa trên hạn token. Có thể vẫn hiển thị đang đăng nhập trong khi API trả 401 sau 15 phút.
- Kết luận từ mã; chưa chạy một phiên trình duyệt chờ đủ 15 phút. Hướng sửa: thống nhất xử lý 401, refresh một lần có kiểm soát hoặc yêu cầu đăng nhập lại rõ ràng; tránh tạo vòng lặp retry.

## Đánh giá riêng CSDL

### Những phần đã tốt và đã được kiểm chứng

- **9 bảng nghiệp vụ, 103 cột, 15 khóa ngoại, 19 CHECK** ở schema sau V6. `flyway_schema_history` là bảng kỹ thuật riêng do Flyway quản lý.
- Chuỗi `organizers → events → event_showings → ticket_types` đúng với mục tiêu nhiều suất diễn; tên hạng vé chỉ cần duy nhất trong cùng suất.
- FK ghép `(showing_id, event_id)` ngăn hạng vé trỏ sang suất của sự kiện khác.
- Giá và số lượng có giới hạn; `sold_quantity` không âm và không vượt `total_quantity`; V6 bổ sung giá đơn hàng không âm.
- Giá trong `order_items` được giữ tại thời điểm đặt; thanh toán xác minh lại giá trị này, không lấy giá hiện tại để tính lại đơn cũ.
- Mã vé và mã giao dịch có ràng buộc UNIQUE; index trùng của `ticket_code` đã được loại bỏ ở V6.
- Xóa suất cuối đưa sự kiện về DRAFT và hai mốc thời gian về NULL; có kiểm thử rollback và xóa đồng thời.
- Đã thử xóa một suất có vé/đơn tham chiếu: bị FK chặn. Các CASCADE không tự xóa toàn bộ lịch sử thanh toán của suất đó.
- Nâng cấp V1 → V6 đã kiểm tra giữ ID, đơn, vé, QR, số bán, snapshot tiền và hạn giữ chỗ.
- Chưa phát hiện bán vượt kho trong các kịch bản kiểm thử hiện có. Redis lock và khóa dòng PostgreSQL bảo vệ luồng ứng dụng; thời gian giữ chỗ được tính từ đơn HOLDING chưa hết hạn. Không kết luận “an toàn 100%” cho mọi cách ghi trực tiếp vào DB hay mọi cấu hình triển khai.

### Những điểm nên bổ sung, không đồng nghĩa dữ liệu hiện tại đã hỏng

**A. Ưu tiên tối ưu hai cột tra cứu theo đơn.**

Hiện `order_items` chỉ có PK và index `(ticket_type_id, order_id)`; `tickets` có index theo user/event và mã vé, chưa có index bắt đầu bằng `order_id`. Các hàm `findByOrderId`, phát hành vé, callback và đọc đơn dùng những cột này.

Nên đánh giá và bổ sung index cho `order_items(order_id)` và `tickets(order_id)` bằng migration mới. Đây là khoảng trống tối ưu hóa đã xác nhận qua metadata, **chưa có đo tải để khẳng định hệ thống hiện đang chậm**. FK không tự sinh index cho cột phía tham chiếu trong PostgreSQL; không cần thêm index cho mọi FK một cách máy móc. [Tài liệu PostgreSQL](https://www.postgresql.org/docs/17/ddl-constraints.html).

**B. `subtotal` chưa bị DB buộc bằng `unit_price × quantity`.**

Đã thử INSERT `quantity=2, unit_price=100000, subtotal=1`: DB vẫn nhận vì tất cả đều không âm. Backend giữ vé tính đúng và thanh toán có kiểm tra lại phép nhân, nên đây là phần tăng bảo vệ khi có nhiều nguồn ghi, không phải bằng chứng khách hàng hiện sửa được số tiền thanh toán. Có thể bổ sung CHECK sau khi kiểm tra dữ liệu cũ và chốt quy tắc làm tròn.

**C. Các FK độc lập trong `tickets` chưa bảo đảm các ID nhất quán với nhau.**

Đã thử tạo vé trỏ tới một đơn nhưng `user_id` của người khác: DB nhận khi từng ID tồn tại. `TicketsService.generateTickets` hiện lấy user/order/type từ cùng đơn nên luồng phát hành hiện tại vẫn nhất quán.

Phi chuẩn hóa để truy vấn nhanh là lựa chọn hợp lý. Nếu cho phép công cụ import vé, nhiều service hay SQL thủ công ghi vào bảng, có thể cần FK ghép hoặc cơ chế kiểm tra bổ sung. Không cần vội xóa các cột `user_id`/`event_id` chỉ vì chúng lặp thông tin.

**D. Chưa có ràng buộc cấp DB buộc mọi dòng của một đơn cùng suất.**

`BookingService` đang kiểm tra đúng và có test chống trộn suất. Đây là quy tắc được bảo vệ ở service; SQL trực tiếp vẫn có thể tạo một đơn trộn nhiều suất. Việc bổ sung ràng buộc DB cần cân nhắc theo số nguồn ghi, không nên tự suy ra rằng phải đổi bảng `orders` ngay.

**E. Suất không có `end_time` cần quy tắc nghiệp vụ khi hết hạn vé.**

Schema cho phép `end_time=NULL` đúng yêu cầu. Hiện hàm kiểm tra quá hạn chỉ hết hạn khi có giờ kết thúc; vé có giờ kết thúc NULL không tự thành EXPIRED theo thời gian. Cần chốt sẽ giữ quy tắc này, dùng thời lượng mặc định hay bắt buộc bổ sung giờ kết thúc trước khi vận hành. Không tự gán thời lượng khi chưa có quy tắc sản phẩm.

`organizers` hiện là hồ sơ ban tổ chức để hiển thị. Hệ thống chưa có mô hình tài khoản/thành viên ban tổ chức tự quản lý riêng sự kiện của họ. Nếu muốn mở rộng sang nền tảng nhiều đơn vị tự bán vé thì cần thiết kế thêm phân quyền đó; việc này vượt phạm vi thêm thông tin BTC vào sự kiện ban đầu.

## Lưu ý nâng cấp Neon từ V1

Bạn cho biết Neon đã chạy V1. Chưa xác minh V1 đã chạy qua Flyway hay bằng cách dán SQL thủ công.

- Nếu V1 đã được Flyway ghi nhận thành công: chạy các migration còn thiếu V2 → V6.
- Nếu V1 được tạo thủ công và chưa có lịch sử Flyway: cần baseline **1** đúng với cấu trúc V1 trước khi migrate.
- Cấu hình hiện tại là `baseline-on-migrate: true`, `baseline-version: 0`. Đã tái hiện trên DB V1 tạo thủ công: Flyway ghi baseline 0 rồi chạy lại V1, thất bại **`relation "users" already exists`**. Vì vậy không thể chỉ Run backend với cấu hình mặc định trong trường hợp đó.
- Dùng Flyway để áp dụng V2–V6 còn thiếu; không baseline 6 cho DB mới chỉ có cấu trúc V1.

Hướng dẫn đã có tại [NANG-CAP-NEON-TU-V1.md](NANG-CAP-NEON-TU-V1.md). Các tình huống nâng cấp đúng trong tài liệu đã được kiểm thử. Lỗi baseline nêu trên là nguy cơ cấu hình khi triển khai, không phải lý do sửa lại migration V1 đã áp dụng.

## Thứ tự xử lý đề xuất

1. Sửa soát vé: dùng trang gọi API thật, chọn/đối chiếu suất ở bước check-in cuối cùng.
2. Sửa email dùng repository thật và thống nhất hiệu lực khóa tài khoản.
3. Sửa trạng thái vé, phân trang danh sách, xử lý token hết hạn, luồng trở về từ VNPay và vé miễn phí.
4. Thống nhất Clock; bổ sung kiểm thử cho máy chủ UTC.
5. Tạo migration tiếp theo cho các index cần thiết; chỉ thêm ràng buộc nghiệp vụ đã chốt. Giữ nguyên V1–V6 nếu đã được áp dụng.
6. Kiểm tra lịch sử/schema Neon thực tế và nâng cấp theo đúng trạng thái đó; sau đó kiểm thử lại trên đúng phiên bản/môi trường triển khai.

Các màn quản trị sự kiện/hạng vé/đơn hàng còn dùng mock data, chưa phải CRUD ghi PostgreSQL. Bộ cấu hình mặc định cũng đang phục vụ phát triển (seed admin bật, giá trị dev cho một số cấu hình); cần tách cấu hình vận hành khi triển khai. Đơn PAID/vé được lưu trong transaction, còn phát PDF/email dùng event trong bộ nhớ và chưa có hàng đợi bền vững để phục hồi sau khi tiến trình dừng.

Về lỗi lazy loading: [Hibernate mô tả `LazyInitializationException`](https://docs.jboss.org/hibernate/orm/6.4/javadocs/org/hibernate/LazyInitializationException.html) và [Spring Data JPA về phạm vi transaction](https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html) phù hợp với kết quả đã tái hiện. Các kết luận lỗi trong báo cáo dựa trên mã và thử nghiệm EzTicket, không chỉ dựa vào khuyến nghị tài liệu.
