package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.config.PayosProperties;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.CreatePaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PayosCheckoutResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

@Service
@Slf4j
@RequiredArgsConstructor
public class PayosCheckoutService {

    public static final String METHOD_PAYOS = "PAYOS";
    public static final String REQUEST_REF_PREFIX = "PAYOS";

    private final OrderRepository orders;
    private final OrderItemRepository orderItems;
    private final PayosGateway gateway;
    private final Clock bookingClock;
    private final PayosProperties properties;
    private final CheckoutDetailsStore checkoutDetailsStore;
    private final PayosLinkStore payosLinkStore;
    private final TicketInventoryLock inventoryLocks;
    private final PaymentTransactionService transactions;

    public URI frontendReturnLocation(Long orderId) {
        UriComponentsBuilder builder = UriComponentsBuilder.fromUriString(properties.getResultUrl());
        if (orderId != null) {
            builder.queryParam("order", orderId);
        }
        builder.queryParam("provider", "payos");
        return builder.build().toUri();
    }

    public Long resolveOrderIdByPayosOrderCode(Long payosOrderCode) {
        if (payosOrderCode == null || payosOrderCode <= 0) {
            return null;
        }
        return orders.findIdByPaymentRequestRef(toRequestRef(payosOrderCode)).orElse(null);
    }

    @Transactional(rollbackFor = Exception.class, timeout = 20)
    public PayosCheckoutResponse create(Long orderId, String email, CreatePaymentRequest request) {
        gateway.requireConfigured();
        if (!StringUtils.hasText(email)) {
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
        if (order.getPaymentRequestRef() != null && !METHOD_PAYOS.equals(order.getPaymentMethod())) {
            throw PaymentException.providerLocked();
        }
        long expectedAmount = PayosGateway.amountInVnd(order.getTotalAmount());
        if (order.getPaymentRequestRef() != null) {
            // Losing the Redis link must not orphan the original reference used by the webhook.
            return payosLinkStore.get(order.getId())
                    .filter(link -> toRequestRef(link.payosOrderCode()).equals(order.getPaymentRequestRef())
                            && link.amount() == expectedAmount)
                    .orElseThrow(() -> new PaymentException(HttpStatus.CONFLICT, "PAYMENT_LINK_UNAVAILABLE",
                            "Không thể tải lại mã QR. Hãy kiểm tra trạng thái đơn trước khi hủy và đặt lại."));
        }

        CheckoutDetailsRequest details = request == null ? null : request.toCheckoutDetails();
        if (details != null) {
            checkoutDetailsStore.save(order.getId(), details);
        } else {
            details = checkoutDetailsStore.get(order.getId()).orElse(null);
        }

        long payosOrderCode = generatePayosOrderCode(order.getId());
        order.setPaymentRequestRef(toRequestRef(payosOrderCode));
        order.setPaymentRequestedAt(now.truncatedTo(ChronoUnit.SECONDS));
        order.setPaymentMethod(METHOD_PAYOS);
        order.setPaymentStatus(PaymentStatus.PENDING);

        PayosCheckoutResponse created = gateway.createPaymentLink(order, payosOrderCode, details);
        Duration holdRemaining = Duration.between(now, order.getHoldExpiresAt());
        payosLinkStore.save(order.getId(), created, holdRemaining.plusMinutes(5));
        return created;
    }

    /**
     * Queries PayOS directly when an order is still awaiting confirmation so localhost setups without
     * a public webhook URL converge automatically as soon as the bank transfer succeeds.
     */
    public boolean syncIfPending(Long orderId) {
        if (orderId == null || !properties.isReady()) {
            return false;
        }
        return syncOrderIfPending(orders.findById(orderId).orElse(null));
    }

    public boolean syncIfPendingAuthorized(Long orderId, String email, boolean isAdmin) {
        if (orderId == null || !properties.isReady() || !StringUtils.hasText(email)) {
            return false;
        }
        Optional<Order> orderOpt = orders.findByIdWithUser(orderId);
        if (orderOpt.isEmpty()) {
            return false;
        }
        Order order = orderOpt.get();
        if (!isAdmin && !email.equals(order.getUser().getEmail())) {
            return false;
        }
        return syncOrderIfPending(order);
    }

    private boolean syncOrderIfPending(Order order) {
        if (order == null
                || order.getStatus() != OrderStatus.HOLDING
                || !METHOD_PAYOS.equals(order.getPaymentMethod())
                || order.getPaymentStatus() != PaymentStatus.PENDING) {
            return false;
        }
        Long orderId = order.getId();
        Long payosOrderCode = parsePayosOrderCode(order.getPaymentRequestRef());
        if (payosOrderCode == null) {
            return false;
        }
        long expectedAmount;
        try {
            expectedAmount = PayosGateway.amountInVnd(order.getTotalAmount());
        } catch (PaymentException ex) {
            return false;
        }
        try {
            PayosGateway.PayosPaymentStatusInfo info = gateway.getPaymentRequest(payosOrderCode);
            if (!"PAID".equalsIgnoreCase(info.status()) || info.amountPaid() < expectedAmount) {
                return false;
            }
            var ids = orderItems.findTicketTypeIdsByOrderId(orderId);
            if (ids.isEmpty()) {
                return false;
            }
            CheckoutDetailsRequest details = checkoutDetailsStore.get(orderId).orElse(null);
            boolean applied = inventoryLocks.withLocks(ids, () -> transactions.applyPayos(
                    orderId,
                    ids,
                    payosOrderCode,
                    info.amountPaid(),
                    info.transactionReference(),
                    info.paidAt(),
                    true,
                    details));
            if (applied) {
                checkoutDetailsStore.remove(orderId);
                payosLinkStore.remove(orderId);
            }
            return applied;
        } catch (RuntimeException ex) {
            log.warn("Unable to sync PayOS status for orderId={}: {}", orderId, ex.getClass().getSimpleName());
            return false;
        }
    }

    public static String toRequestRef(long payosOrderCode) {
        return REQUEST_REF_PREFIX + payosOrderCode;
    }

    public static Long parsePayosOrderCode(String paymentRequestRef) {
        if (!StringUtils.hasText(paymentRequestRef) || !paymentRequestRef.startsWith(REQUEST_REF_PREFIX)) {
            return null;
        }
        String suffix = paymentRequestRef.substring(REQUEST_REF_PREFIX.length());
        if (suffix.startsWith(":")) {
            suffix = suffix.substring(1);
        }
        try {
            long parsed = Long.parseLong(suffix);
            return parsed > 0 ? parsed : null;
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private long generatePayosOrderCode(Long orderId) {
        long base = Math.max(1L, orderId) * 1_000_000L;
        long suffix = ThreadLocalRandom.current().nextLong(100_000L, 1_000_000L);
        return base + suffix;
    }

    private PaymentException notFound() {
        return new PaymentException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn thanh toán.");
    }

    private PaymentException forbidden() {
        return new PaymentException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền thanh toán hoặc xem đơn này.");
    }
}
