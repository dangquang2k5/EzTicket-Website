# Bản đồ mã nguồn

Các đường dẫn Java dưới đây tính từ [package gốc](../../ezticket-backend/src/main/java/huce/fit/ezticket_backend/). Giao diện tính từ [src](../../ezticket-frontend/src/). Mỗi hàng là một điểm bắt đầu để tìm mã theo nhiệm vụ.

| Luồng | Giao diện | Backend |
|---|---|---|
| Phiên đăng nhập | context/auth-context.tsx, lib/session.ts, lib/api.ts | AuthController, AuthService, security/JwtAuthenticationFilter, security/SecurityConfig |
| Khám phá sự kiện | app/events, hooks/use-public-events.ts, lib/events-api.ts | EventsController, EventsService, CategoriesController, TicketTypesController |
| Tồn kho | hooks/use-event-inventory.ts | InventoryQueryService, service/inventory/InventoryBroadcaster, WebSocketConfig |
| Giữ vé | app/booking/[slug]/booking-client.tsx | OrdersController → OrdersService.createHoldOrder → service/booking/BookingService.hold → TicketInventoryLock, OrderItemRepository |
| Thu tiền | app/booking, app/payments/result | PaymentsController → PaymentsService → service/payment, PaymentTransactionService |
| Vé, PDF và email | app/my-tickets, app/admin/scan | TicketsController, TicketsService, HmacQrPayloadCodec, TicketIssuanceListener, TicketPdfServiceImpl, OrderMailListener |
| Quản trị | app/admin và từng trang con | UsersController, EventsController, OrdersController, CategoriesController, TicketTypesController |

## Các ranh giới dễ nhầm

- InventoryQueryService lưu tối đa 128 kết quả chuyển HTML sang văn bản trong bộ nhớ mỗi tiến trình. Khóa là toàn bộ nội dung HTML, bỏ qua mô tả dài trên 8.192 ký tự. Sửa mô tả sẽ dùng khóa mới. Không lưu giá, lịch, trạng thái bán, tồn kho hoặc toàn bộ phản hồi API.
- OrderExpiryScheduler vẫn quét mỗi 30 giây theo mặc định. OrderRepository.findDueWork kiểm tra đơn và lịch cùng lúc. Giữ điều kiện truy vấn đồng bộ với expireOverdue và syncPastShowingsAndEvents khi thay đổi nghiệp vụ. Khi có việc, từng giao dịch vẫn kiểm tra lại dữ liệu. Khi không có việc, vẫn có một lần đọc PostgreSQL mỗi chu kỳ.

- Next.js chuyển tiếp `/api/:path*` theo [next.config.ts](../../ezticket-frontend/next.config.ts). Kiểm tra API_PROXY_TARGET cho proxy và NEXT_PUBLIC_API_URL cho địa chỉ công khai. Phân biệt địa chỉ trong Docker với địa chỉ trình duyệt truy cập.
- PostgreSQL lưu đơn, kho và vé. Redis hỗ trợ phối hợp giữ chỗ. UI nhận tồn ban đầu qua HTTP và cập nhật qua topic theo sự kiện. Kiểm tra lại snapshot khi kết nối lại.
- Khi mở trực tiếp / hoặc /events, preloadEventCards tạo gợi ý tải trang dữ liệu đầu tiên trong HTML và kết nối sớm đến CDN ảnh Cloudinary. Dùng cùng URL và chế độ credentials với fetch để tránh tải hai lần. Nếu thiếu NEXT_PUBLIC_API_URL, yêu cầu thẻ đi qua proxy cùng origin. Không gắn preload ở layout chung vì các trang khác không cần danh sách.
- Trang chủ và /events dùng useEventCards. listEventCards tải từng trang 100 thẻ để lọc trên trình duyệt và chỉ quay về /api/events khi API thẻ trả 404 trong lúc triển khai lệch phiên bản. Giữ no-store vì dữ liệu có tồn kho. InventoryQueryService lấy danh sách rồi truy vấn chung suất diễn, vé và lượng giữ cho cả trang với cùng mốc thời gian.
- Khi mở trang chủ hoặc /events, mỗi lượt tải đầu có ngân sách chung 90 giây cho tất cả các trang dữ liệu và các lần thử lại. Hiển thị khung chờ, sau 5 giây hiện thông báo kết nối. Không lấy danh sách cũ từ bộ nhớ trình duyệt. Nếu lỗi mạng hoặc HTTP 408, 500, 502, 503, 504, thử lại tối đa hai lần sau 2 rồi 5 giây. Khi hết lượt hoặc hết thời gian, cho phép thử lại thủ công. Các lượt cập nhật sau khi có dữ liệu vẫn giới hạn 30 giây.
- useEventCards làm mới sau 60 giây kể từ khi tải thành công. Tạm dừng lịch khi tab ẩn hoặc mất mạng. Khi quay lại tab, kiểm tra nếu lần tải gần nhất đã kết thúc ít nhất 10 giây trước. Có mạng trở lại thì tải ngay khi tab hiển thị. Mỗi tab chỉ chạy một lượt tải tại một thời điểm. Lỗi nền giữ dữ liệu cũ kèm cảnh báo và tăng khoảng chờ lên 2, 4 rồi 5 phút. Trang quét vé dùng usePublicEvents riêng và không tự tải định kỳ.
- PaymentTransactionService tạo bản ghi vé trong giao dịch thanh toán. Sau commit, TicketIssuanceListener xử lý PDF bất đồng bộ rồi phát TicketsReadyEvent cho bước gửi thư. Khi khách đã có vé nhưng thiếu email, kiểm tra listener, MAIL_ENABLED và nhà cung cấp trước khi gửi lại từ quản trị đơn hàng.
- AuthService và OrderMailServiceImpl dùng chung [MailDelivery](../../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/mail/MailDelivery.java). MailDeliveryConfig chọn SMTP cho Mailpit hoặc Gmail API theo MAIL_PROVIDER. Gmail dùng OAuth và gửi MIME qua users/me/messages/send. Docker Compose local và profile test dùng SMTP nội bộ. Xem [cách cấu hình](../../README.md).
- Với lỗi liên tầng, đi từ request thực tế tới mapping, service, repository rồi đối chiếu DTO với client. Lần theo tên phương thức khi có lớp tên tương tự.
