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

- Next.js chuyển tiếp `/api/:path*` theo [next.config.ts](../../ezticket-frontend/next.config.ts). Kiểm tra API_PROXY_TARGET cho proxy và NEXT_PUBLIC_API_URL cho địa chỉ công khai. Phân biệt địa chỉ trong Docker với địa chỉ trình duyệt truy cập.
- PostgreSQL lưu đơn, kho và vé. Redis hỗ trợ phối hợp giữ chỗ. UI nhận tồn ban đầu qua HTTP và cập nhật qua topic theo sự kiện. Kiểm tra lại snapshot khi kết nối lại.
- PaymentTransactionService tạo bản ghi vé trong giao dịch thanh toán. Sau commit, TicketIssuanceListener xử lý PDF bất đồng bộ rồi phát TicketsReadyEvent cho bước gửi thư. Khi khách đã có vé nhưng thiếu email, kiểm tra listener, MAIL_ENABLED và nhà cung cấp trước khi gửi lại từ quản trị đơn hàng.
- AuthService và OrderMailServiceImpl dùng chung [MailDelivery](../../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/mail/MailDelivery.java). MailDeliveryConfig chọn SMTP mặc định hoặc Brevo HTTPS theo MAIL_PROVIDER. Docker Compose local và profile test dùng SMTP nội bộ. Xem [cách cấu hình](../../README.md).
- Với lỗi liên tầng, đi từ request thực tế tới mapping, service, repository rồi đối chiếu DTO với client. Lần theo tên phương thức khi có lớp tên tương tự.
