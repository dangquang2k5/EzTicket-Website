package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.dto.payment.*;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.config.VnpayProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.MultiValueMap;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import java.net.URI;
import org.springframework.web.util.UriComponentsBuilder;

@Service
@RequiredArgsConstructor
public class VnpayCheckoutService {
    private final OrderRepository orders;
    private final VnpayGateway gateway;
    private final Clock bookingClock;
    private final VnpayProperties properties;

    public URI frontendReturnLocation(Long orderId) {
        return UriComponentsBuilder.fromUriString(properties.getResultUrl()).queryParam("order", orderId).build().toUri();
    }

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public CheckoutResponse create(Long orderId, String email, CreatePaymentRequest request, String ipAddress) {
        gateway.requireConfigured();
        Order order = orders.findByIdForUpdate(orderId).orElseThrow(this::notFound);
        if (!order.getUser().getEmail().equals(email)) throw forbidden();
        if (order.getUser().getStatus() != UserStatus.ACTIVE) throw forbidden();
        if (order.getStatus() != OrderStatus.HOLDING) {
            throw new PaymentException(HttpStatus.CONFLICT, "ORDER_NOT_HOLDING", "Đơn hàng không còn ở trạng thái giữ chỗ.");
        }
        LocalDateTime now = LocalDateTime.now(bookingClock);
        if (order.getHoldExpiresAt() == null || !order.getHoldExpiresAt().truncatedTo(ChronoUnit.SECONDS).isAfter(now)) {
            throw new PaymentException(HttpStatus.CONFLICT, "HOLD_EXPIRED", "Thời gian giữ vé đã hết. Vui lòng đặt lại.");
        }
        VnpayGateway.amountInMinorUnits(order.getTotalAmount());
        if (order.getPaymentRequestRef() == null) {
            order.setPaymentRequestRef("EZ" + UUID.randomUUID().toString().replace("-", ""));
            order.setPaymentRequestedAt(now.truncatedTo(ChronoUnit.SECONDS));
            order.setPaymentMethod("VNPAY");
            order.setPaymentStatus(PaymentStatus.PENDING);
        }
        String url = gateway.paymentUrl(order, request, ipAddress);
        return new CheckoutResponse(order.getId(), order.getOrderCode(), order.getPaymentRequestRef(), url,
                order.getHoldExpiresAt().atZone(bookingClock.getZone()).toOffsetDateTime());
    }

    @Transactional(readOnly = true)
    public PaymentStatusResponse status(Long orderId, String email, boolean admin) {
        Order order = orders.findById(orderId).orElseThrow(this::notFound);
        if (!admin && !order.getUser().getEmail().equals(email)) throw forbidden();
        return view(order);
    }

    /** The browser return verifies authenticity, but never changes order/inventory/tickets. */
    @Transactional(readOnly = true)
    public PaymentStatusResponse browserReturn(MultiValueMap<String, String> parameters) {
        VerifiedVnpayNotification notification = gateway.verify(parameters);
        Order order = orders.findByPaymentRequestRef(notification.requestReference()).orElseThrow(this::notFound);
        if (notification.amount() != VnpayGateway.amountInMinorUnits(order.getTotalAmount())) {
            throw new PaymentException(HttpStatus.BAD_REQUEST, "PAYMENT_AMOUNT_MISMATCH", "Số tiền thanh toán không khớp.");
        }
        return view(order);
    }

    private PaymentStatusResponse view(Order order) {
        String message = switch (order.getPaymentStatus() == null ? PaymentStatus.PENDING : order.getPaymentStatus()) {
            case SUCCEEDED -> "Thanh toán thành công, vé đã được phát hành.";
            case FAILED -> "Giao dịch thanh toán không thành công.";
            case REVIEW_REQUIRED -> "Giao dịch cần đối soát. Vui lòng liên hệ hỗ trợ để kiểm tra thanh toán và hoàn tiền nếu cần.";
            case PENDING -> "Đang chờ VNPay xác nhận thanh toán qua IPN.";
        };
        return new PaymentStatusResponse(order.getId(), order.getOrderCode(), order.getStatus(),
                order.getPaymentStatus(), order.getTotalAmount(), message);
    }

    private PaymentException notFound() {
        return new PaymentException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn thanh toán.");
    }
    private PaymentException forbidden() {
        return new PaymentException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền thanh toán hoặc xem đơn này.");
    }
}
