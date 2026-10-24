package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.order.CancelOrderRequest;
import huce.fit.ezticket_backend.dto.order.OrderResponse;
import huce.fit.ezticket_backend.service.booking.OrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Xem và hủy đơn hàng. Thanh toán được xử lý riêng qua VNPay hoặc xác nhận vé miễn phí.
 */
@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class OrderController {

    private final OrderService orderService;

    /** POST /api/v1/orders/{id}/cancel — hủy đơn HOLDING và hoàn kho. */
    @PostMapping("/{id}/cancel")
    public ResponseEntity<ApiResponse<OrderResponse>> cancel(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) CancelOrderRequest request,
            Authentication authentication) {
        String reason = request == null ? null : request.getReason();
        OrderResponse data = orderService.cancel(
                id, authentication.getName(), isAdmin(authentication), reason);
        return ResponseEntity.ok(ApiResponse.ok("Hủy đơn thành công", data));
    }

    /** GET /api/v1/orders/my — danh sách đơn của người dùng hiện tại. */
    @GetMapping("/my")
    public ResponseEntity<ApiResponse<Page<OrderResponse>>> listMine(
            @PageableDefault(size = 10) Pageable pageable,
            Authentication authentication) {
        Page<OrderResponse> data = orderService.listMine(authentication.getName(), pageable);
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách đơn hàng thành công", data));
    }

    /** GET /api/v1/orders/{id} — chủ đơn hoặc ADMIN. */
    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<OrderResponse>> getDetail(
            @PathVariable Long id, Authentication authentication) {
        OrderResponse data = orderService.getDetail(
                id, authentication.getName(), isAdmin(authentication));
        return ResponseEntity.ok(ApiResponse.ok("Lấy chi tiết đơn hàng thành công", data));
    }

    private boolean isAdmin(Authentication authentication) {
        return authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
}
