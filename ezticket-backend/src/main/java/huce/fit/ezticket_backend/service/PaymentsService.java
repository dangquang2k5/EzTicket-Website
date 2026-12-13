package huce.fit.ezticket_backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.config.PayosProperties;
import huce.fit.ezticket_backend.config.VnpayProperties;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.CheckoutResponse;
import huce.fit.ezticket_backend.dto.payment.CreatePaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentConfigResponse;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.dto.payment.PayosCheckoutResponse;
import huce.fit.ezticket_backend.dto.payment.PayosWebhookResponse;
import huce.fit.ezticket_backend.dto.payment.VnpayIpnResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.service.payment.FreeOrderService;
import huce.fit.ezticket_backend.service.payment.MockPaymentService;
import huce.fit.ezticket_backend.service.payment.DemoPaymentPolicy;
import huce.fit.ezticket_backend.service.payment.PayosCheckoutService;
import huce.fit.ezticket_backend.service.payment.PayosWebhookService;
import huce.fit.ezticket_backend.service.payment.VnpayCheckoutService;
import huce.fit.ezticket_backend.service.payment.VnpayNotificationService;
import java.net.URI;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.MultiValueMap;

/**
 * Application Service điều phối nghiệp vụ Thanh toán & Đối soát trạng thái (theo Class Diagram v2),
 * đảm bảo bắt buộc xác thực Chủ đơn hàng / Admin và chạy trong @Transactional để không bị LazyInitializationException.
 */
@Service
@RequiredArgsConstructor(onConstructor_ = @Autowired)
public class PaymentsService {

    private final MockPaymentService mockPayments;
    private final FreeOrderService freeOrders;
    private final OrderRepository orderRepository;
    private final VnpayCheckoutService vnpayCheckout;
    private final VnpayNotificationService vnpayNotifications;
    private final VnpayProperties vnpayProperties;
    private final PayosCheckoutService payosCheckout;
    private final PayosWebhookService payosWebhooks;
    private final PayosProperties payosProperties;
    private final DemoPaymentPolicy demoPayments;

    public PaymentsService(
            MockPaymentService mockPayments,
            FreeOrderService freeOrders,
            OrderRepository orderRepository,
            VnpayCheckoutService vnpayCheckout,
            VnpayNotificationService vnpayNotifications,
            VnpayProperties vnpayProperties) {
        this(mockPayments, freeOrders, orderRepository, vnpayCheckout, vnpayNotifications, vnpayProperties,
                null, null, null, new DemoPaymentPolicy(false));
    }

    public PaymentConfigResponse getPaymentConfig() {
        return new PaymentConfigResponse(
                vnpayProperties.isReady(),
                payosProperties != null && payosProperties.isReady(),
                demoPayments.enabled());
    }

    public PayosCheckoutResponse createPayosCheckout(
            Long orderId,
            String actorEmail,
            CreatePaymentRequest request) {
        if (payosCheckout == null) {
            throw PaymentException.unavailable();
        }
        return payosCheckout.create(orderId, actorEmail, request);
    }

    public PayosWebhookResponse handlePayosWebhook(JsonNode payload) {
        if (payosWebhooks == null) {
            throw PaymentException.unavailable();
        }
        return payosWebhooks.handle(payload);
    }

    public Long resolvePayosReturnOrder(Long payosOrderCode, Long orderId) {
        Long resolved = orderId != null ? orderId : (payosCheckout == null ? null : payosCheckout.resolveOrderIdByPayosOrderCode(payosOrderCode));
        if (resolved != null && payosCheckout != null) {
            payosCheckout.syncIfPending(resolved);
        }
        return resolved;
    }

    public URI payosFrontendReturnLocation(Long orderId) {
        if (payosCheckout == null) {
            throw PaymentException.unavailable();
        }
        return payosCheckout.frontendReturnLocation(orderId);
    }

    public void syncPendingPayos(Long orderId, String email, boolean isAdmin) {
        if (payosCheckout != null && payosProperties != null && payosProperties.isReady()) {
            payosCheckout.syncIfPendingAuthorized(orderId, email, isAdmin);
        }
    }

    public CheckoutResponse createVnpayCheckout(
            Long orderId,
            String actorEmail,
            CreatePaymentRequest request,
            String ipAddress) {
        return vnpayCheckout.create(orderId, actorEmail, request, ipAddress);
    }

    public VnpayIpnResponse handleVnpayIpn(MultiValueMap<String, String> parameters) {
        return vnpayNotifications.notify(parameters);
    }

    public PaymentStatusResponse handleVnpayReturn(MultiValueMap<String, String> parameters) {
        return vnpayCheckout.browserReturn(parameters);
    }

    public URI vnpayFrontendReturnLocation(Long orderId) {
        return vnpayCheckout.frontendReturnLocation(orderId);
    }

    public PaymentStatusResponse confirmCheckout(Long orderId, String actorEmail, boolean isAdmin, String method) {
        return confirmCheckout(orderId, actorEmail, isAdmin, method, null);
    }

    public PaymentStatusResponse confirmCheckout(
            Long orderId,
            String actorEmail,
            boolean isAdmin,
            String method,
            CheckoutDetailsRequest details) {
        if (actorEmail == null || actorEmail.isBlank()) {
            throw new PaymentException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Vui lòng đăng nhập.");
        }
        String normalizedMethod = normalizePaymentMethod(method);
        return mockPayments.confirm(orderId, actorEmail, isAdmin, normalizedMethod, details);
    }

    private static String normalizePaymentMethod(String method) {
        if (method == null || method.isBlank()) {
            return "DEV_PAYMENT";
        }
        String trimmed = method.trim();
        if (trimmed.length() > 30) {
            throw new PaymentException(HttpStatus.BAD_REQUEST, "INVALID_PAYMENT_METHOD",
                    "Phương thức thanh toán tối đa 30 ký tự.");
        }
        return trimmed;
    }

    public PaymentStatusResponse confirmFree(Long orderId, String email) {
        return confirmFree(orderId, email, null);
    }

    public PaymentStatusResponse confirmFree(Long orderId, String email, CheckoutDetailsRequest details) {
        if (email == null || email.isBlank()) {
            throw new PaymentException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Vui lòng đăng nhập.");
        }
        return freeOrders.confirm(orderId, email, details);
    }

    @Transactional(readOnly = true)
    public PaymentStatusResponse getStatus(Long orderId, String email, boolean isAdmin) {
        if (email == null || email.isBlank()) {
            throw new PaymentException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Vui lòng đăng nhập.");
        }
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new PaymentException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng."));
        if (!isAdmin && !email.equals(order.getUser().getEmail())) {
            throw new PaymentException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền xem đơn này.");
        }
        String msg;
        if (order.getPaymentStatus() == PaymentStatus.REVIEW_REQUIRED) {
            msg = "Giao dịch cần đối soát. Vui lòng liên hệ hỗ trợ để kiểm tra thanh toán và hoàn tiền nếu cần.";
        } else if (order.getPaymentStatus() == PaymentStatus.FAILED) {
            msg = "Giao dịch thanh toán không thành công.";
        } else {
            msg = switch (order.getStatus()) {
                case PAID -> "Thanh toán thành công, vé đã được phát hành.";
                case EXPIRED -> "Đơn giữ chỗ đã hết hạn.";
                case CANCELLED -> "Đơn hàng đã bị hủy.";
                default -> "Đang chờ xác nhận thanh toán.";
            };
        }
        return new PaymentStatusResponse(
                order.getId(),
                order.getOrderCode(),
                order.getStatus(),
                order.getPaymentStatus(),
                order.getTotalAmount(),
                msg
        );
    }
}
