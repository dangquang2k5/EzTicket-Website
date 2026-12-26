package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.config.ApiStatus;
import huce.fit.ezticket_backend.dto.booking.HoldTicketRequest;
import huce.fit.ezticket_backend.dto.booking.HoldTicketResponse;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.order.CancelOrderRequest;
import huce.fit.ezticket_backend.dto.order.OrderResponse;
import huce.fit.ezticket_backend.dto.payment.PaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentResponse;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.security.Permissions;
import huce.fit.ezticket_backend.service.OrdersService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.media.SchemaProperty;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Đặt vé và đơn hàng")
@RestController
@RequestMapping(produces = MediaType.APPLICATION_JSON_VALUE)
@RequiredArgsConstructor
public class OrdersController {

    private static final Set<String> SORT_FIELDS = Set.of(
            "id", "createdAt", "updatedAt", "orderCode", "status", "totalAmount",
            "paidAt", "holdExpiresAt", "paymentStatus", "paymentMethod");

    private final OrdersService ordersService;

    @Operation(summary = "Giữ vé và tạo đơn hàng",
            description = "Cần quyền booking.hold. Dùng ticketTypeId từ tồn vé, tối đa 10 dòng. Lưu orderId và expiresAt để thanh toán. TICKET_BUSY hoặc TICKET_SOLD_OUT trả về 409.")
    @ApiStatus(success = 201, errors = {400, 404, 409, 503})
    @PostMapping({"/api/bookings/hold", "/api/orders/hold"})
    @PreAuthorize("hasAuthority('booking.hold')")
    public ResponseEntity<ApiResponse<HoldTicketResponse>> createHold(
            @Valid @RequestBody HoldTicketRequest req,
            Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Giữ vé thành công", ordersService.createHoldOrder(authentication.getName(), req)));
    }

    @Operation(summary = "Xem đơn hàng của tôi",
            description = "Cần quyền order.read.own. Có thể lọc theo trạng thái. Ví dụ sort=createdAt,desc. Mỗi tiêu chí sort nhận tên trường và hướng asc hoặc desc.")
    @ApiStatus(errors = {400})
    @GetMapping("/api/orders/my")
    @PreAuthorize("hasAuthority('order.read.own')")
    public ResponseEntity<ApiResponse<Page<OrderResponse>>> listMine(
            @RequestParam(required = false) OrderStatus status,
            @ParameterObject @PageableDefault(size = 10, sort = {"createdAt", "id"}, direction = Sort.Direction.DESC) Pageable pageable,
            Authentication authentication) {
        if (pageable.getSort().stream()
                .anyMatch(order -> order.isIgnoreCase() || !SORT_FIELDS.contains(order.getProperty()))) {
            throw BookingException.invalid("INVALID_SORT", "Tiêu chí sắp xếp đơn hàng không hợp lệ.");
        }
        Page<OrderResponse> data = ordersService.listMine(authentication.getName(), status, pageable);
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách đơn hàng thành công", data));
    }

    @Operation(summary = "Xem chi tiết đơn hàng",
            description = "Chủ đơn cần order.read.own. Quyền order.read.all cho phép xem đơn của người khác.")
    @ApiStatus(errors = {400, 404})
    @GetMapping("/api/orders/{id}")
    @PreAuthorize("hasAnyAuthority('order.read.own', 'order.read.all')")
    public ResponseEntity<ApiResponse<OrderResponse>> getDetail(
            @PathVariable Long id,
            Authentication authentication) {
        OrderResponse data = ordersService.getDetail(id, authentication.getName(), Permissions.has(authentication, "order.read.all"));
        return ResponseEntity.ok(ApiResponse.ok("Lấy chi tiết đơn hàng thành công", data));
    }

    @Operation(summary = "Hủy đơn đang giữ",
            description = "Cần quyền order.cancel.own cho đơn của mình hoặc order.cancel.all cho mọi đơn. Vé được trả về kho khi hủy thành công.")
    @ApiStatus(errors = {400, 404, 409, 503})
    @PostMapping("/api/orders/{id}/cancel")
    @PreAuthorize("hasAnyAuthority('order.cancel.own', 'order.cancel.all')")
    public ResponseEntity<ApiResponse<OrderResponse>> cancel(
            @PathVariable Long id,
            @RequestBody(required = false) CancelOrderRequest request,
            Authentication authentication) {
        String reason = request == null ? null : request.getReason();
        OrderResponse data = ordersService.cancelOrder(id, authentication.getName(), Permissions.has(authentication, "order.cancel.all"), reason);
        return ResponseEntity.ok(ApiResponse.ok("Hủy đơn thành công", data));
    }

    @Operation(summary = "Thanh toán qua API tương thích",
            description = "Cần quyền payment.checkout.own. Thanh toán giả lập mặc định tắt. Dùng API cổng thanh toán hoặc xác nhận đơn miễn phí cho luồng thông thường.")
    @ApiStatus(errors = {400, 404, 409, 503})
    @PostMapping("/api/orders/{id}/payment")
    @PreAuthorize("hasAuthority('payment.checkout.own')")
    public ResponseEntity<ApiResponse<PaymentResponse>> pay(
            @PathVariable Long id,
            @Valid @RequestBody PaymentRequest request,
            Authentication authentication) {
        PaymentResponse data = ordersService.payLegacy(id, authentication.getName(), request);
        return ResponseEntity.ok(ApiResponse.ok("Thanh toán thành công", data));
    }

