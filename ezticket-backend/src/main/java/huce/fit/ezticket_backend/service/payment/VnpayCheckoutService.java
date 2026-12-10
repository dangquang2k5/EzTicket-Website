package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.config.VnpayProperties;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.CheckoutResponse;
import huce.fit.ezticket_backend.dto.payment.CreatePaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.dto.payment.VnpayIpnResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderRepository;
import java.net.URI;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.MultiValueMap;
import org.springframework.web.util.UriComponentsBuilder;

@Service
@RequiredArgsConstructor
public class VnpayCheckoutService {
    private final OrderRepository orders;
    private final VnpayGateway gateway;
    private final Clock bookingClock;
    private final VnpayProperties properties;
    private final CheckoutDetailsStore checkoutDetailsStore;
    private final VnpayNotificationService notifications;

    public URI frontendReturnLocation(Long orderId) {
        return UriComponentsBuilder.fromUriString(properties.getResultUrl())
                .queryParam("order", orderId)
                .build()
                .toUri();
    }

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public CheckoutResponse create(Long orderId, String email, CreatePaymentRequest request, String ipAddress) {
        gateway.requireConfigured();
        if (email == null || email.isBlank()) {
            throw new PaymentException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Vui lòng đăng nhập.");
        }
        Order order = orders.findByIdForUpdate(orderId).orElseThrow(this::notFound);
        if (!order.getUser().getEmail().equals(email) || order.getUser().getStatus() != UserStatus.ACTIVE) {
            throw forbidden();
        }
        if (order.getStatus() != OrderStatus.HOLDING) {
            throw new PaymentException(HttpStatus.CONFLICT, "ORDER_NOT_HOLDING",
                    "Đơn hàng không còn ở trạng thái giữ chỗ.");
        }
        LocalDateTime now = LocalDateTime.now(bookingClock);
        if (order.getHoldExpiresAt() == null || !order.getHoldExpiresAt().truncatedTo(ChronoUnit.SECONDS).isAfter(now)) {
            throw new PaymentException(HttpStatus.CONFLICT, "HOLD_EXPIRED",
                    "Thời gian giữ vé đã hết. Vui lòng đặt lại.");
        }
        VnpayGateway.amountInMinorUnits(order.getTotalAmount());
        if (order.getPaymentRequestRef() == null) {
            order.setPaymentRequestRef("EZ" + UUID.randomUUID().toString().replace("-", ""));
            order.setPaymentRequestedAt(now.truncatedTo(ChronoUnit.SECONDS));
            order.setPaymentMethod("VNPAY");
            order.setPaymentStatus(PaymentStatus.PENDING);
        } else {
            if (order.getPaymentRequestedAt() == null) {
                order.setPaymentRequestedAt(now.truncatedTo(ChronoUnit.SECONDS));
            }
            if (!"VNPAY".equals(order.getPaymentMethod())) {
                order.setPaymentRequestRef("EZ" + UUID.randomUUID().toString().replace("-", ""));
                order.setPaymentRequestedAt(now.truncatedTo(ChronoUnit.SECONDS));
                order.setPaymentMethod("VNPAY");
                order.setPaymentStatus(PaymentStatus.PENDING);
            }
        }
        CheckoutDetailsRequest details = request == null ? null : request.toCheckoutDetails();
        if (details != null) {
            checkoutDetailsStore.save(order.getId(), details);
        }
        String url = gateway.paymentUrl(order, request, ipAddress);
        return new CheckoutResponse(
                order.getId(),
                order.getOrderCode(),
                order.getPaymentRequestRef(),
                url,
                order.getHoldExpiresAt().atZone(bookingClock.getZone()).toOffsetDateTime());
    }

    /** The browser return verifies authenticity; it only updates DB when allowReturnConfirm is enabled for local dev. */
    public PaymentStatusResponse browserReturn(MultiValueMap<String, String> parameters) {
        VerifiedVnpayNotification notification = gateway.verify(parameters);
        Order order = orders.findByPaymentRequestRef(notification.requestReference()).orElseThrow(this::notFound);
        if (notification.amount() != VnpayGateway.amountInMinorUnits(order.getTotalAmount())) {
            throw new PaymentException(HttpStatus.BAD_REQUEST, "PAYMENT_AMOUNT_MISMATCH",
                    "Số tiền thanh toán không khớp.");
        }
        if (properties.isAllowReturnConfirm() && shouldApplyOnReturn(order)) {
            VnpayIpnResponse ipn = notifications.notify(parameters);
            if ("04".equals(ipn.responseCode())) {
                throw new PaymentException(HttpStatus.BAD_REQUEST, "PAYMENT_AMOUNT_MISMATCH",
                        "Số tiền thanh toán không khớp.");
            }
            if ("97".equals(ipn.responseCode())) {
                throw PaymentException.invalidSignature();
            }
            if (!"00".equals(ipn.responseCode()) && !"02".equals(ipn.responseCode())) {
                throw new PaymentException(HttpStatus.CONFLICT, "PAYMENT_CONFIRM_FAILED",
                        "Không thể xác nhận thanh toán từ phản hồi VNPay. Vui lòng thử lại hoặc kiểm tra đơn hàng.");
            }
            order = orders.findById(order.getId()).orElseThrow(this::notFound);
        }
        return view(order);
    }

    private static boolean shouldApplyOnReturn(Order order) {
        return order.getPaymentStatus() == null
                || order.getPaymentStatus() == PaymentStatus.PENDING
                || order.getPaymentStatus() == PaymentStatus.FAILED;
    }

    private PaymentStatusResponse view(Order order) {
        String message = switch (order.getPaymentStatus() == null ? PaymentStatus.PENDING : order.getPaymentStatus()) {
            case SUCCEEDED -> "Thanh toán thành công, vé đã được phát hành.";
            case FAILED -> "Giao dịch thanh toán không thành công.";
            case REVIEW_REQUIRED -> "Giao dịch cần đối soát. Vui lòng liên hệ hỗ trợ để kiểm tra thanh toán và hoàn tiền nếu cần.";
            case PENDING -> "Đang chờ VNPay xác nhận thanh toán qua IPN.";
        };
        return new PaymentStatusResponse(
                order.getId(),
                order.getOrderCode(),
                order.getStatus(),
                order.getPaymentStatus(),
                order.getTotalAmount(),
                message);
    }

    private PaymentException notFound() {
        return new PaymentException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn thanh toán.");
    }

    private PaymentException forbidden() {
        return new PaymentException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền thanh toán hoặc xem đơn này.");
    }
}
