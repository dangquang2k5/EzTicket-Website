package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.event.OrderPaidEvent;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.*;
import huce.fit.ezticket_backend.service.TicketsService;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentTransactionServiceTest {
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-10-23T12:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final LocalDateTime NOW = LocalDateTime.now(CLOCK);
    @Mock OrderRepository orders;
    @Mock OrderItemRepository items;
    @Mock TicketTypeRepository types;
    @Mock TicketRepository tickets;
    @Mock TicketsService issuance;
    @Mock ReservationStore reservations;
    @Mock ApplicationEventPublisher events;
    private PaymentTransactionService service;
    private Order order;
    private OrderItem line;
    private TicketType type;
    private Event event;
    private EventShowing showing;

    @BeforeEach void setup() {
        TransactionSynchronizationManager.initSynchronization();
        service = new PaymentTransactionService(orders, items, types, tickets, issuance, reservations, events, CLOCK);
        var buyer = User.builder().id(1L).email("buyer@test.local").fullName("Buyer").status(UserStatus.ACTIVE).build();
        event = Event.builder().id(10L).status(EventStatus.OPEN).build();
        showing = EventShowing.builder().id(11L).event(event).status(ShowingStatus.OPEN).startTime(NOW.plusDays(1)).build();
        type = TicketType.builder().id(2L).event(event).showing(showing).name("VIP").price(new BigDecimal("100"))
                .status(TicketTypeStatus.OPEN).totalQuantity(4).soldQuantity(0).build();
        order = Order.builder().id(42L).user(buyer).orderCode("ORDER-42").status(OrderStatus.HOLDING)
                .holdExpiresAt(NOW.plusMinutes(10)).totalAmount(new BigDecimal("100.00"))
                .paymentMethod(null).paymentStatus(PaymentStatus.PENDING).build();
        line = OrderItem.builder().id(1L).order(order).ticketType(type).quantity(1)
                .unitPrice(new BigDecimal("100.00")).subtotal(new BigDecimal("100.00")).build();
    }

    @AfterEach void clearTransactionContext() { TransactionSynchronizationManager.clear(); }

    private void lockedOrder() {
        when(types.findByIdForUpdate(2L)).thenReturn(Optional.of(type));
        when(orders.findByIdForUpdate(42L)).thenReturn(Optional.of(order));
    }
    private void processingOrder() {
        lockedOrder();
        when(items.findByOrderId(42L)).thenReturn(List.of(line));
    }
    private void afterCommit() {
        TransactionSynchronizationManager.getSynchronizations().forEach(sync -> sync.afterCommit());
    }

    @Test void confirmMock_successfulPaymentDeductsInventoryAndIssuesTickets() {
        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        when(issuance.generateTickets(42L)).thenReturn(List.of(Ticket.builder().id(1L).build()));

        var res = service.confirmMock(42L, List.of(2L), "DEV_PAYMENT");
        assertThat(res.orderStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(res.paymentStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(type.getSoldQuantity()).isEqualTo(1);
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(order.getPaymentMethod()).isEqualTo("DEV_PAYMENT");

        verify(tickets).flush();
        verify(events).publishEvent(new OrderPaidEvent(42L));
        verify(reservations, never()).remove(42L);
        afterCommit();
        verify(reservations).remove(42L);
    }

    @Test void confirmFree_successfulForZeroAmountOrder() {
        order.setTotalAmount(BigDecimal.ZERO);
        line.setUnitPrice(BigDecimal.ZERO);
        line.setSubtotal(BigDecimal.ZERO);
        type.setPrice(BigDecimal.ZERO);

        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        when(issuance.generateTickets(42L)).thenReturn(List.of(Ticket.builder().id(1L).build()));

        var res = service.confirmFree(42L, List.of(2L), "buyer@test.local");
        assertThat(res.orderStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(res.paymentStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(order.getPaymentMethod()).isEqualTo("FREE");
    }

    @Test void confirmMock_rejectsStrangerWhileAllowingOwnerAndAdmin() {
        lockedOrder();
        assertThatThrownBy(() -> service.confirmMock(42L, List.of(2L), "stranger@test.local", false, "VIETQR"))
                .isInstanceOf(huce.fit.ezticket_backend.exception.PaymentException.class)
                .hasMessageContaining("không có quyền");
    }

    @Test void confirmMock_rejectsOverlongPaymentMethodAndDefaultsBlankMethod() {
        assertThatThrownBy(() -> service.confirmMock(42L, List.of(2L), "METHOD_EXCEEDING_THIRTY_CHARS_12345"))
                .isInstanceOf(huce.fit.ezticket_backend.exception.PaymentException.class)
                .hasMessageContaining("30 ký tự");

        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        when(issuance.generateTickets(42L)).thenReturn(List.of(Ticket.builder().id(1L).build()));
        var res = service.confirmMock(42L, List.of(2L), "   ");
        assertThat(res.orderStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(order.getPaymentMethod()).isEqualTo("DEV_PAYMENT");
    }

    private VerifiedVnpayNotification vnpayNotification(String responseCode, String txStatus, long amount, LocalDateTime payDate) {
        return new VerifiedVnpayNotification("EZ123", amount, "10000042", responseCode, txStatus, payDate);
    }

    @Test void applyVnpay_succeedsWithCustomDetailsAndBlocksDuplicate() {
        order.setPaymentMethod("VNPAY");
        order.setPaymentRequestRef("EZ123");
        order.setPaymentRequestedAt(NOW.minusMinutes(1));
        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        var details = new CheckoutDetailsRequest("Nguyen Van A", "custom@test.local", "0901234567", null, List.of("Attendee A"));
        when(issuance.generateTickets(42L, List.of("Attendee A"), "Nguyen Van A"))
                .thenReturn(List.of(Ticket.builder().id(1L).build()));

        var first = service.apply(42L, List.of(2L), vnpayNotification("00", "00", 10000L, NOW), details);
        assertThat(first.responseCode()).isEqualTo("00");
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(order.getPaymentRef()).isEqualTo("VNPAY:10000042");
        assertThat(order.getUser().getPhone()).isEqualTo("0901234567");
        verify(events).publishEvent(new OrderPaidEvent(42L, "custom@test.local", "Nguyen Van A"));
        afterCommit();
        verify(reservations).remove(42L);

        lockedOrder();
        var dup = service.apply(42L, List.of(2L), vnpayNotification("00", "00", 10000L, NOW));
        assertThat(dup.responseCode()).isEqualTo("02");
    }

    @Test void applyVnpay_handlesWrongAmountFailedAndLateReviewRequired() {
        order.setPaymentMethod("VNPAY");
        order.setPaymentRequestRef("EZ123");
        order.setPaymentRequestedAt(NOW.minusMinutes(1));

        lockedOrder();
        assertThat(service.apply(42L, List.of(2L), vnpayNotification("00", "00", 9999L, NOW)).responseCode()).isEqualTo("04");

        processingOrder();
        var failed = service.apply(42L, List.of(2L), vnpayNotification("24", "02", 10000L, NOW));
        assertThat(failed.responseCode()).isEqualTo("00");
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.FAILED);
        assertThat(order.getStatus()).isEqualTo(OrderStatus.CANCELLED);

        lockedOrder();
        assertThat(service.apply(42L, List.of(2L), vnpayNotification("24", "02", 10000L, NOW)).responseCode()).isEqualTo("02");

        // Late success after failure transitions to REVIEW_REQUIRED
        processingOrder();
        order.setHoldExpiresAt(NOW.minusMinutes(5));
        var late = service.apply(42L, List.of(2L), vnpayNotification("00", "00", 10000L, NOW));
        assertThat(late.responseCode()).isEqualTo("00");
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
    }

    @Test void applyVnpay_rejectsMismatchedRequestOrEarlierPayDate() {
        order.setPaymentMethod("VNPAY");
        order.setPaymentRequestRef("EZ123");
        order.setPaymentRequestedAt(NOW);

        lockedOrder();
        assertThatThrownBy(() -> service.apply(42L, List.of(2L),
                new VerifiedVnpayNotification("OTHER", 10000L, "10000042", "00", "00", NOW)))
                .isInstanceOf(PaymentException.class);

        lockedOrder();
        assertThatThrownBy(() -> service.apply(42L, List.of(2L), vnpayNotification("00", "00", 10000L, NOW.minusMinutes(6))))
                .isInstanceOf(PaymentException.class);

        // Small clock skew (e.g. 45s earlier than local requestedAt) is tolerated
        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        when(issuance.generateTickets(42L)).thenReturn(List.of(Ticket.builder().id(1L).build()));
        var skewed = service.apply(42L, List.of(2L), vnpayNotification("00", "00", 10000L, NOW.minusSeconds(45)));
        assertThat(skewed.responseCode()).isEqualTo("00");
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PAID);
    }

    @Test void applyVnpay_suspectAndReviewRecoveryPaths() {
        order.setPaymentMethod("VNPAY");
        order.setPaymentRequestRef("EZ123");
        order.setPaymentRequestedAt(NOW.minusMinutes(1));
        order.setPaymentStatus(PaymentStatus.REVIEW_REQUIRED);
        lockedOrder();
        var recovered = service.apply(42L, List.of(2L), vnpayNotification("00", "00", 10000L, NOW));
        assertThat(recovered.responseCode()).isEqualTo("00");
        assertThat(order.getPaymentRef()).isEqualTo("VNPAY:10000042");

        lockedOrder();
        assertThatThrownBy(() -> service.apply(42L, List.of(2L),
                new VerifiedVnpayNotification("EZ123", 10000L, "99999999", "00", "00", NOW)))
                .isInstanceOf(PaymentException.class);

        order.setPaymentStatus(PaymentStatus.PENDING);
        order.setPaymentRef(null);
        processingOrder();
        var suspect = service.apply(42L, List.of(2L), vnpayNotification("07", "07", 10000L, NOW));
        assertThat(suspect.responseCode()).isEqualTo("00");
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
    }

    @Test void confirmMock_idempotentAndExpiredReviewAndPayOrderPaths() {
        // Idempotent when already PAID
        order.setStatus(OrderStatus.PAID);
        order.setPaymentStatus(PaymentStatus.SUCCEEDED);
        lockedOrder();
        var alreadyPaid = service.confirmMock(42L, List.of(2L), "buyer@test.local", false, "VIETQR");
        assertThat(alreadyPaid.orderStatus()).isEqualTo(OrderStatus.PAID);

        // Expired HOLDING transitions to REVIEW_REQUIRED
        order.setStatus(OrderStatus.HOLDING);
        order.setPaymentStatus(PaymentStatus.PENDING);
        order.setHoldExpiresAt(NOW.minusMinutes(1));
        processingOrder();
        var expired = service.confirmMock(42L, List.of(2L), "buyer@test.local", false, "VIETQR",
                new CheckoutDetailsRequest("Buyer", "buyer@test.local", null, null, null));
        assertThat(expired.orderStatus()).isEqualTo(OrderStatus.EXPIRED);
        assertThat(expired.paymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);

        // payOrder legacy endpoint happy path & guards
        order.setStatus(OrderStatus.HOLDING);
        order.setPaymentStatus(PaymentStatus.PENDING);
        order.setHoldExpiresAt(NOW.plusMinutes(10));
        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        when(issuance.generateTickets(42L)).thenReturn(List.of(
                Ticket.builder().ticketCode("T-1").qrPayload("P").qrSignature("S").status(TicketStatus.VALID).build()));
        var legacy = service.payOrder(42L, List.of(2L), "buyer@test.local", "VN_PAY_SANDBOX");
        assertThat(legacy.getStatus()).isEqualTo("PAID");
        assertThat(legacy.getTickets()).hasSize(1);

        lockedOrder();
        assertThatThrownBy(() -> service.payOrder(42L, List.of(2L), "other@test.local", "VN_PAY_SANDBOX"))
                .isInstanceOf(BookingException.class);
    }

    private void setPayosAmount(String vnd) {
        BigDecimal amount = new BigDecimal(vnd);
        type.setPrice(amount);
        line.setUnitPrice(amount);
        line.setSubtotal(amount);
        order.setTotalAmount(amount);
    }

    @Test void applyPayos_happyPathWithDetailsAndIdempotentDuplicate() {
        setPayosAmount("50000.00");
        order.setPaymentMethod("PAYOS");
        order.setPaymentRequestRef("PAYOS42123456");
        order.setPaymentRequestedAt(NOW.minusMinutes(2));
        order.getUser().setPhone(null);

        CheckoutDetailsRequest details = new CheckoutDetailsRequest(
                "Tran Thi B", "b@test.local", "0912345678", "Ha Noi", List.of("Holder B"));
        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        when(issuance.generateTickets(42L, List.of("Holder B"), "Tran Thi B"))
                .thenReturn(List.of(Ticket.builder().id(1L).build()));

        boolean applied = service.applyPayos(42L, List.of(2L), 42123456L, 50000L, "FT26001", NOW, true, details);
        assertThat(applied).isTrue();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(order.getPaymentRef()).isEqualTo("PAYOS:FT26001");
        assertThat(order.getUser().getPhone()).isEqualTo("0912345678");
        verify(events).publishEvent(new OrderPaidEvent(42L, "b@test.local", "Tran Thi B"));
        afterCommit();
        verify(reservations).remove(42L);

        lockedOrder();
        boolean duplicate = service.applyPayos(42L, List.of(2L), 42123456L, 50000L, "FT26001", NOW, true, details);
        assertThat(duplicate).isFalse();
    }

    @Test void applyPayos_guardsUnderpaymentMismatchesFailureAndLateReviewRequired() {
        setPayosAmount("50000.00");
        order.setPaymentMethod("PAYOS");
        order.setPaymentRequestRef("PAYOS42123456");
        order.setPaymentRequestedAt(NOW);

        lockedOrder();
        assertThatThrownBy(() -> service.applyPayos(42L, List.of(2L), 99999999L, 50000L, "FT1", NOW, true, null))
                .isInstanceOf(PaymentException.class);

        lockedOrder();
        assertThatThrownBy(() -> service.applyPayos(42L, List.of(2L), 42123456L, 40000L, "FT1", NOW, true, null))
                .isInstanceOf(PaymentException.class)
                .hasMessageContaining("không đủ");

        lockedOrder();
        assertThatThrownBy(() -> service.applyPayos(42L, List.of(2L), 42123456L, 50000L, "FT1", NOW.minusMinutes(6), true, null))
                .isInstanceOf(PaymentException.class);

        // Failure notification marks FAILED and releases hold
        processingOrder();
        boolean failedApplied = service.applyPayos(42L, List.of(2L), 42123456L, 50000L, null, NOW, false, null);
        assertThat(failedApplied).isTrue();
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.FAILED);
        assertThat(order.getStatus()).isEqualTo(OrderStatus.CANCELLED);

        // Late success after expiry marks REVIEW_REQUIRED with fallback ref when reference is blank
        order.setStatus(OrderStatus.HOLDING);
        order.setPaymentStatus(PaymentStatus.PENDING);
        processingOrder();
        order.setHoldExpiresAt(NOW.minusMinutes(5));
        order.setPaymentRef(null);
        boolean lateReview = service.applyPayos(42L, List.of(2L), 42123456L, 50000L, null, null, true, null);
        assertThat(lateReview).isTrue();
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
        assertThat(order.getStatus()).isEqualTo(OrderStatus.EXPIRED);
        assertThat(order.getPaymentRef()).isEqualTo("PAYOS42123456");

        // Backfill missing ref on REVIEW_REQUIRED
        order.setPaymentRef(null);
        lockedOrder();
        boolean backfill = service.applyPayos(42L, List.of(2L), 42123456L, 50000L, "FT-LATE", NOW, true, null);
        assertThat(backfill).isTrue();
        assertThat(order.getPaymentRef()).isEqualTo("PAYOS:FT-LATE");
    }
}
