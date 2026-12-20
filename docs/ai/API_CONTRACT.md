# Hợp đồng HTTP và realtime

Đường dẫn dưới đây tính từ host backend của nhánh chung. Kiểm tra annotation trong [controller](../../ezticket-backend/src/main/java/huce/fit/ezticket_backend/controller/), [DTO](../../ezticket-backend/src/main/java/huce/fit/ezticket_backend/dto/) và [OpenAPI](../../ezticket-backend/SWAGGER.md) để lấy schema chi tiết. Swagger phụ thuộc profile. Tránh tự thêm /v1 từ ví dụ SCRUM cũ.

| Nghiệp vụ | Phương thức và đường dẫn | Quyền hoặc kết quả |
|---|---|---|
| Phiên | POST /api/auth/{register,login,refresh,logout,forgot-password,reset-password} | Các lựa chọn trong ngoặc là các route riêng. Duy trì cookie refresh đúng host và path |
| Hồ sơ | GET /api/users/me, PUT /api/users/profile, PUT /api/users/change-password | Tài khoản đăng nhập |
| Danh mục | GET /api/categories, /api/events, /api/events/by-slug/{slug}, /api/events/{id}/showings, /api/events/{id}/inventory | Công khai |
| Giữ chỗ | POST /api/bookings/hold hoặc /api/orders/hold | booking.hold, trả 201 khi thành công |
| Đơn | GET /api/orders/my, GET /api/orders/{id}, POST /api/orders/{id}/cancel | Xét quyền riêng/toàn bộ và chủ đơn |
| Thanh toán | GET /api/payments/config, POST /api/payments/vnpay/orders/{id}/checkout hoặc /api/payments/payos/orders/{id}/checkout | Cấu hình công khai, checkout cần xác thực |
| Xác nhận | POST /api/payments/orders/{id}/confirm-free, GET /api/payments/orders/{id} | Xác nhận miễn phí và đọc trạng thái |
| Thông báo | GET /api/payments/vnpay/ipn, POST /api/payments/payos/webhook | Xác thực theo nhà cung cấp |
| Vé | GET /api/tickets/my, /api/tickets/{code}, /api/tickets/{code}/pdf | ticket.read.own hoặc quyền xem toàn bộ tùy route, PDF trả binary |
| Soát vé | POST /api/tickets/verify, POST /api/tickets/{code}/check-in | ADMIN và quyền tương ứng ticket.verify hoặc ticket.checkin |
| Quản trị | GET /api/admin/events, /api/admin/categories, /api/admin/users, /api/admin/orders, /api/admin/orders/summary, /api/admin/dashboard, /api/admin/stats | ADMIN và quyền của từng handler |

Ví dụ body giữ hai vé của một hạng, thay 101 bằng ID từ tồn kho.

```json
{"items":[{"ticketTypeId":101,"quantity":2}]}
```

Kết quả thành công có data gồm orderId, orderCode, status, totalAmount, serverTime, expiresAt. Xem xét 400 cho giỏ sai, 404 khi thiếu hạng, 409 khi xung đột tồn và 503 khi dịch vụ không sẵn sàng. ApiResponse có success, message, data và trường lỗi như errorCode, errors. Đăng ký trả text, callback có quy ước riêng.

STOMP/SockJS kết nối `/ws-ezticket`, subscribe `/topic/events/{eventId}`. Đối chiếu InventorySnapshot và use-event-inventory.ts trước khi đổi payload. Không dùng dữ liệu của một suất thay cho toàn sự kiện.
