# Backend EzTicket

Áp dụng cùng [hướng dẫn gốc](../AGENTS.md). Mã Java nằm dưới `src/main/java/huce/fit/ezticket_backend/`. Dùng JDK 21 và Maven Wrapper trong thư mục này.

- Lần theo mapping trong controller tới service thực sự được gọi. Phân biệt OrdersService và service/booking/OrderService, PaymentsService và service/booking/PaymentService.
- Với API, đối chiếu security/SecurityConfig, JwtAuthenticationFilter, @PreAuthorize, Permissions và kiểm tra chủ sở hữu trong service. Cập nhật DTO, OpenAPI và nơi gọi tương ứng. Không trả entity hay thông tin bí mật ra ngoài.
- Với tồn kho, đọc [quy tắc giao dịch](../docs/ai/BUSINESS_RULES.md). Giữ thứ tự khóa, ranh giới transaction, xử lý callback lặp và tác vụ sau commit. Dùng BigDecimal và Clock của ứng dụng.
- Với schema, đối chiếu [bản đồ CSDL](../docs/ai/DATABASE.md), kiểm tra số migration mới nhất trên nhánh đích trước khi chọn số tiếp theo.
- Khi cần kiểm tra, xem [quy ước unit test](../docs/testing/UNIT-TEST-CONVENTIONS.md), [Swagger](SWAGGER.md) và [lệnh CI](../docs/ai/CODING_STANDARDS.md). Dùng môi trường test cô lập.
