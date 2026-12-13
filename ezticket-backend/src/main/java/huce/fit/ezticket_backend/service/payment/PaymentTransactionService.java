package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentResponse;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.dto.payment.VnpayIpnResponse;
import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.event.OrderPaidEvent;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.*;
import huce.fit.ezticket_backend.service.TicketsService;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Called through a separate Spring proxy, inside the inventory Redis locks. */
@Service
@RequiredArgsConstructor
public class PaymentTransactionService {
    private final OrderRepository orders;
    private final OrderItemRepository orderItems;
    private final TicketTypeRepository ticketTypes;
    private final TicketRepository tickets;
    private final TicketsService ticketsService;
    private final ReservationStore reservations;
    private final ApplicationEventPublisher events;
    private final Clock bookingClock;
    private final DemoPaymentPolicy demoPayments;

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public VnpayIpnResponse apply(Long orderId, List<Long> expectedTypeIds, VerifiedVnpayNotification notification) {
        return apply(orderId, expectedTypeIds, notification, null);
    }

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public VnpayIpnResponse apply(
            Long orderId,
            List<Long> expectedTypeIds,
            VerifiedVnpayNotification notification,
            CheckoutDetailsRequest details) {
        // Same sorted order as SCRUM-21. The database guard survives lost Redis locks/restarts.
        Map<Long, TicketType> locked = lockTypes(expectedTypeIds);
        Order order = orders.findByIdForUpdate(orderId).orElseThrow(PaymentException::invalidNotification);
        if (!notification.requestReference().equals(order.getPaymentRequestRef())
                || !"VNPAY".equals(order.getPaymentMethod())) {
            throw PaymentException.invalidNotification();
        }
        if (notification.amount() != VnpayGateway.amountInMinorUnits(order.getTotalAmount())) {
            return VnpayIpnResponse.wrongAmount();
        }
        // Allow up to 5 minutes of clock skew between host and VNPay servers (symmetric with VnpayGateway).
        if (notification.payDate() != null && (order.getPaymentRequestedAt() == null
                || notification.payDate().isBefore(order.getPaymentRequestedAt().minusMinutes(5)))) {
            throw PaymentException.invalidNotification();
        }

        if (order.getPaymentStatus() == PaymentStatus.SUCCEEDED
                || order.getPaymentStatus() == PaymentStatus.REVIEW_REQUIRED) {
            if (order.getPaymentStatus() == PaymentStatus.REVIEW_REQUIRED
                    && order.getPaymentRef() == null
                    && notification.successful()) {
                recordPaymentReference(order, notification);
                order.setPaymentResponseCode(notification.responseCode());
                order.setPaymentTransactionStatus(notification.transactionStatus());
                return VnpayIpnResponse.accepted();
            }
            // A different successful bank transaction must never overwrite the first payment reference.
            if (notification.successful() && !notification.paymentReference().equals(order.getPaymentRef())) {
                throw PaymentException.invalidNotification();
            }
            return VnpayIpnResponse.duplicate();
        }
        if (order.getPaymentStatus() == PaymentStatus.FAILED && !notification.successful()) {
            return VnpayIpnResponse.duplicate();
        }
        if (order.getPaymentStatus() != PaymentStatus.PENDING && order.getPaymentStatus() != PaymentStatus.FAILED) {
            throw PaymentException.invalidNotification();
        }

        List<OrderItem> lines = orderItems.findByOrderId(orderId);
        SortedMap<Long, Long> quantities = validateLines(order, lines, locked.keySet());
        // Read time after *all* DB locks: a request may have waited while the hold expired.
        LocalDateTime now = LocalDateTime.now(bookingClock);
        order.setPaymentResponseCode(notification.responseCode());
        order.setPaymentTransactionStatus(notification.transactionStatus());
        if (!notification.successful()) {
            order.setPaymentStatus(notification.needsReview() ? PaymentStatus.REVIEW_REQUIRED : PaymentStatus.FAILED);
            if (notification.needsReview() && notification.hasTransactionNumber()) {
                recordPaymentReference(order, notification);
            }
            if (order.getStatus() == OrderStatus.HOLDING) {
                order.setStatus(order.getHoldExpiresAt() != null && !order.getHoldExpiresAt().isAfter(now)
                        ? OrderStatus.EXPIRED
                        : OrderStatus.CANCELLED);
            }
            removeMarkerAfterCommit(orderId);
            publishInventory(locked.values(), "RESERVATION_RELEASED");
            return VnpayIpnResponse.accepted();
        }

        recordPaymentReference(order, notification);
        if (!canFulfill(order, quantities, locked, now)) {
            // A real payment after hold expiry cannot consume another buyer's reservation.
            // Persist the financial fact so it can be reconciled/refunded instead of losing it.
            order.setPaymentStatus(PaymentStatus.REVIEW_REQUIRED);
            if (order.getStatus() == OrderStatus.HOLDING) {
                order.setStatus(order.getHoldExpiresAt() != null && !order.getHoldExpiresAt().isAfter(now)
                        ? OrderStatus.EXPIRED
                        : OrderStatus.CANCELLED);
            }
            removeMarkerAfterCommit(orderId);
            publishInventory(locked.values(), "RESERVATION_RELEASED");
            return VnpayIpnResponse.accepted();
        }

        backfillUserPhoneIfEmpty(order.getUser(), details);
        completeOrder(order, quantities, locked, "PAYMENT_SUCCEEDED", details);
        return VnpayIpnResponse.accepted();
    }

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public boolean applyPayos(
            Long orderId,
            List<Long> expectedTypeIds,
            long payosOrderCode,
            long paidAmountVnd,
            String paymentReference,
            LocalDateTime paidAt,
            boolean successful,
            CheckoutDetailsRequest details) {
        Map<Long, TicketType> locked = lockTypes(expectedTypeIds);
        Order order = orders.findByIdForUpdate(orderId).orElseThrow(PaymentException::invalidNotification);
        String expectedRequestRef = PayosCheckoutService.toRequestRef(payosOrderCode);
        if (!expectedRequestRef.equals(order.getPaymentRequestRef())
                || !PayosCheckoutService.METHOD_PAYOS.equals(order.getPaymentMethod())) {
            throw PaymentException.invalidNotification();
        }
        long expectedAmount = PayosGateway.amountInVnd(order.getTotalAmount());
        if (successful && paidAmountVnd < expectedAmount) {
            throw new PaymentException(HttpStatus.BAD_REQUEST, "PAYMENT_AMOUNT_MISMATCH",
                    "Số tiền thanh toán PayOS không đủ so với đơn hàng.");
        }
        if (paidAt != null && (order.getPaymentRequestedAt() == null
                || paidAt.isBefore(order.getPaymentRequestedAt().minusMinutes(5)))) {
            throw PaymentException.invalidNotification();
        }

        String normalizedRef = normalizePayosReference(payosOrderCode, paymentReference);
        if (order.getPaymentStatus() == PaymentStatus.SUCCEEDED
                || order.getPaymentStatus() == PaymentStatus.REVIEW_REQUIRED) {
            if (order.getPaymentStatus() == PaymentStatus.REVIEW_REQUIRED
                    && order.getPaymentRef() == null
                    && successful) {
                recordPayosReference(order, normalizedRef, paidAt);
                order.setPaymentResponseCode("00");
                order.setPaymentTransactionStatus("PAID");
                return true;
            }
            return false;
        }
        if (order.getPaymentStatus() != PaymentStatus.PENDING && order.getPaymentStatus() != PaymentStatus.FAILED) {
            throw PaymentException.invalidNotification();
        }

        List<OrderItem> lines = orderItems.findByOrderId(orderId);
        SortedMap<Long, Long> quantities = validateLines(order, lines, locked.keySet());
        LocalDateTime now = LocalDateTime.now(bookingClock);
        order.setPaymentResponseCode(successful ? "00" : "01");
        order.setPaymentTransactionStatus(successful ? "PAID" : "FAILED");

        if (!successful) {
            order.setPaymentStatus(PaymentStatus.FAILED);
            if (order.getStatus() == OrderStatus.HOLDING) {
                order.setStatus(order.getHoldExpiresAt() != null && !order.getHoldExpiresAt().isAfter(now)
                        ? OrderStatus.EXPIRED
                        : OrderStatus.CANCELLED);
            }
            removeMarkerAfterCommit(orderId);
            publishInventory(locked.values(), "RESERVATION_RELEASED");
            return true;
        }

        recordPayosReference(order, normalizedRef, paidAt != null ? paidAt : now);
        if (!canFulfill(order, quantities, locked, now)) {
            order.setPaymentStatus(PaymentStatus.REVIEW_REQUIRED);
            if (order.getStatus() == OrderStatus.HOLDING) {
                order.setStatus(order.getHoldExpiresAt() != null && !order.getHoldExpiresAt().isAfter(now)
                        ? OrderStatus.EXPIRED
                        : OrderStatus.CANCELLED);
            }
            removeMarkerAfterCommit(orderId);
            publishInventory(locked.values(), "RESERVATION_RELEASED");
            return true;
        }

        backfillUserPhoneIfEmpty(order.getUser(), details);
        completeOrder(order, quantities, locked, "PAYMENT_SUCCEEDED", details);
        return true;
    }

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public PaymentStatusResponse confirmFree(Long orderId, List<Long> expectedTypeIds, String email) {
        return confirmFree(orderId, expectedTypeIds, email, null);
    }

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public PaymentStatusResponse confirmFree(
            Long orderId,
            List<Long> expectedTypeIds,
            String email,
            CheckoutDetailsRequest details) {
        var locked = lockTypes(expectedTypeIds);
        var order = orders.findByIdForUpdate(orderId).orElseThrow(() ->
                new PaymentException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng."));
        if (!order.getUser().getEmail().equals(email) || order.getUser().getStatus() != UserStatus.ACTIVE) {
            throw new PaymentException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền xác nhận đơn này.");
        }
        if (order.getTotalAmount().signum() != 0) {
            throw new PaymentException(HttpStatus.BAD_REQUEST, "NOT_FREE_ORDER", "Chỉ xác nhận miễn phí cho đơn có tổng tiền bằng 0.");
        }
        if (!(order.getStatus() == OrderStatus.PAID && order.getPaymentStatus() == PaymentStatus.SUCCEEDED
                && "FREE".equals(order.getPaymentMethod()))) {
            if (order.getStatus() != OrderStatus.HOLDING || order.getPaymentRequestRef() != null) {
                throw new PaymentException(HttpStatus.CONFLICT, "ORDER_NOT_HOLDING", "Đơn không còn ở trạng thái giữ chỗ.");
            }
            var quantities = validateLines(order, orderItems.findByOrderId(orderId), locked.keySet());
            var now = LocalDateTime.now(bookingClock);
            if (!canFulfill(order, quantities, locked, now)) {
                throw new PaymentException(HttpStatus.CONFLICT, "FREE_ORDER_UNAVAILABLE", "Đơn đã hết hạn giữ chỗ hoặc suất diễn không còn khả dụng.");
            }
            backfillUserPhoneIfEmpty(order.getUser(), details);
            order.setPaymentMethod("FREE");
            order.setPaidAt(now);
            completeOrder(order, quantities, locked, "FREE_ORDER_CONFIRMED", details);
        }
        return new PaymentStatusResponse(orderId, order.getOrderCode(), order.getStatus(), order.getPaymentStatus(),
                order.getTotalAmount(), "Đặt vé miễn phí thành công, vé đã được phát hành.");
    }

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public PaymentStatusResponse confirmMock(Long orderId, List<Long> expectedTypeIds, String paymentMethod) {
        return confirmMockInternal(orderId, expectedTypeIds, null, true, paymentMethod, false, null);
    }

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public PaymentStatusResponse confirmMock(
            Long orderId,
            List<Long> expectedTypeIds,
            String actorEmail,
            boolean isAdmin,
            String paymentMethod) {
        return confirmMockInternal(orderId, expectedTypeIds, actorEmail, isAdmin, paymentMethod, true, null);
    }

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public PaymentStatusResponse confirmMock(
            Long orderId,
            List<Long> expectedTypeIds,
            String actorEmail,
            boolean isAdmin,
            String paymentMethod,
            CheckoutDetailsRequest details) {
        return confirmMockInternal(orderId, expectedTypeIds, actorEmail, isAdmin, paymentMethod, true, details);
    }

    private PaymentStatusResponse confirmMockInternal(
            Long orderId,
            List<Long> expectedTypeIds,
            String actorEmail,
            boolean isAdmin,
            String paymentMethod,
            boolean enforceActor,
            CheckoutDetailsRequest details) {
        demoPayments.requireEnabled();
        String normalizedMethod = normalizePaymentMethod(paymentMethod);
        var locked = lockTypes(expectedTypeIds);
        var order = orders.findByIdForUpdate(orderId).orElseThrow(() ->
                new PaymentException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng."));
        if (enforceActor) {
            if (actorEmail == null || actorEmail.isBlank()) {
                throw new PaymentException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Vui lòng đăng nhập.");
            }
            boolean isOwner = order.getUser().getEmail().equals(actorEmail)
                    && order.getUser().getStatus() == UserStatus.ACTIVE;
            if (!isAdmin && !isOwner) {
                throw new PaymentException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền xác nhận thanh toán đơn hàng này.");
            }
        }
        if (order.getStatus() == OrderStatus.PAID && order.getPaymentStatus() == PaymentStatus.SUCCEEDED) {
            return new PaymentStatusResponse(orderId, order.getOrderCode(), order.getStatus(), order.getPaymentStatus(),
                    order.getTotalAmount(), "Đơn hàng đã được thanh toán trước đó.");
        }
        if (order.getStatus() != OrderStatus.HOLDING) {
            throw new PaymentException(HttpStatus.CONFLICT, "ORDER_NOT_HOLDING", "Đơn không còn ở trạng thái giữ chỗ.");
        }
        if (order.getPaymentRequestRef() != null) {
            throw PaymentException.providerLocked();
        }
        var quantities = validateLines(order, orderItems.findByOrderId(orderId), locked.keySet());
        var now = LocalDateTime.now(bookingClock);
        if (!canFulfill(order, quantities, locked, now)) {
            order.setPaymentMethod(normalizedMethod);
            order.setPaymentRef("PAY-" + System.currentTimeMillis() + "-" + order.getId());
            order.setPaymentStatus(PaymentStatus.REVIEW_REQUIRED);
            order.setStatus(OrderStatus.EXPIRED);
            order.setPaidAt(now);
            removeMarkerAfterCommit(orderId);
            publishInventory(locked.values(), "HOLD_EXPIRED");
            return new PaymentStatusResponse(orderId, order.getOrderCode(), order.getStatus(), order.getPaymentStatus(),
                    order.getTotalAmount(), "Đơn đã hết hạn giữ chỗ hoặc suất diễn không còn khả dụng, chuyển sang chờ xử lý.");
        }
        backfillUserPhoneIfEmpty(order.getUser(), details);
        order.setPaymentMethod(normalizedMethod);
        order.setPaymentRef("PAY-" + System.currentTimeMillis() + "-" + order.getId());
        order.setPaidAt(now);
        completeOrder(order, quantities, locked, "PAYMENT_SUCCEEDED", details);
        return new PaymentStatusResponse(orderId, order.getOrderCode(), order.getStatus(), order.getPaymentStatus(),
                order.getTotalAmount(), "Thanh toán thành công, vé đã được phát hành.");
    }

    /**
     * Đồng bộ luồng POST /api/orders/{id}/payment (C-04):
     * Khóa vé theo đúng thứ tự, sinh vé đồng bộ trong cùng transaction, xóa marker Redis chuẩn ReservationStore,
     * bắn OrderPaidEvent (sinh PDF + gửi Email) và phát InventoryChangedEvent.
     */
    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public PaymentResponse payOrder(Long orderId, List<Long> expectedTypeIds, String email, String paymentMethod) {
        demoPayments.requireEnabled();
        var locked = lockTypesForBooking(expectedTypeIds);
        var order = orders.findByIdForUpdate(orderId).orElseThrow(BookingException::orderNotFound);
        if (!order.getUser().getEmail().equals(email) || order.getUser().getStatus() != UserStatus.ACTIVE) {
            throw BookingException.forbidden();
        }
        if (order.getStatus() != OrderStatus.HOLDING) {
            throw BookingException.invalidOrderStatus(
                    "Đơn hàng không ở trạng thái giữ chỗ (hiện tại: " + order.getStatus() + ")");
        }
        if (order.getPaymentRequestRef() != null) {
            throw PaymentException.providerLocked();
        }
        LocalDateTime now = LocalDateTime.now(bookingClock);
        if (order.getHoldExpiresAt() == null || !order.getHoldExpiresAt().isAfter(now)) {
            throw BookingException.holdExpired();
        }

        var quantities = validateLines(order, orderItems.findByOrderId(orderId), locked.keySet());
        for (var entry : quantities.entrySet()) {
            TicketType type = locked.get(entry.getKey());
            if (type.getEvent().getStatus() != EventStatus.OPEN) {
                throw BookingException.eventNotOpen();
            }
            if (type.getShowing().getStatus() != ShowingStatus.OPEN
                    || type.getShowing().getStartTime() == null
                    || !type.getShowing().getStartTime().isAfter(now)) {
                throw BookingException.invalid("SHOWING_NOT_OPEN", "Suất diễn không còn mở bán.");
            }
            if (type.getStatus() == TicketTypeStatus.CLOSED) {
                throw BookingException.invalid("TICKET_TYPE_CLOSED", "Hạng vé đã ngừng bán.");
            }
            if (type.getStatus() == TicketTypeStatus.SOLD_OUT) {
                throw BookingException.soldOut();
            }
            long heldByOthers = Math.max(0L, orderItems.heldQuantity(type.getId(), now) - entry.getValue());
            int sold = type.getSoldQuantity() == null ? 0 : type.getSoldQuantity();
            long afterSale = (long) sold + entry.getValue();
            if (afterSale + heldByOthers > type.getTotalQuantity()) {
                throw BookingException.soldOut();
            }
        }

        order.setPaidAt(now);
        order.setPaymentMethod(paymentMethod);
        order.setPaymentRef("PAY-" + order.getOrderCode());
        List<Ticket> issued = completeOrderAndReturnTickets(order, quantities, locked, "PAYMENT_SUCCEEDED");

        List<PaymentResponse.TicketSummary> summaries = issued.stream()
                .map(t -> PaymentResponse.TicketSummary.builder()
                        .code(t.getTicketCode())
                        .qrContent(t.getQrPayload() + "." + t.getQrSignature())
                        .status(t.getStatus().name())
                        .build())
                .toList();

        return PaymentResponse.builder()
                .orderId(orderId)
                .orderCode(order.getOrderCode())
                .status(OrderStatus.PAID.name())
                .totalAmount(order.getTotalAmount())
                .transactionId(order.getPaymentRef())
                .paidAt(now)
                .tickets(summaries)
                .build();
    }

    private Map<Long, TicketType> lockTypes(List<Long> ids) {
        Map<Long, TicketType> locked = new TreeMap<>();
        for (Long id : ids.stream().distinct().sorted().toList()) {
            locked.put(id, ticketTypes.findByIdForUpdate(id).orElseThrow(() ->
                    new PaymentException(HttpStatus.NOT_FOUND, "TICKET_TYPE_NOT_FOUND", "Không tìm thấy loại vé.")));
        }
        return locked;
    }

    private Map<Long, TicketType> lockTypesForBooking(List<Long> ids) {
        Map<Long, TicketType> locked = new TreeMap<>();
        for (Long id : ids.stream().distinct().sorted().toList()) {
            locked.put(id, ticketTypes.findByIdForUpdate(id).orElseThrow(BookingException::ticketTypeNotFound));
        }
        return locked;
    }

    private boolean canFulfill(Order order, SortedMap<Long, Long> quantities,
                               Map<Long, TicketType> locked, LocalDateTime now) {
        if (order.getStatus() != OrderStatus.HOLDING || order.getHoldExpiresAt() == null
                || !order.getHoldExpiresAt().isAfter(now)) return false;
        for (var entry : quantities.entrySet()) {
            TicketType type = locked.get(entry.getKey());
            long heldByOthers = orderItems.heldQuantity(type.getId(), now) - entry.getValue();
            long afterSale = (long) type.getSoldQuantity() + entry.getValue();
            if (heldByOthers < 0 || afterSale > type.getTotalQuantity()
                    || afterSale + heldByOthers > type.getTotalQuantity()
                    || type.getStatus() != TicketTypeStatus.OPEN
                    || type.getEvent().getStatus() != EventStatus.OPEN
                    || type.getShowing().getStatus() != ShowingStatus.OPEN
                    || !type.getShowing().getStartTime().isAfter(now)) return false;
        }
        return true;
    }

    private void completeOrder(Order order, SortedMap<Long, Long> quantities,
                               Map<Long, TicketType> locked, String reason, CheckoutDetailsRequest details) {
        completeOrderAndReturnTickets(order, quantities, locked, reason, details);
    }

    private List<Ticket> completeOrderAndReturnTickets(Order order, SortedMap<Long, Long> quantities,
                                                       Map<Long, TicketType> locked, String reason) {
        return completeOrderAndReturnTickets(order, quantities, locked, reason, null);
    }

    private List<Ticket> completeOrderAndReturnTickets(Order order, SortedMap<Long, Long> quantities,
                                                       Map<Long, TicketType> locked, String reason,
                                                       CheckoutDetailsRequest details) {
        for (var entry : quantities.entrySet()) {
            TicketType type = locked.get(entry.getKey());
            int sold = Math.toIntExact(type.getSoldQuantity() + entry.getValue());
            type.setSoldQuantity(sold);
            if (sold == type.getTotalQuantity()) type.setStatus(TicketTypeStatus.SOLD_OUT);
        }
        order.setStatus(OrderStatus.PAID);
        order.setPaymentStatus(PaymentStatus.SUCCEEDED);
        // REQUIRED joins this transaction: QR/signing/insert failures roll back order and stock too.
        boolean hasCustomHolders = details != null
                && ((details.holderNames() != null && details.holderNames().stream().anyMatch(s -> s != null && !s.isBlank()))
                || (details.buyerName() != null && !details.buyerName().isBlank()));
        List<Ticket> issued = hasCustomHolders
                ? ticketsService.generateTickets(order.getId(), details.holderNames(), details.buyerName())
                : ticketsService.generateTickets(order.getId());
        long expected = quantities.values().stream().mapToLong(Long::longValue).sum();
        if (issued.size() != expected) throw new IllegalStateException("Incomplete ticket issuance");
        tickets.flush();
        removeMarkerAfterCommit(order.getId());
        String customEmail = details != null && details.buyerEmail() != null && details.buyerEmail().trim().contains("@")
                ? details.buyerEmail().trim()
                : null;
        String customName = details != null && details.buyerName() != null && !details.buyerName().isBlank()
                ? details.buyerName().trim()
                : null;
        events.publishEvent(new OrderPaidEvent(order.getId(), customEmail, customName));
        publishInventory(locked.values(), reason);
        return issued;
    }

    private void backfillUserPhoneIfEmpty(User user, CheckoutDetailsRequest details) {
        if (user == null || details == null || details.buyerPhone() == null) return;
        String phone = details.buyerPhone().trim();
        if (!phone.isBlank() && phone.length() <= 20 && (user.getPhone() == null || user.getPhone().isBlank())) {
            user.setPhone(phone);
        }
    }

    private void publishInventory(Collection<TicketType> types, String reason) {
        Set<Long> eventIds = new HashSet<>();
        types.forEach(type -> eventIds.add(type.getEvent().getId()));
        events.publishEvent(new InventoryChangedEvent(eventIds, reason));
    }

    private SortedMap<Long, Long> validateLines(Order order, List<OrderItem> lines, Set<Long> lockedIds) {
        if (lines.isEmpty()) throw new IllegalStateException("Payment order has no items");
        SortedMap<Long, Long> quantities = new TreeMap<>();
        BigDecimal total = BigDecimal.ZERO;
        Long showingId = lines.getFirst().getTicketType().getShowing().getId();
        for (OrderItem line : lines) {
            if (line.getQuantity() == null || line.getQuantity() <= 0 || line.getUnitPrice() == null
                    || line.getUnitPrice().signum() < 0 || line.getSubtotal() == null
                    || line.getUnitPrice().multiply(BigDecimal.valueOf(line.getQuantity())).compareTo(line.getSubtotal()) != 0) {
                throw new IllegalStateException("Invalid order price snapshot");
            }
            if (!showingId.equals(line.getTicketType().getShowing().getId())) {
                throw new IllegalStateException("Order contains multiple showings");
            }
            quantities.merge(line.getTicketType().getId(), line.getQuantity().longValue(), Math::addExact);
            total = total.add(line.getSubtotal());
        }
        if (!quantities.keySet().equals(lockedIds) || total.compareTo(order.getTotalAmount()) != 0) {
            throw new IllegalStateException("Order changed during payment");
        }
        return quantities;
    }

    private static String normalizePaymentMethod(String paymentMethod) {
        if (paymentMethod == null || paymentMethod.isBlank()) {
            return "DEV_PAYMENT";
        }
        String trimmed = paymentMethod.trim();
        if (trimmed.length() > 30) {
            throw new PaymentException(HttpStatus.BAD_REQUEST, "INVALID_PAYMENT_METHOD",
                    "Phương thức thanh toán tối đa 30 ký tự.");
        }
        return trimmed;
    }

    private void removeMarkerAfterCommit(Long orderId) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { reservations.remove(orderId); }
        });
    }

    private void recordPaymentReference(Order order, VerifiedVnpayNotification notification) {
        if (orders.existsByPaymentRef(notification.paymentReference())) {
            throw PaymentException.invalidNotification();
        }
        order.setPaymentRef(notification.paymentReference());
        order.setPaidAt(notification.payDate());
    }

    private static String normalizePayosReference(long payosOrderCode, String paymentReference) {
        if (paymentReference == null || paymentReference.isBlank()) {
            return PayosCheckoutService.toRequestRef(payosOrderCode);
        }
        String raw = "PAYOS:" + paymentReference.trim();
        return raw.length() <= 100 ? raw : raw.substring(0, 100);
    }

    private void recordPayosReference(Order order, String normalizedRef, LocalDateTime paidAt) {
        if (orders.existsByPaymentRef(normalizedRef)) {
            throw PaymentException.invalidNotification();
        }
        order.setPaymentRef(normalizedRef);
        order.setPaidAt(paidAt);
    }
}