    @Operation(summary = "Liệt kê toàn bộ đơn hàng",
            description = "ADMIN cần quyền order.read.all.")
    @GetMapping("/api/admin/orders")
    @PreAuthorize("hasAuthority('order.read.all')")
    public ResponseEntity<ApiResponse<List<OrderResponse>>> listAllOrders() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách đơn hàng thành công", ordersService.listAllOrders()));
    }

    @Operation(summary = "Hủy đơn giữ chỗ với quyền quản trị",
            description = "ADMIN cần quyền order.cancel.all. Có thể gửi trường reason.",
            requestBody = @io.swagger.v3.oas.annotations.parameters.RequestBody(
                    content = @Content(mediaType = "application/json", schema = @Schema(type = "object"),
                            schemaProperties = @SchemaProperty(name = "reason",
                                    schema = @Schema(type = "string", example = "Khách yêu cầu hủy đơn")))))
    @ApiStatus(errors = {400, 404, 409, 503})
    @PostMapping("/api/admin/orders/{id}/cancel")
    @PreAuthorize("hasAuthority('order.cancel.all')")
    public ResponseEntity<ApiResponse<OrderResponse>> cancelOrderAdmin(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body,
            Authentication authentication) {
        String reason = body != null ? body.getOrDefault("reason", "Admin hủy đơn") : "Admin hủy đơn";
        String adminEmail = authentication != null ? authentication.getName() : "admin@ezticket.vn";
        return ResponseEntity.ok(ApiResponse.ok("Đã hủy đơn giữ chỗ thành công",
                ordersService.cancelOrder(id, adminEmail, true, reason)));
    }

    @Operation(summary = "Gửi lại email xác nhận và vé",
            description = "ADMIN cần quyền order.resend. Chỉ áp dụng cho đơn PAID đã phát hành vé. Có thể chỉ định email nhận.",
            responses = @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
                    description = "Đơn và địa chỉ nhận email",
                    content = @Content(mediaType = "application/json", schema = @Schema(implementation = ApiResponse.class),
                            examples = @ExampleObject(value = """
                                {"success":true,"message":"Đã gửi lại email xác nhận và vé điện tử tới khach@example.test",
                                 "data":{"orderId":3,"orderCode":"EZ-0003","recipientEmail":"khach@example.test","ticketCount":2},
                                 "timestamp":"2026-08-01T09:00:00"}
                                """))),
            requestBody = @io.swagger.v3.oas.annotations.parameters.RequestBody(
                    content = @Content(mediaType = "application/json", schema = @Schema(type = "object"),
                            schemaProperties = @SchemaProperty(name = "email",
                                    schema = @Schema(type = "string", format = "email", example = "khach@example.test")))))
    @ApiStatus(errors = {400, 404, 503})
    @PostMapping("/api/admin/orders/{id}/resend-email")
    @PreAuthorize("hasAuthority('order.resend')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> resendOrderEmail(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body) {
        String email = body != null ? body.get("email") : null;
        Map<String, Object> result = ordersService.resendOrderEmail(id, email);
        return ResponseEntity.ok(ApiResponse.ok(
                "Đã gửi lại email xác nhận và vé điện tử tới " + result.get("recipientEmail"),
                result
        ));
    }

    @Operation(summary = "Giải phóng đơn giữ chỗ quá hạn",
            description = "ADMIN cần quyền order.expire. Kết quả trả về số đơn đã giải phóng.",
            responses = @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
                    description = "Số đơn hết hạn",
                    content = @Content(mediaType = "application/json", schema = @Schema(implementation = ApiResponse.class),
                            examples = @ExampleObject(value = """
                                {"success":true,"message":"Đã quét và giải phóng 2 đơn giữ chỗ quá hạn",
                                 "data":{"expiredCount":2},"timestamp":"2026-08-01T09:00:00"}
                                """))))
    @PostMapping("/api/admin/orders/expire-holding")
    @PreAuthorize("hasAuthority('order.expire')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> expireOverdueOrders() {
        int expiredCount = ordersService.expireOverdueHolds();
        return ResponseEntity.ok(ApiResponse.ok(
                "Đã quét và giải phóng " + expiredCount + " đơn giữ chỗ quá hạn",
                Map.of("expiredCount", expiredCount)
        ));
    }

    @Operation(summary = "Xem tổng hợp đơn hàng",
            description = "ADMIN cần quyền order.summary.",
            responses = @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
                    description = "Số đơn theo trạng thái và doanh thu đơn đã thanh toán",
                    content = @Content(mediaType = "application/json", schema = @Schema(implementation = ApiResponse.class),
                            examples = @ExampleObject(value = """
                                {"success":true,"message":"Lấy số liệu đơn hàng thành công","timestamp":"2026-08-01T09:00:00",
                                 "data":{"total":9,"paid":5,"holding":2,"expired":1,"cancelled":1,"totalRevenue":750000}}
                                """))))
    @GetMapping("/api/admin/orders/summary")
    @PreAuthorize("hasAuthority('order.summary')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getOrdersSummary() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy số liệu đơn hàng thành công", ordersService.getOrdersSummary()));
    }
}
