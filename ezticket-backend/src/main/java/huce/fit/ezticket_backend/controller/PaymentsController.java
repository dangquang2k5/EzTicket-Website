package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.service.PaymentsService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
public class PaymentsController {

    private final PaymentsService paymentsService;

    @PostMapping("/orders/{orderId}/checkout")
    public ApiResponse<PaymentStatusResponse> checkout(
            @PathVariable Long orderId,
            @RequestParam(required = false, defaultValue = "DEV_PAYMENT") String method,
            @RequestBody(required = false) CheckoutDetailsRequest details,
            Authentication authentication) {
        String email = requireEmail(authentication);
        PaymentStatusResponse res = paymentsService.confirmCheckout(orderId, email, isAdmin(authentication), method, details);
        return ApiResponse.ok(res.message() != null ? res.message() : "Thanh toán thành công", res);
    }

    @PostMapping("/mock/orders/{orderId}/checkout")
    public ApiResponse<PaymentStatusResponse> mockCheckout(
            @PathVariable Long orderId,
            @RequestParam(required = false, defaultValue = "DEV_BUTTON") String method,
            @RequestBody(required = false) CheckoutDetailsRequest details,
            Authentication authentication) {
        String email = requireEmail(authentication);
        PaymentStatusResponse res = paymentsService.confirmCheckout(orderId, email, isAdmin(authentication), method, details);
        return ApiResponse.ok(res.message() != null ? res.message() : "Thanh toán thành công", res);
    }

    @PostMapping("/orders/{orderId}/confirm-free")
    public ApiResponse<PaymentStatusResponse> confirmFree(
            @PathVariable Long orderId,
            @RequestBody(required = false) CheckoutDetailsRequest details,
            Authentication authentication) {
        String email = requireEmail(authentication);
        return ApiResponse.ok("Xác nhận vé miễn phí", paymentsService.confirmFree(orderId, email, details));
    }

    @GetMapping("/orders/{orderId}")
    public ApiResponse<PaymentStatusResponse> getStatus(
            @PathVariable Long orderId,
            Authentication authentication) {
        String email = requireEmail(authentication);
        return ApiResponse.ok("Trạng thái thanh toán", paymentsService.getStatus(orderId, email, isAdmin(authentication)));
    }

    private String requireEmail(Authentication authentication) {
        if (authentication == null || authentication.getName() == null || authentication.getName().isBlank()) {
            throw new PaymentException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Vui lòng đăng nhập.");
        }
        return authentication.getName();
    }

    private boolean isAdmin(Authentication authentication) {
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
}
