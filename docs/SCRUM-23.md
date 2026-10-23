# SCRUM-23 — Tồn vé realtime với Spring STOMP và Next.js

Nhánh: `feature/SCRUM-23-realtime-ticket-inventory`, xuất phát từ commit SCRUM-22 `6c13c05`. Các cấu hình Docker có từ công việc trước vẫn được giữ trong working tree; khi commit có thể chọn riêng nhóm Docker và nhóm realtime.

## Những gì được triển khai

| Tiêu chuẩn | Mã thực hiện |
| --- | --- |
| Endpoint `/ws-ezticket`, hỗ trợ SockJS | `config/WebSocketConfig.java` |
| Broker prefix `/topic` | Simple broker của Spring, có heartbeat và giữ thứ tự bản tin |
| Broadcast `/topic/events/{eventId}` | `service/inventory/InventoryBroadcaster.java`, dùng `SimpMessagingTemplate` |
| Giữ vé làm giảm số vé còn lại | `BookingService` phát domain event trong transaction |
| Thanh toán thành công cập nhật sold/held | `PaymentTransactionService` phát event cùng transaction thanh toán |
| Hết hạn hoặc thanh toán thất bại giải phóng tồn | `OrderExpiryService` và nhánh thất bại/đối soát của thanh toán |
| UI đổi mà không reload | Hook `use-event-inventory.ts` và trang chi tiết/đặt vé |
| Không đưa dữ liệu rollback lên giao diện | `@TransactionalEventListener` chỉ nhận sau commit |

Phần frontend đặt vé trước đây mô phỏng kết quả bằng `setTimeout`. Trang này đã chuyển sang API giữ vé thật và tạo URL VNPay thật; chỉ hiển thị thanh toán thành công khi backend xác nhận PAID/SUCCEEDED.

## Luồng xử lý

```mermaid
sequenceDiagram
    participant A as Trình duyệt mua vé
    participant B as Trình duyệt xem sự kiện
    participant API as Backend
    participant DB as PostgreSQL
    participant Q as InventoryBroadcaster
    B->>API: Kết nối SockJS/STOMP
    B->>API: SUBSCRIBE /topic/events/1
    B->>API: SUBSCRIBE /app/events/1
    API-->>B: Snapshot ban đầu sau khi đã đăng ký topic
    A->>API: POST /api/v1/bookings/hold
    API->>DB: Kiểm tra tồn và tạo HOLDING trong transaction
    API->>DB: COMMIT
    API->>Q: AFTER_COMMIT: đánh dấu event cần cập nhật
    Q->>DB: Đọc tồn hiện tại bằng một truy vấn
    Q-->>B: MESSAGE /topic/events/1
    B->>B: Cập nhật state và render số vé mới
```

Số vé có thể bán được tính từ database:

```text
available = totalQuantity - soldQuantity
            - tổng quantity của Order HOLDING có holdExpiresAt > now
```

Không lấy `total - sold` làm số còn lại khi vẫn có vé đang được người khác giữ. Snapshot trả số 0 và trạng thái phù hợp khi hạng vé hoặc sự kiện không được bán.

## Vì sao thông báo chạy sau commit?

`InventoryChangedEvent` được phát trong giao dịch đang xử lý giữ vé, thanh toán hoặc hết hạn. Listener chỉ chạy ở AFTER_COMMIT. Nếu ký QR, insert Ticket hoặc commit thất bại thì không có thông báo tồn từ giao dịch đó.

Listener sau commit chỉ đưa eventId vào danh sách chờ, không truy vấn database ngay trên thread còn giữ tài nguyên của transaction cũ. Một tác vụ nền mặc định chạy mỗi 100 ms lấy tồn mới rồi broadcast. Những thay đổi dồn dập của cùng một sự kiện được gộp thành snapshot hiện tại. Nếu gửi lỗi, event được giữ để thử lại; lỗi gửi WebSocket không biến một đơn đã commit thành response giữ vé thất bại.

Tác vụ hết hạn mặc định quét mỗi 1 giây. Database loại hold hết hạn khỏi tồn ngay theo deadline; thông báo UI được gửi sau lần quét phát hiện hạn đó, thường trong khoảng một giây cộng thời gian xử lý. Có thể chỉnh `app.booking.expiry-scan-ms` và `app.realtime.publish-delay-ms`.

