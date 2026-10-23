package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.payment.*;
import huce.fit.ezticket_backend.service.payment.VnpayCheckoutService;
import huce.fit.ezticket_backend.service.payment.VnpayNotificationService;
import huce.fit.ezticket_backend.service.payment.FreeOrderService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import huce.fit.ezticket_backend.exception.PaymentException;

@RestController
@RequestMapping("/api/v1/payments")
@RequiredArgsConstructor
public class PaymentController {
    private final VnpayCheckoutService checkout;
    private final VnpayNotificationService notifications;
    private final FreeOrderService freeOrders;

    @PostMapping("/orders/{orderId}/confirm-free")
    public ApiResponse<PaymentStatusResponse> confirmFree(@PathVariable Long orderId, Authentication authentication) {
        return ApiResponse.ok("Xác nhận vé miễn phí", freeOrders.confirm(orderId, authentication.getName()));
    }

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

    @GetMapping(value = "/vnpay/return", produces = MediaType.APPLICATION_JSON_VALUE)
    public ApiResponse<PaymentStatusResponse> browserReturn(@RequestParam MultiValueMap<String, String> parameters) {
        return ApiResponse.ok("Kết quả thanh toán", checkout.browserReturn(parameters));
    }

    @GetMapping(value = "/vnpay/return", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> browserRedirect(@RequestParam MultiValueMap<String, String> parameters) {
        try {
            var result = checkout.browserReturn(parameters);
            return ResponseEntity.status(HttpStatus.SEE_OTHER).location(checkout.frontendReturnLocation(result.orderId()))
                    .cacheControl(CacheControl.noStore()).header("Referrer-Policy", "no-referrer").build();
        } catch (PaymentException invalidReturn) {
            return ResponseEntity.status(invalidReturn.getHttpStatus()).contentType(MediaType.TEXT_HTML)
                    .cacheControl(CacheControl.noStore()).header("Referrer-Policy", "no-referrer")
                    .body("<!doctype html><html lang=\"vi\"><meta charset=\"utf-8\"><title>Kết quả thanh toán</title>"
                            + "<h1>Không xác thực được kết quả thanh toán</h1>"
                            + "<p>Vui lòng mở mục Vé của tôi hoặc liên hệ hỗ trợ để kiểm tra đơn hàng.</p></html>");
        }
    }

    @GetMapping("/orders/{orderId}")
    public ApiResponse<PaymentStatusResponse> status(@PathVariable Long orderId, Authentication authentication) {
        boolean admin = authentication.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        return ApiResponse.ok("Trạng thái thanh toán", checkout.status(orderId, authentication.getName(), admin));
    }
}
