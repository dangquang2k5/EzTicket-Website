package huce.fit.ezticket_backend.controller;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.CheckoutResponse;
import huce.fit.ezticket_backend.dto.payment.CreatePaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentConfigResponse;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.dto.payment.PayosCheckoutResponse;
import huce.fit.ezticket_backend.dto.payment.PayosWebhookResponse;
import huce.fit.ezticket_backend.dto.payment.VnpayIpnResponse;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.service.PaymentsService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import huce.fit.ezticket_backend.security.Permissions;
import org.springframework.security.core.Authentication;
import org.springframework.util.MultiValueMap;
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

    @GetMapping("/config")
    public ApiResponse<PaymentConfigResponse> getConfig() {
        return ApiResponse.ok("Cấu hình thanh toán", paymentsService.getPaymentConfig());
    }

    @PostMapping("/vnpay/orders/{orderId}/checkout")
    @PreAuthorize("hasAuthority('payment.checkout.own')")
    public ApiResponse<CheckoutResponse> createVnpayCheckout(
            @PathVariable Long orderId,
            @Valid @RequestBody(required = false) CreatePaymentRequest request,
            Authentication authentication,
            HttpServletRequest servletRequest) {
        String email = requireEmail(authentication);
        String forwarded = servletRequest.getHeader("X-Forwarded-For");
        String ipAddress = (forwarded != null && !forwarded.isBlank()) ? forwarded : servletRequest.getRemoteAddr();
        return ApiResponse.ok("Tạo URL thanh toán VNPay thành công",
                paymentsService.createVnpayCheckout(orderId, email, request, ipAddress));
    }

    @PostMapping("/payos/orders/{orderId}/checkout")
    @PreAuthorize("hasAuthority('payment.checkout.own')")
    public ApiResponse<PayosCheckoutResponse> createPayosCheckout(
            @PathVariable Long orderId,
            @Valid @RequestBody(required = false) CreatePaymentRequest request,
            Authentication authentication) {
        String email = requireEmail(authentication);
        return ApiResponse.ok("Tạo mã QR VietQR PayOS thành công",
                paymentsService.createPayosCheckout(orderId, email, request));
    }

    @PostMapping("/payos/webhook")
    public ResponseEntity<PayosWebhookResponse> payosWebhook(@RequestBody JsonNode payload) {
        return ResponseEntity.ok(paymentsService.handlePayosWebhook(payload));
    }

    @GetMapping("/payos/return")
    public ResponseEntity<Void> payosReturnRedirect(
            @RequestParam(required = false) Long orderCode,
            @RequestParam(required = false) Long orderId) {
        Long resolvedOrderId = paymentsService.resolvePayosReturnOrder(orderCode, orderId);
        return ResponseEntity.status(HttpStatus.SEE_OTHER)
                .location(paymentsService.payosFrontendReturnLocation(resolvedOrderId))
                .cacheControl(CacheControl.noStore())
                .header("Referrer-Policy", "no-referrer")
                .build();
    }

    @GetMapping("/vnpay/ipn")
    public VnpayIpnResponse vnpayIpn(@RequestParam MultiValueMap<String, String> parameters) {
        return paymentsService.handleVnpayIpn(parameters);
    }

    @GetMapping(value = "/vnpay/return", produces = MediaType.APPLICATION_JSON_VALUE)
    public ApiResponse<PaymentStatusResponse> vnpayReturnJson(@RequestParam MultiValueMap<String, String> parameters) {
        return ApiResponse.ok("Kết quả thanh toán VNPay", paymentsService.handleVnpayReturn(parameters));
    }

    @GetMapping(value = "/vnpay/return", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> vnpayReturnRedirect(@RequestParam MultiValueMap<String, String> parameters) {
        try {
            var result = paymentsService.handleVnpayReturn(parameters);
            return ResponseEntity.status(HttpStatus.SEE_OTHER)
                    .location(paymentsService.vnpayFrontendReturnLocation(result.orderId()))
                    .cacheControl(CacheControl.noStore())
                    .header("Referrer-Policy", "no-referrer")
                    .build();
        } catch (PaymentException invalidReturn) {
            return ResponseEntity.status(invalidReturn.getHttpStatus())
                    .contentType(MediaType.TEXT_HTML)
                    .cacheControl(CacheControl.noStore())
                    .header("Referrer-Policy", "no-referrer")
                    .body("<!doctype html><html lang=\"vi\"><meta charset=\"utf-8\"><title>Kết quả thanh toán</title>"
                            + "<h1>Không xác thực được kết quả thanh toán</h1>"
                            + "<p>Vui lòng mở mục Vé của tôi hoặc liên hệ hỗ trợ để kiểm tra đơn hàng.</p></html>");
        }
    }

    @PostMapping("/orders/{orderId}/checkout")
    @PreAuthorize("hasAnyAuthority('payment.checkout.own', 'payment.mock.all')")
    public ApiResponse<PaymentStatusResponse> checkout(
            @PathVariable Long orderId,
            @RequestParam(required = false, defaultValue = "DEV_PAYMENT") String method,
            @RequestBody(required = false) CheckoutDetailsRequest details,
            Authentication authentication) {
        String email = requireEmail(authentication);
        PaymentStatusResponse res = paymentsService.confirmCheckout(orderId, email, Permissions.has(authentication, "payment.mock.all"), method, details);
        return ApiResponse.ok(res.message() != null ? res.message() : "Thanh toán thành công", res);
    }

    @PostMapping("/mock/orders/{orderId}/checkout")
    @PreAuthorize("hasAnyAuthority('payment.checkout.own', 'payment.mock.all')")
    public ApiResponse<PaymentStatusResponse> mockCheckout(
            @PathVariable Long orderId,
            @RequestParam(required = false, defaultValue = "DEV_BUTTON") String method,
            @RequestBody(required = false) CheckoutDetailsRequest details,
            Authentication authentication) {
        String email = requireEmail(authentication);
        PaymentStatusResponse res = paymentsService.confirmCheckout(orderId, email, Permissions.has(authentication, "payment.mock.all"), method, details);
        return ApiResponse.ok(res.message() != null ? res.message() : "Thanh toán thành công", res);
    }

    @PostMapping("/orders/{orderId}/confirm-free")
    @PreAuthorize("hasAuthority('payment.checkout.own')")
    public ApiResponse<PaymentStatusResponse> confirmFree(
            @PathVariable Long orderId,
            @RequestBody(required = false) CheckoutDetailsRequest details,
            Authentication authentication) {
        String email = requireEmail(authentication);
        return ApiResponse.ok("Xác nhận vé miễn phí", paymentsService.confirmFree(orderId, email, details));
    }

    @GetMapping("/orders/{orderId}")
    @PreAuthorize("hasAnyAuthority('order.read.own', 'order.read.all')")
    public ApiResponse<PaymentStatusResponse> getStatus(
            @PathVariable Long orderId,
            Authentication authentication) {
        String email = requireEmail(authentication);
        boolean canReadAll = Permissions.has(authentication, "order.read.all");
        paymentsService.syncPendingPayos(orderId, email, canReadAll);
        return ApiResponse.ok("Trạng thái thanh toán", paymentsService.getStatus(orderId, email, canReadAll));
    }

    private String requireEmail(Authentication authentication) {
        if (authentication == null || authentication.getName() == null || authentication.getName().isBlank()) {
            throw new PaymentException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Vui lòng đăng nhập.");
        }
        return authentication.getName();
    }
}