Cơ chế listener dựa trên [Spring transaction-bound events](https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html).

## Payload công khai

```json
{
  "eventId": 1,
  "eventStatus": "OPEN",
  "salesOpen": true,
  "streamId": "id-duy-nhat-cua-lan-backend-khoi-dong",
  "revision": 12,
  "asOf": "2026-10-21T20:00:00+07:00",
  "reason": "HOLD_CREATED",
  "ticketTypes": [
    {
      "id": 1,
      "name": "VIP",
      "price": 100000,
      "totalQuantity": 5,
      "soldQuantity": 0,
      "heldQuantity": 2,
      "availableQuantity": 3,
      "maxPerOrder": 4,
      "status": "OPEN"
    }
  ]
}
```

Các reason hiện tại: `SNAPSHOT`, `HOLD_CREATED`, `PAYMENT_SUCCEEDED`, `RESERVATION_RELEASED`, `HOLD_EXPIRED`.

Payload không chứa người mua, email, orderId, paymentRef, JWT hay thông tin ngân hàng.

`revision` tăng trong một lần backend chạy. `streamId` đổi khi backend khởi động lại. Frontend bỏ bản tin có revision cũ hơn trong cùng stream, tránh HTTP response chậm hoặc một frame đến muộn ghi đè tồn mới hơn.

REST và STOMP dùng chung ObjectMapper của Spring Boot để `asOf` luôn có định dạng chuỗi ISO-8601. Test WebSocket kiểm tra cả định dạng này trên frame nhận thật, cùng các số lượng tồn.

## Kết nối, lấy snapshot và bảo vệ topic

Endpoint SockJS: `http://localhost:8080/ws-ezticket`.

Browser đăng ký hai destination theo thứ tự:

1. `/topic/events/{eventId}`: nhận cập nhật liên tục.
2. `/app/events/{eventId}`: nhận snapshot trực tiếp từ `@SubscribeMapping` sau khi subscription topic đã được xử lý.

