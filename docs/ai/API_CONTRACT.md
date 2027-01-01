# Hợp đồng HTTP và realtime

Đường dẫn dưới đây tính từ host backend của nhánh chung. Kiểm tra annotation trong [controller](../../ezticket-backend/src/main/java/huce/fit/ezticket_backend/controller/), [DTO](../../ezticket-backend/src/main/java/huce/fit/ezticket_backend/dto/) và [OpenAPI](../../ezticket-backend/SWAGGER.md) để lấy schema chi tiết. Swagger phụ thuộc profile. Tránh tự thêm /v1 từ ví dụ SCRUM cũ.

| Nghiệp vụ | Phương thức và đường dẫn | Quyền hoặc kết quả |
|---|---|---|
| Phiên | POST /api/auth/{register,login,refresh,logout,forgot-password,reset-password} | Các lựa chọn trong ngoặc là các route riêng. Duy trì cookie refresh đúng host và path |
| Hồ sơ | GET /api/users/me, PUT /api/users/profile, PUT /api/users/change-password | Tài khoản đăng nhập. Khi cập nhật, bỏ qua phone nếu null, xóa nếu để trống. Số điện thoại tối đa 20 ký tự, chấp nhận dấu + ở đầu, chữ số, khoảng trắng, dấu chấm, gạch nối và ngoặc tròn. |
| Thẻ sự kiện | GET /api/events/cards?page=0&size=100 | Công khai, page ≥ 0, size từ 1 đến 100 |
| Danh mục | GET /api/categories, /api/events, /api/events/by-slug/{slug}, /api/events/{id}/showings, /api/events/{id}/inventory | Công khai |
| Số sự kiện trong danh mục | GET /api/categories và /api/categories/{id} | Chỉ trả danh mục đang bật. eventCount loại sự kiện DRAFT, kể cả khi người gọi đã đăng nhập |
| Số sự kiện trong quản trị | GET /api/admin/categories và /api/admin/categories/{id} | ADMIN xem được cả danh mục tắt và tổng số sự kiện bao gồm bản nháp |
| Giữ chỗ | POST /api/bookings/hold hoặc /api/orders/hold | booking.hold, trả 201 khi thành công |
| Đơn | GET /api/orders/my, GET /api/orders/{id}, POST /api/orders/{id}/cancel | Xét quyền riêng/toàn bộ và chủ đơn |
| Thanh toán | GET /api/payments/config, POST /api/payments/vnpay/orders/{id}/checkout hoặc /api/payments/payos/orders/{id}/checkout | Cấu hình công khai, checkout cần xác thực |
| Xác nhận | POST /api/payments/orders/{id}/confirm-free, GET /api/payments/orders/{id} | Xác nhận miễn phí và đọc trạng thái |
| Thông báo | GET /api/payments/vnpay/ipn, POST /api/payments/payos/webhook | Xác thực theo nhà cung cấp |
| Vé | GET /api/tickets/my, /api/tickets/{code}, /api/tickets/{code}/pdf | ticket.read.own hoặc quyền xem toàn bộ tùy route, PDF trả binary |
| Gửi lại vé | POST /api/admin/orders/{id}/resend-email | order.resend, đơn PAID đã phát hành vé. Trả 503 MAIL_DISABLED khi tắt email hoặc MAIL_SEND_FAILED khi dịch vụ gửi lỗi |
| Soát vé | POST /api/tickets/verify, POST /api/tickets/{code}/check-in | ADMIN và quyền tương ứng ticket.verify hoặc ticket.checkin |
| Trạng thái danh mục | PUT /api/admin/categories/{id}/visibility với `{"active":false}` hoặc `true` cho trường active | ADMIN có category.update |
| Báo cáo | GET /api/admin/reports/dashboard | ADMIN có dashboard.read, event.read.all và showing.read.all. Mặc định 30 ngày |
| Khách tham dự | GET /api/admin/attendees và /api/admin/attendees/export | ADMIN có cả ticket.read.all và order.read.all. Xuất XLSX không phân trang |
| Quản trị | GET /api/admin/events, /api/admin/categories, /api/admin/users, /api/admin/orders, /api/admin/orders/summary, /api/admin/dashboard, /api/admin/stats | ADMIN và quyền của từng handler |

Ví dụ body giữ hai vé của một hạng, thay 101 bằng ID từ tồn kho.

```json
{"items":[{"ticketTypeId":101,"quantity":2}]}
```

Kết quả thành công có data gồm orderId, orderCode, status, totalAmount, serverTime, expiresAt. Xem xét 400 cho giỏ sai, 404 khi thiếu hạng, 409 khi xung đột tồn và 503 khi dịch vụ không sẵn sàng. ApiResponse có success, message, data và trường lỗi như errorCode, errors. Đăng ký trả text, callback có quy ước riêng.

Hai trường bổ sung của thẻ sự kiện là openTierCount (số hạng chưa đóng thuộc các suất mở bán, kể cả hạng đã hết vé) và heldQuantity (số vé đang được giữ còn hạn trong các hạng này). salesOpen thể hiện lịch bán. Chỉ hiện nút đặt khi sự kiện OPEN, salesOpen, có hạng đang bán và availableQuantity dương.

Danh sách `/api/events/cards` có cùng thứ tự và bộ lọc như `/api/events`. Mỗi thẻ có thông tin hiển thị, descriptionText, category, minPrice, tierCount, totalQuantity, soldQuantity, availableQuantity và showings. Mỗi suất trả id, startTime, status, salesOpen, availableQuantity và minPrice, không kèm danh sách hạng vé. startTime của sự kiện vẫn là đầu khoảng thời gian tổng thể.

minPrice là giá thấp nhất của hạng còn vé khả dụng trong phạm vi sự kiện hoặc suất tương ứng. Nếu không còn vé, API vẫn trả số 0 để giữ tương thích. Chỉ hiểu 0 là miễn phí khi người dùng có thể mua vé. Lấy hạng vé và ban tổ chức qua API chi tiết theo slug. Giao diện dùng `/events/{slug}?showing={id}` để mở suất từ thẻ nhiều suất. Mã lạ hoặc thuộc suất đã hủy được bỏ qua.

STOMP/SockJS kết nối `/ws-ezticket`, subscribe `/topic/events/{eventId}`. Đối chiếu InventorySnapshot và use-event-inventory.ts trước khi đổi payload. Không dùng dữ liệu của một suất thay cho toàn sự kiện.

Báo cáo và danh sách khách nhận eventId, showingId, from và to tùy chọn. Ngày theo định dạng YYYY-MM-DD, bao gồm cả hai đầu theo giờ Việt Nam, tối đa 366 ngày nếu chỉ định cả hai. Danh sách mặc định mọi ngày, page=0 và size=20 (tối đa 100). Trang quản trị lấy lựa chọn sự kiện và suất từ báo cáo, cần đủ ba quyền của báo cáo để tải bộ lọc.

GET /api/admin/orders giữ trạng thái thanh toán trống cho đơn PAID thiếu xác nhận từ cổng thanh toán. Chỉ tính doanh thu khi paymentStatus là SUCCEEDED. Quy ước hiển thị đơn cá nhân được giữ nguyên.

POST /api/admin/events với trạng thái OPEN phải gửi hạng vé ngay khi tạo. PUT /api/admin/events/{id} chuyển sang OPEN yêu cầu có suất tương lai và ít nhất một hạng vé. Nếu không gửi ticketTypes, hệ thống kiểm tra các hạng đã lưu. Mã lỗi gồm INVALID_START_TIME và TIER_REQUIRED.
