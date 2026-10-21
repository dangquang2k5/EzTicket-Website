package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.payment.*;
import huce.fit.ezticket_backend.service.payment.VnpayCheckoutService;
import huce.fit.ezticket_backend.service.payment.VnpayNotificationService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/payments")
@RequiredArgsConstructor
public class PaymentController {
    private final VnpayCheckoutService checkout;
    private final VnpayNotificationService notifications;

    @PostMapping("/vnpay/orders/{orderId}/checkout")
    public ApiResponse<CheckoutResponse> create(@PathVariable Long orderId,
            @Valid @RequestBody(required = false) CreatePaymentRequest request,
            Authentication authentication, HttpServletRequest servletRequest) {
        return ApiResponse.ok("Tạo URL thanh toán thành công", checkout.create(
                orderId, authentication.getName(), request, servletRequest.getRemoteAddr()));
    }

    @GetMapping("/vnpay/ipn")
    public VnpayIpnResponse ipn(@RequestParam MultiValueMap<String, String> parameters) {
        return notifications.notify(parameters);
    }

    @GetMapping("/vnpay/return")
    public ApiResponse<PaymentStatusResponse> browserReturn(@RequestParam MultiValueMap<String, String> parameters) {
        return ApiResponse.ok("Kết quả thanh toán", checkout.browserReturn(parameters));
    }

    @GetMapping("/orders/{orderId}")
    public ApiResponse<PaymentStatusResponse> status(@PathVariable Long orderId, Authentication authentication) {
        boolean admin = authentication.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        return ApiResponse.ok("Trạng thái thanh toán", checkout.status(orderId, authentication.getName(), admin));
    }
}
