package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.dto.payment.VnpayIpnResponse;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.event.OrderPaidEvent;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.*;
import huce.fit.ezticket_backend.service.TicketsService;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.*;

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

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public VnpayIpnResponse apply(Long orderId, List<Long> expectedTypeIds, VerifiedVnpayNotification notification) {
        // Same sorted order as SCRUM-21. The database guard survives lost Redis locks/restarts.
        Map<Long, TicketType> locked = lockTypes(expectedTypeIds);
        Order order = orders.findByIdForUpdate(orderId).orElseThrow(PaymentException::invalidNotification);
        if (!notification.requestReference().equals(order.getPaymentRequestRef()) || !"VNPAY".equals(order.getPaymentMethod())) {
            throw PaymentException.invalidNotification();
        }
        if (notification.amount() != VnpayGateway.amountInMinorUnits(order.getTotalAmount())) return VnpayIpnResponse.wrongAmount();
        if (notification.payDate() != null && (order.getPaymentRequestedAt() == null
                || notification.payDate().isBefore(order.getPaymentRequestedAt()))) throw PaymentException.invalidNotification();

        if (order.getPaymentStatus() == PaymentStatus.SUCCEEDED || order.getPaymentStatus() == PaymentStatus.REVIEW_REQUIRED) {
            if (order.getPaymentStatus() == PaymentStatus.REVIEW_REQUIRED && order.getPaymentRef() == null && notification.successful()) {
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
        if (order.getPaymentStatus() == PaymentStatus.FAILED && !notification.successful()) return VnpayIpnResponse.duplicate();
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
            if (notification.needsReview() && notification.hasTransactionNumber()) recordPaymentReference(order, notification);
            if (order.getStatus() == OrderStatus.HOLDING) order.setStatus(
                    order.getHoldExpiresAt() != null && !order.getHoldExpiresAt().isAfter(now) ? OrderStatus.EXPIRED : OrderStatus.CANCELLED);
            removeMarkerAfterCommit(orderId);
            publishInventory(locked.values(), "RESERVATION_RELEASED");
            return VnpayIpnResponse.accepted();
        }

        recordPaymentReference(order, notification);
        if (!canFulfill(order, quantities, locked, now)) {
            // A real payment after hold expiry cannot consume another buyer's reservation.
            // Persist the financial fact so it can be reconciled/refunded instead of losing it.
            order.setPaymentStatus(PaymentStatus.REVIEW_REQUIRED);
            if (order.getStatus() == OrderStatus.HOLDING) order.setStatus(
                    order.getHoldExpiresAt() != null && !order.getHoldExpiresAt().isAfter(now) ? OrderStatus.EXPIRED : OrderStatus.CANCELLED);
            removeMarkerAfterCommit(orderId);
            publishInventory(locked.values(), "RESERVATION_RELEASED");
            return VnpayIpnResponse.accepted();
        }

        completeOrder(order, quantities, locked, "PAYMENT_SUCCEEDED");
        return VnpayIpnResponse.accepted();
    }

    @Transactional(rollbackFor = Exception.class, timeout = 15)
    public PaymentStatusResponse confirmFree(Long orderId, List<Long> expectedTypeIds, String email) {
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
            order.setPaymentMethod("FREE");
            order.setPaidAt(now);
            completeOrder(order, quantities, locked, "FREE_ORDER_CONFIRMED");
        }
        return new PaymentStatusResponse(orderId, order.getOrderCode(), order.getStatus(), order.getPaymentStatus(),
                order.getTotalAmount(), "Đặt vé miễn phí thành công, vé đã được phát hành.");
    }

    private Map<Long, TicketType> lockTypes(List<Long> ids) {
        Map<Long, TicketType> locked = new TreeMap<>();
        for (Long id : ids.stream().distinct().sorted().toList()) {
            locked.put(id, ticketTypes.findByIdForUpdate(id).orElseThrow(PaymentException::invalidNotification));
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
                               Map<Long, TicketType> locked, String reason) {
        for (var entry : quantities.entrySet()) {
            TicketType type = locked.get(entry.getKey());
            int sold = Math.toIntExact(type.getSoldQuantity() + entry.getValue());
            type.setSoldQuantity(sold);
            if (sold == type.getTotalQuantity()) type.setStatus(TicketTypeStatus.SOLD_OUT);
        }
        order.setStatus(OrderStatus.PAID);
        order.setPaymentStatus(PaymentStatus.SUCCEEDED);
        // REQUIRED joins this transaction: QR/signing/insert failures roll back order and stock too.
        List<Ticket> issued = ticketsService.generateTickets(order.getId());
        long expected = quantities.values().stream().mapToLong(Long::longValue).sum();
        if (issued.size() != expected) throw new IllegalStateException("Incomplete ticket issuance");
        tickets.flush();
        removeMarkerAfterCommit(order.getId());
        events.publishEvent(new OrderPaidEvent(order.getId()));
        publishInventory(locked.values(), reason);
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

    private void removeMarkerAfterCommit(Long orderId) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { reservations.remove(orderId); }
        });
    }

    private void recordPaymentReference(Order order, VerifiedVnpayNotification notification) {
        if (orders.existsByPaymentRef(notification.paymentReference())) throw PaymentException.invalidNotification();
        order.setPaymentRef(notification.paymentReference());
        order.setPaidAt(notification.payDate());
    }
}
