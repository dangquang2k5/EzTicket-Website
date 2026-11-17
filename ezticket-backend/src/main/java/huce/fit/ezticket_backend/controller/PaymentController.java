package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.service.payment.FreeOrderService;
import huce.fit.ezticket_backend.service.payment.MockPaymentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping({"/api/payments", "/api/v1/payments"})
@RequiredArgsConstructor
public class PaymentController {
    private final FreeOrderService freeOrders;
    private final MockPaymentService mockPayments;
    private final OrderRepository orderRepository;

    /** POST /api/payments/orders/{orderId}/checkout — Thanh toán đơn hàng trực tiếp (Dev Test). */
    @PostMapping("/orders/{orderId}/checkout")
    public ApiResponse<PaymentStatusResponse> checkout(
            @PathVariable Long orderId,
            @RequestParam(required = false, defaultValue = "DEV_PAYMENT") String method) {
        return ApiResponse.ok("Thanh toán thành công", mockPayments.confirm(orderId, method));
    }

    /** POST /api/payments/mock/orders/{orderId}/checkout — Alias cho dev mode. */
    @PostMapping("/mock/orders/{orderId}/checkout")
    public ApiResponse<PaymentStatusResponse> mockCheckout(
            @PathVariable Long orderId,
            @RequestParam(required = false, defaultValue = "DEV_BUTTON") String method) {
        return ApiResponse.ok("Thanh toán thành công", mockPayments.confirm(orderId, method));
    }

    /** POST /api/payments/orders/{orderId}/confirm-free — Xác nhận đơn vé 0đ. */
    @PostMapping("/orders/{orderId}/confirm-free")
    public ApiResponse<PaymentStatusResponse> confirmFree(
            @PathVariable Long orderId, Authentication authentication) {
        return ApiResponse.ok("Xác nhận vé miễn phí", freeOrders.confirm(orderId, authentication.getName()));
    }

    /** GET /api/payments/orders/{orderId} — Tra cứu trạng thái thanh toán đơn hàng. */
    @GetMapping("/orders/{orderId}")
    public ApiResponse<PaymentStatusResponse> status(
            @PathVariable Long orderId, Authentication authentication) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new PaymentException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng."));
        if (authentication != null && !authentication.getName().equals(order.getUser().getEmail())
                && authentication.getAuthorities().stream().noneMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()))) {
            throw new PaymentException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền xem đơn này.");
        }
        String msg = order.getStatus() == OrderStatus.PAID
                ? "Thanh toán thành công, vé đã được phát hành."
                : "Đang chờ thanh toán.";
        return ApiResponse.ok("Trạng thái thanh toán", new PaymentStatusResponse(
                order.getId(), order.getOrderCode(), order.getStatus(), order.getPaymentStatus(), order.getTotalAmount(), msg));
    }
}