Cấu hình giữ thứ tự nhận và gửi tránh khoảng trống giữa việc đăng ký topic và nhận trạng thái đầu tiên. Snapshot ban đầu không dùng receipt vì simple broker không hỗ trợ đầy đủ cơ chế receipt của broker STOMP bên ngoài. Tham khảo [Spring message ordering](https://docs.spring.io/spring-framework/reference/web/websocket/stomp/ordered-messages.html).

Frontend tự kết nối lại sau 3 giây, đăng ký lại các subscription và lấy lại snapshot. Khi mất kết nối realtime, trang thử đọc snapshot HTTP mỗi 15 giây. SockJS được import trong browser để tránh lỗi các biến `window`/`self` lúc Next.js prerender.

Các ràng buộc:

- Origin lấy từ cùng danh sách `app.cors.allowed-origins` với REST, mặc định chỉ `http://localhost:3000`.
- Tồn vé là dữ liệu công khai, không yêu cầu JWT khi kết nối hoặc xem snapshot.
- Chỉ được SUBSCRIBE đúng destination số nguyên dương của sự kiện công khai.
- Không cho subscription dùng wildcard, đọc sự kiện DRAFT hoặc destination tùy ý.
- Chặn SEND từ client, kể cả SEND vào topic hợp lệ, để người dùng không giả mạo số lượng vé.
- Chỉ nhận các lệnh kết nối/đăng ký/hủy đăng ký/ngắt kết nối. Frame MESSAGE giả và các lệnh không thuộc luồng đọc cũng bị chặn; server gửi ERROR rồi đóng kết nối.
- Giới hạn kích thước frame, bộ đệm gửi và thời gian gửi.
- Giữ vé, tạo checkout và đọc đơn cá nhân vẫn yêu cầu JWT như SCRUM-21/22.

## API đọc dữ liệu thật cho giao diện

| Method | Path | Dùng cho |
| --- | --- | --- |
| GET | `/api/events?page=0&size=100` | Danh sách sự kiện công khai theo trang, size 1–100; ưu tiên sự kiện còn suất mở bán rồi sắp theo thời gian |
| GET | `/api/events/by-slug/{slug}` | Metadata và các hạng vé của một sự kiện |
| GET | `/api/events/{eventId}/inventory` | Snapshot tồn kho để khởi tạo hoặc đồng bộ lại |

Các API dùng envelope `ApiResponse`, có `Cache-Control: no-store` và không trả sự kiện DRAFT. Chủ ý chỉ thêm API đọc phục vụ realtime, không triển khai lại CRUD quản trị của thành viên khác.

Trang `/events` lấy danh sách từ database; bộ lọc danh mục, thành phố và tháng được tạo từ danh sách này. Trang `/events/{slug}` và `/booking/{slug}` dùng đúng eventId/ticketTypeId thật, không lấy ID trong `mock-events.ts`.

Trang đặt vé:

- Cho chọn nhiều hạng vé, giới hạn theo tồn realtime và maxPerOrder.
- Nếu tồn giảm dưới số đang chọn thì yêu cầu điều chỉnh trước khi giữ chỗ.
- Khi hold thành công, dùng tổng tiền và deadline từ backend.
- Lưu đơn đang giữ trong session của tab để reload không tự tạo hold mới hoặc gia hạn.
- Chờ trạng thái đơn từ backend; có thể tiếp tục checkout VNPay hoặc xem vé đã thanh toán.
- Countdown dựa trên deadline tuyệt đối, không khởi động lại 600 giây khi UI render.

Các trang admin đang dùng dữ liệu mẫu vẫn thuộc phần quản trị hiện có, chưa chuyển sang CRUD thật trong SCRUM-23.

## Chạy và nghiệm thu bằng hai cửa sổ

1. Bật Docker Desktop.
2. Trong IntelliJ, dừng backend cũ rồi Run lại để nạp các class WebSocket mới. Working directory là `ezticket-backend`, JDK 21; cần cấu hình `.env` local như [hướng dẫn chạy Docker](CHAY-LOCAL-DOCKER.md).
3. Cập nhật image frontend:

   ```powershell
   cd C:\Users\Quang\Desktop\EzTicket_Website\ezticket-backend
   docker compose up -d --build frontend
   ```

4. Mở http://localhost:3000/events, chọn một sự kiện đang mở bán.
5. Cửa sổ A giữ nguyên trang chi tiết, ghi lại số vé còn lại.
6. Cửa sổ B đăng nhập, mở cùng sự kiện, chọn vé rồi bấm **Giữ vé 10 phút**.
7. A phải giảm số vé còn lại ngay sau khi giữ chỗ, không bấm F5.
8. Khi đơn hết hạn, A tăng số vé trở lại. Khi thanh toán thật thành công, soldQuantity tăng và heldQuantity giảm; available không bị trừ hai lần.
9. Thử đóng/kết nối lại mạng của một cửa sổ. Khi kết nối lại, số vé phải khớp snapshot HTTP.

Muốn thử hết hạn nhanh trên môi trường local, có thể thêm tạm `-Dapp.booking.hold-ttl-seconds=15` vào VM options của cấu hình Run IntelliJ, rồi khởi động lại backend. Chỉ đổi cho lần thử; TTL mặc định của nghiệp vụ vẫn là 600 giây. Quét hết hạn vẫn chạy theo `app.booking.expiry-scan-ms`.

VNPay mặc định tắt nếu chưa có merchant. Khi bấm checkout mà nhận PAYMENT_UNAVAILABLE, giữ cấu hình an toàn đó và xem [SCRUM-22](SCRUM-22.md) để cấu hình merchant/public IPN. Không giả lập PAID trên giao diện để vượt qua bước này. Return URL hiện có thể vẫn trả JSON từ backend theo cấu hình SCRUM-22; quay lại trang đặt vé hoặc Vé của tôi để xem trạng thái đã xác nhận.

## Kiểm thử

Backend, từ thư mục `ezticket-backend`:

```powershell
.\mvnw.cmd -B -ntp "-Dtest=WebSocketInventoryIntegrationTest" test
.\mvnw.cmd -B -ntp clean verify
```

Các test dùng PostgreSQL và Redis riêng. `WebSocketInventoryIntegrationTest` kết nối STOMP thật qua WebSocket và SockJS HTTP fallback, không mock `SimpMessagingTemplate`. Có kiểm tra hai subscriber, hold/payment/expiry/failure, rollback không broadcast, replay, origin, private topic, chống giả mạo SEND và snapshot ban đầu được sắp thứ tự.

Frontend, từ thư mục `ezticket-frontend`:

```powershell
npm.cmd run lint
npm.cmd run build

# Frontend phải đang chạy trên localhost:3000 bằng Docker hoặc dev server.
npm.cmd run test:e2e
```

Playwright mặc định dùng Edge có sẵn trên Windows. Với máy khác, cài Chromium bằng `npx playwright install chromium`, hoặc chọn trình duyệt qua `PLAYWRIGHT_CHANNEL`. `PLAYWRIGHT_BASE_URL` cho phép đổi URL frontend.

Bộ test trình duyệt chạy client SockJS/STOMP và React thật; chỉ HTTP/backend và frame nhận từ server được mô phỏng để điều khiển thứ tự bản tin. Các case gồm hai trang thấy hold/expiry không reload, không nhận tồn cũ hoặc payload sai, hết vé khóa nút mua, và reconnect lấy lại tồn bị bỏ lỡ. Test browser không thay thế test transaction/WebSocket backend ở trên. Kỹ thuật mock transport dùng [Playwright WebSocket routing](https://playwright.dev/docs/api/class-websocketroute).

Test còn xác nhận một frame tồn kho báo PAYMENT_SUCCEEDED không tự làm đơn hiện thành công: trang phải đọc được PAID/SUCCEEDED từ API đơn hàng. Sau đó người mua có thể bấm Đặt thêm vé để tạo lần mua tiếp theo.

### Kết quả local ngày 21/10/2026

- Backend: `clean verify` BUILD SUCCESS, **97 test**, không failure/error/skip; gồm 86 test nền và 11 test WebSocket mới.
- Frontend: build production trên Windows và build image Docker đều thành công.
- Playwright: **5/5 test đạt** trên Edge headless, chạy cả cơ chế tự bật production server tương tự CI.
- Lint: 0 error, còn 86 warning về import chưa dùng và thẻ img trong giao diện hiện có.
- Container frontend sau cập nhật ở trạng thái healthy; GET `/events` trả HTTP 200.
- Đã cấu hình workflow CI; chưa có lần chạy GitHub Actions cho các thay đổi chưa commit/push này.

## GitHub Actions

Workflow `.github/workflows/ci.yml` chạy toàn bộ backend bằng `clean verify`. Job frontend chạy lint, build, cài Chromium rồi chạy các test Playwright. Trong CI, Playwright tự bật bản production trên cổng 3100; các API/frame test được mô phỏng nên job này không cần backend đang chạy hoặc merchant VNPay.

Build Docker bật `NEXT_STANDALONE=true` để đóng gói server standalone. Build trực tiếp trên Windows/CI dùng output bình thường, tránh yêu cầu tạo symlink standalone trên Windows. Nếu test trình duyệt trên GitHub thất bại, workflow lưu screenshot/trace để xem lại.

Bộ lọc workflow vẫn là push/PR vào `main` hoặc `develop`. PR SCRUM-23 vào nhánh SCRUM-22 để review theo chuỗi chưa tự kích hoạt workflow hiện tại. Kết quả chạy local không đồng nghĩa workflow đã chạy trên GitHub; các thay đổi cần được commit/push và có sự kiện phù hợp bộ lọc.

## Giới hạn triển khai

Simple broker và hàng đợi cập nhật trong RAM dành cho một backend đang chạy. Nếu triển khai nhiều backend instance, cần broker relay hoặc cơ chế phát sự kiện chung giữa các instance; chỉ thêm nhiều container backend không tự làm topic đồng bộ xuyên máy.

Thông báo trong RAM không phải outbox bền vững. Khi backend khởi động lại, client kết nối lại và đọc database để đồng bộ. Dữ liệu Order, tồn bán và Ticket vẫn do transaction PostgreSQL bảo vệ.

Chưa thực hiện thanh toán với merchant Sandbox thật trong lần kiểm thử này. Các kiểm thử payment dùng callback đã ký bằng secret riêng cho test.
