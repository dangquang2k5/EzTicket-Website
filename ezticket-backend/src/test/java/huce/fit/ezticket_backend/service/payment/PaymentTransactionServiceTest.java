package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.event.OrderPaidEvent;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.*;
import huce.fit.ezticket_backend.service.TicketsService;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Unit tests validate decisions and mutations; real rollback/concurrency is covered by integration tests. */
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
        var buyer = User.builder().id(1L).email("buyer@test.local").fullName("Buyer").build();
        event = Event.builder().id(10L).status(EventStatus.OPEN).build();
        showing = EventShowing.builder().id(11L).event(event).status(ShowingStatus.OPEN).startTime(NOW.plusDays(1)).build();
        type = TicketType.builder().id(2L).event(event).showing(showing).name("VIP").price(new BigDecimal("100"))
                .totalQuantity(4).soldQuantity(0).build();
        order = Order.builder().id(42L).user(buyer).orderCode("ORDER-42").status(OrderStatus.HOLDING)
                .holdExpiresAt(NOW.plusMinutes(10)).totalAmount(new BigDecimal("100.00"))
                .paymentMethod("VNPAY").paymentRequestRef("EZ42").paymentRequestedAt(NOW.minusMinutes(1))
                .paymentStatus(PaymentStatus.PENDING).build();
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
    private VerifiedVnpayNotification successful() {
        return new VerifiedVnpayNotification("EZ42", order.getTotalAmount().movePointRight(2).longValueExact(), "7", "00", "00", NOW);
    }
    private void afterCommit() {
        TransactionSynchronizationManager.getSynchronizations().forEach(sync -> sync.afterCommit());
    }
    private void freeOrder() {
        order.setTotalAmount(BigDecimal.ZERO);
        order.setPaymentMethod(null);
        order.setPaymentRequestRef(null);
        order.setPaymentStatus(null);
        line.setUnitPrice(BigDecimal.ZERO);
        line.setSubtotal(BigDecimal.ZERO);
        type.setPrice(BigDecimal.ZERO);
    }

    @Test void successfulPaymentDeductsInventoryAndIssuesExactlyTheOrderedQuantity() {
        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        when(issuance.generateTickets(42L)).thenReturn(List.of(Ticket.builder().id(1L).build()));
        assertThat(service.apply(42L, List.of(2L), successful()).responseCode()).isEqualTo("00");
        assertThat(type.getSoldQuantity()).isEqualTo(1);
        assertThat(type.getStatus()).isEqualTo(TicketTypeStatus.OPEN);
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(order.getPaymentRef()).isEqualTo("VNPAY:7");
        assertThat(order.getPaidAt()).isEqualTo(NOW);
        verify(tickets).flush();
        verify(events).publishEvent(new OrderPaidEvent(42L));
        verify(reservations, never()).remove(42L);
        afterCommit();
        verify(reservations).remove(42L);
    }

    @Test void sellingTheLastTicketChangesTheTypeToSoldOut() {
        type.setSoldQuantity(3);
        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        when(issuance.generateTickets(42L)).thenReturn(List.of(Ticket.builder().id(1L).build()));
        service.apply(42L, List.of(2L), successful());
        assertThat(type.getSoldQuantity()).isEqualTo(4);
        assertThat(type.getStatus()).isEqualTo(TicketTypeStatus.SOLD_OUT);
    }

    @Test void changedCatalogPriceDoesNotChangeTheOrderPriceSnapshot() {
        type.setPrice(new BigDecimal("999999"));
        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        when(issuance.generateTickets(42L)).thenReturn(List.of(Ticket.builder().id(1L).build()));
        assertThat(service.apply(42L, List.of(2L), successful()).responseCode()).isEqualTo("00");
        assertThat(order.getTotalAmount()).isEqualByComparingTo("100");
        assertThat(line.getUnitPrice()).isEqualByComparingTo("100");
    }

    @Test void wrongPaymentAmountDoesNotModifyTheOrderOrInventory() {
        lockedOrder();
        var bad = new VerifiedVnpayNotification("EZ42", 1L, "7", "00", "00", NOW);
        assertThat(service.apply(42L, List.of(2L), bad).responseCode()).isEqualTo("04");
        assertThat(order.getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(type.getSoldQuantity()).isZero();
        verifyNoInteractions(items, issuance, tickets, events, reservations);
    }

    @ParameterizedTest @ValueSource(strings = {"REFERENCE", "METHOD", "DATE"})
    void unrelatedOrPrematureNotificationsAreRejected(String invalid) {
        lockedOrder();
        var notification = successful();
        switch (invalid) {
            case "REFERENCE" -> order.setPaymentRequestRef("ANOTHER-ORDER");
            case "METHOD" -> order.setPaymentMethod("OTHER");
            case "DATE" -> notification = new VerifiedVnpayNotification("EZ42", 10000L, "7", "00", "00", NOW.minusHours(1));
            default -> throw new AssertionError(invalid);
        }
        var input = notification;
        assertThatThrownBy(() -> service.apply(42L, List.of(2L), input)).isInstanceOf(PaymentException.class);
        verifyNoInteractions(items, issuance, tickets, events);
    }

    @Test void repeatedSuccessfulCallbackDoesNotDeductOrIssueAgain() {
        order.setStatus(OrderStatus.PAID);
        order.setPaymentStatus(PaymentStatus.SUCCEEDED);
        order.setPaymentRef("VNPAY:7");
        type.setSoldQuantity(1);
        lockedOrder();
        assertThat(service.apply(42L, List.of(2L), successful()).responseCode()).isEqualTo("02");
        assertThat(type.getSoldQuantity()).isEqualTo(1);
        verifyNoInteractions(items, issuance, tickets, events, reservations);
    }

    @Test void differentTransactionCannotOverwriteAnAlreadySuccessfulPayment() {
        order.setPaymentStatus(PaymentStatus.SUCCEEDED);
        order.setPaymentRef("VNPAY:ANOTHER");
        lockedOrder();
        assertThatThrownBy(() -> service.apply(42L, List.of(2L), successful())).isInstanceOf(PaymentException.class);
        assertThat(order.getPaymentRef()).isEqualTo("VNPAY:ANOTHER");
        verifyNoInteractions(issuance, tickets);
    }

    @Test void unsuccessfulNotificationReleasesTheHoldWithoutIssuingTickets() {
        processingOrder();
        var failure = new VerifiedVnpayNotification("EZ42", 10000L, "0", "24", "02", null);
        assertThat(service.apply(42L, List.of(2L), failure).responseCode()).isEqualTo("00");
        assertThat(order.getStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.FAILED);
        assertThat(order.getPaymentRef()).isNull();
        assertThat(type.getSoldQuantity()).isZero();
        verifyNoInteractions(issuance, tickets);
        afterCommit();
        verify(reservations).remove(42L);
    }

    @Test void duplicateFailureDoesNotRunFulfillment() {
        order.setPaymentStatus(PaymentStatus.FAILED);
        lockedOrder();
        var failure = new VerifiedVnpayNotification("EZ42", 10000L, "0", "24", "02", null);
        assertThat(service.apply(42L, List.of(2L), failure).responseCode()).isEqualTo("02");
        verifyNoInteractions(items, issuance, tickets);
    }

    @ParameterizedTest @ValueSource(strings = {"EXPIRED", "AT_EXPIRY", "FULL", "OTHER_HOLDS", "NO_HOLD",
            "EVENT_CLOSED", "SHOWING_CANCELLED", "SHOWING_CLOSED", "SHOWING_SOLD_OUT", "STARTED", "TYPE_CLOSED", "TYPE_SOLD_OUT"})
    void aRealPaymentThatCannotBeFulfilledIsRecordedForReview(String scenario) {
        long held = 1;
        switch (scenario) {
            case "EXPIRED" -> order.setHoldExpiresAt(NOW.minusSeconds(1));
            case "AT_EXPIRY" -> order.setHoldExpiresAt(NOW);
            case "FULL" -> type.setSoldQuantity(4);
            case "OTHER_HOLDS" -> held = 5;
            case "NO_HOLD" -> held = 0;
            case "EVENT_CLOSED" -> event.setStatus(EventStatus.CLOSED);
            case "SHOWING_CANCELLED" -> showing.setStatus(ShowingStatus.CANCELLED);
            case "SHOWING_CLOSED" -> showing.setStatus(ShowingStatus.CLOSED);
            case "SHOWING_SOLD_OUT" -> showing.setStatus(ShowingStatus.SOLD_OUT);
            case "STARTED" -> showing.setStartTime(NOW);
            case "TYPE_CLOSED" -> type.setStatus(TicketTypeStatus.CLOSED);
            case "TYPE_SOLD_OUT" -> type.setStatus(TicketTypeStatus.SOLD_OUT);
            default -> throw new AssertionError(scenario);
        }
        int before = type.getSoldQuantity();
        processingOrder();
        if (order.getHoldExpiresAt().isAfter(NOW)) when(items.heldQuantity(2L, NOW)).thenReturn(held);
        assertThat(service.apply(42L, List.of(2L), successful()).responseCode()).isEqualTo("00");
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
        assertThat(order.getPaymentRef()).isEqualTo("VNPAY:7");
        assertThat(order.getStatus()).isIn(OrderStatus.EXPIRED, OrderStatus.CANCELLED);
        assertThat(type.getSoldQuantity()).isEqualTo(before);
        verifyNoInteractions(issuance, tickets);
    }

    @ParameterizedTest @ValueSource(strings = {"QUANTITY", "NULL_QUANTITY", "NEGATIVE_PRICE", "NULL_PRICE", "SUBTOTAL", "NULL_SUBTOTAL", "TOTAL"})
    void corruptPriceSnapshotsCannotIssueTickets(String scenario) {
        switch (scenario) {
            case "QUANTITY" -> line.setQuantity(0);
            case "NULL_QUANTITY" -> line.setQuantity(null);
            case "NEGATIVE_PRICE" -> line.setUnitPrice(new BigDecimal("-100"));
            case "NULL_PRICE" -> line.setUnitPrice(null);
            case "SUBTOTAL" -> line.setSubtotal(new BigDecimal("1"));
            case "NULL_SUBTOTAL" -> line.setSubtotal(null);
            case "TOTAL" -> order.setTotalAmount(new BigDecimal("99"));
            default -> throw new AssertionError(scenario);
        }
        processingOrder();
        assertThatThrownBy(() -> service.apply(42L, List.of(2L), successful())).isInstanceOf(IllegalStateException.class);
        assertThat(type.getSoldQuantity()).isZero();
        verifyNoInteractions(issuance, tickets, events);
    }

    @Test void anOrderWithNoLinesCannotBeFulfilled() {
        lockedOrder();
        when(items.findByOrderId(42L)).thenReturn(List.of());
        assertThatThrownBy(() -> service.apply(42L, List.of(2L), successful())).isInstanceOf(IllegalStateException.class);
    }

    @Test void incompleteTicketIssuancePropagatesFailureForTheTransactionToRollBack() {
        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        when(issuance.generateTickets(42L)).thenReturn(List.of());
        assertThatThrownBy(() -> service.apply(42L, List.of(2L), successful()))
                .isInstanceOf(IllegalStateException.class).hasMessage("Incomplete ticket issuance");
        verifyNoInteractions(events, reservations);
        verify(tickets, never()).flush();
    }

    @Test void freeConfirmationUsesTheSameStockAndIssuanceRules() {
        freeOrder();
        processingOrder();
        when(items.heldQuantity(2L, NOW)).thenReturn(1L);
        when(issuance.generateTickets(42L)).thenReturn(List.of(Ticket.builder().id(1L).build()));
        var result = service.confirmFree(42L, List.of(2L), order.getUser().getEmail());
        assertThat(result.totalAmount()).isZero();
        assertThat(result.orderStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(type.getSoldQuantity()).isEqualTo(1);
        assertThat(order.getPaymentMethod()).isEqualTo("FREE");
        assertThat(order.getPaidAt()).isEqualTo(NOW);
        assertThat(order.getPaymentRef()).isNull();
        verify(tickets).flush();
    }

    @Test void repeatedFreeConfirmationDoesNotChangeStock() {
        freeOrder();
        order.setStatus(OrderStatus.PAID);
        order.setPaymentStatus(PaymentStatus.SUCCEEDED);
        order.setPaymentMethod("FREE");
        type.setSoldQuantity(1);
        lockedOrder();
        assertThat(service.confirmFree(42L, List.of(2L), order.getUser().getEmail()).orderStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(type.getSoldQuantity()).isEqualTo(1);
        verifyNoInteractions(items, issuance, tickets, events);
    }

    @Test void freeConfirmationRejectsAnotherOwner() {
        freeOrder();
        lockedOrder();
        assertThatThrownBy(() -> service.confirmFree(42L, List.of(2L), "other@test.local"))
                .isInstanceOf(PaymentException.class).extracting("errorCode").isEqualTo("FORBIDDEN");
        verifyNoInteractions(items, issuance, tickets);
    }

    @Test void freeConfirmationRejectsPositiveAmounts() {
        lockedOrder();
        assertThatThrownBy(() -> service.confirmFree(42L, List.of(2L), order.getUser().getEmail()))
                .isInstanceOf(PaymentException.class).extracting("errorCode").isEqualTo("NOT_FREE_ORDER");
    }

    @Test void expiredFreeConfirmationCannotReserveStockAgain() {
        freeOrder();
        order.setHoldExpiresAt(NOW);
        processingOrder();
        assertThatThrownBy(() -> service.confirmFree(42L, List.of(2L), order.getUser().getEmail()))
                .isInstanceOf(PaymentException.class).extracting("errorCode").isEqualTo("FREE_ORDER_UNAVAILABLE");
        verifyNoInteractions(issuance, tickets, events);
    }
}
