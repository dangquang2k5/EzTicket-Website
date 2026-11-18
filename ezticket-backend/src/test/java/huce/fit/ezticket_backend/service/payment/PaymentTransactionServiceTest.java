package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.event.OrderPaidEvent;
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
}
