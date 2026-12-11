package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.booking.HoldTicketRequest;
import huce.fit.ezticket_backend.dto.booking.HoldTicketResponse;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.order.CancelOrderRequest;
import huce.fit.ezticket_backend.dto.order.OrderResponse;
import huce.fit.ezticket_backend.dto.payment.PaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentResponse;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.service.OrdersService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import huce.fit.ezticket_backend.security.Permissions;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class OrdersController {

    private final OrdersService ordersService;

    @PostMapping({"/api/bookings/hold", "/api/orders/hold"})
    @PreAuthorize("hasAuthority('booking.hold')")
    public ResponseEntity<ApiResponse<HoldTicketResponse>> createHold(
            @Valid @RequestBody HoldTicketRequest req,
            Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Giữ vé thành công", ordersService.createHoldOrder(authentication.getName(), req)));
    }

    @GetMapping("/api/orders/my")
    @PreAuthorize("hasAuthority('order.read.own')")
    public ResponseEntity<ApiResponse<Page<OrderResponse>>> listMine(
            @RequestParam(required = false) OrderStatus status,
            @PageableDefault(size = 10, sort = {"createdAt", "id"}, direction = Sort.Direction.DESC) Pageable pageable,
            Authentication authentication) {
        Page<OrderResponse> data = ordersService.listMine(authentication.getName(), status, pageable);
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách đơn hàng thành công", data));
    }

    @GetMapping("/api/orders/{id}")
    @PreAuthorize("hasAnyAuthority('order.read.own', 'order.read.all')")
    public ResponseEntity<ApiResponse<OrderResponse>> getDetail(
            @PathVariable Long id,
            Authentication authentication) {
        OrderResponse data = ordersService.getDetail(id, authentication.getName(), Permissions.has(authentication, "order.read.all"));
        return ResponseEntity.ok(ApiResponse.ok("Lấy chi tiết đơn hàng thành công", data));
    }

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

    @PostMapping("/api/orders/{id}/payment")
    @PreAuthorize("hasAuthority('payment.checkout.own')")
    public ResponseEntity<ApiResponse<PaymentResponse>> pay(
            @PathVariable Long id,
            @Valid @RequestBody PaymentRequest request,
            Authentication authentication) {
        PaymentResponse data = ordersService.payLegacy(id, authentication.getName(), request);
        return ResponseEntity.ok(ApiResponse.ok("Thanh toán thành công", data));
    }

    @GetMapping("/api/admin/orders")
    @PreAuthorize("hasAuthority('order.read.all')")
    public ResponseEntity<ApiResponse<List<OrderResponse>>> listAllOrders() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách đơn hàng thành công", ordersService.listAllOrders()));
    }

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

    @PostMapping("/api/admin/orders/expire-holding")
    @PreAuthorize("hasAuthority('order.expire')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> expireOverdueOrders() {
        int expiredCount = ordersService.expireOverdueHolds();
        return ResponseEntity.ok(ApiResponse.ok(
                "Đã quét và giải phóng " + expiredCount + " đơn giữ chỗ quá hạn",
                Map.of("expiredCount", expiredCount)
        ));
    }

    @GetMapping("/api/admin/orders/summary")
    @PreAuthorize("hasAuthority('order.summary')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getOrdersSummary() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy số liệu đơn hàng thành công", ordersService.getOrdersSummary()));
    }
}
