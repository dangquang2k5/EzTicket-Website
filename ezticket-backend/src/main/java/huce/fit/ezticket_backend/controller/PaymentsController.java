package huce.fit.ezticket_backend.controller;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.config.ApiStatus;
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
import huce.fit.ezticket_backend.security.Permissions;
import huce.fit.ezticket_backend.service.PaymentsService;
import io.swagger.v3.oas.annotations.Hidden;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Thanh toán")
@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
public class PaymentsController {

    private final PaymentsService paymentsService;

    @Operation(summary = "Xem các hình thức thanh toán khả dụng",
            description = "Kiểm tra trạng thái từng cổng trước khi tạo liên kết.")
    @GetMapping("/config")
    public ApiResponse<PaymentConfigResponse> getConfig() {
        return ApiResponse.ok("Cấu hình thanh toán", paymentsService.getPaymentConfig());
    }

    @Operation(summary = "Tạo liên kết thanh toán VNPay",
            description = "Chủ đơn cần quyền payment.checkout.own. Khi đã chọn cổng, muốn đổi cổng cần hủy và đặt lại đơn.")
    @ApiStatus(errors = {400, 404, 409, 503})
    @PostMapping(value = "/vnpay/orders/{orderId}/checkout", produces = MediaType.APPLICATION_JSON_VALUE)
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

    @Operation(summary = "Tạo mã thanh toán payOS",
            description = "Chủ đơn cần quyền payment.checkout.own. Một đơn đang chờ chỉ sử dụng một cổng thanh toán.")
    @ApiStatus(errors = {400, 404, 409, 502, 503})
    @PostMapping(value = "/payos/orders/{orderId}/checkout", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('payment.checkout.own')")
    public ApiResponse<PayosCheckoutResponse> createPayosCheckout(
            @PathVariable Long orderId,
            @Valid @RequestBody(required = false) CreatePaymentRequest request,
            Authentication authentication) {
        String email = requireEmail(authentication);
        return ApiResponse.ok("Tạo mã QR VietQR PayOS thành công",
                paymentsService.createPayosCheckout(orderId, email, request));
    }

    @Operation(summary = "Nhận thông báo giao dịch payOS",
            description = "payOS gửi payload có chữ ký. Kết quả xử lý được thể hiện qua success và message.",
            requestBody = @io.swagger.v3.oas.annotations.parameters.RequestBody(required = true,
                    content = @Content(mediaType = "application/json", examples = @ExampleObject(value = """
                        {"code":"00","success":true,"data":{"orderCode":1,"amount":150000,"code":"00"},
                         "signature":"chu-ky-do-payos-gui"}
                        """))))
    @ApiStatus(errors = {400, 503})
    @PostMapping(value = "/payos/webhook", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<PayosWebhookResponse> payosWebhook(@RequestBody JsonNode payload) {
        return ResponseEntity.ok(paymentsService.handlePayosWebhook(payload));
    }

    @Operation(summary = "Quay về trang kết quả payOS",
            description = "Chuyển hướng trình duyệt. Tra cứu trạng thái đơn để xác nhận giao dịch.")
    @ApiStatus(success = 303, errors = {400})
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

    @Operation(summary = "Nhận IPN từ VNPay",
            description = "Nhận nguyên bộ tham số vnp_* có chữ ký của VNPay. Kiểm tra RspCode trong HTTP 200 để biết kết quả xử lý.")
    @GetMapping(value = "/vnpay/ipn", produces = MediaType.APPLICATION_JSON_VALUE)
    public VnpayIpnResponse vnpayIpn(@Parameter(hidden = true) @RequestParam MultiValueMap<String, String> parameters) {
        return paymentsService.handleVnpayIpn(parameters);
    }

    @Operation(summary = "Đọc kết quả trả về từ VNPay",
            description = "Nhận nguyên bộ tham số vnp_* có chữ ký. Với Accept application/json, API trả dữ liệu. Với Accept text/html, trình duyệt nhận chuyển hướng 303 nếu hợp lệ.")
    @ApiStatus(errors = {400, 404, 409, 503})
    @GetMapping(value = "/vnpay/return", produces = MediaType.APPLICATION_JSON_VALUE)
    public ApiResponse<PaymentStatusResponse> vnpayReturnJson(
            @Parameter(hidden = true) @RequestParam MultiValueMap<String, String> parameters) {
        return ApiResponse.ok("Kết quả thanh toán VNPay", paymentsService.handleVnpayReturn(parameters));
    }

    @Hidden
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

    @Operation(summary = "Xác nhận thanh toán thử",
            description = "Chỉ dùng khi bật thanh toán giả lập trong môi trường thử nghiệm. Cần payment.checkout.own hoặc payment.mock.all.")
    @ApiStatus(errors = {400, 404, 409, 503})
    @PostMapping(value = "/orders/{orderId}/checkout", produces = MediaType.APPLICATION_JSON_VALUE)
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

    @Operation(summary = "Mô phỏng thanh toán bằng nút thử",
            description = "Thanh toán giả lập mặc định tắt và luôn bị chặn trên production. Cần payment.checkout.own hoặc payment.mock.all.")
    @ApiStatus(errors = {400, 404, 409, 503})
    @PostMapping(value = "/mock/orders/{orderId}/checkout", produces = MediaType.APPLICATION_JSON_VALUE)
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

    @Operation(summary = "Xác nhận đơn miễn phí",
            description = "Chủ đơn cần payment.checkout.own. Chỉ áp dụng khi tổng tiền bằng 0. Thao tác này phát hành vé thật trong môi trường đang chạy.")
    @ApiStatus(errors = {400, 404, 409, 503})
    @PostMapping(value = "/orders/{orderId}/confirm-free", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('payment.checkout.own')")
    public ApiResponse<PaymentStatusResponse> confirmFree(
            @PathVariable Long orderId,
            @RequestBody(required = false) CheckoutDetailsRequest details,
            Authentication authentication) {
        String email = requireEmail(authentication);
        return ApiResponse.ok("Xác nhận vé miễn phí", paymentsService.confirmFree(orderId, email, details));
    }

    @Operation(summary = "Đọc trạng thái thanh toán",
            description = "Cần order.read.own trên đơn của mình hoặc order.read.all. Hệ thống có thể đồng bộ giao dịch payOS đang chờ.")
    @ApiStatus(errors = {400, 404, 409, 503})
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
