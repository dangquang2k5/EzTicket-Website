package huce.fit.ezticket_backend.service.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.OrderItem;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.support.TransactionSynchronizationManager;

class OrderExpiryAndCancelTest {

    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-11-18T05:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final LocalDateTime NOW = LocalDateTime.now(CLOCK);

    @BeforeEach
    void initSync() {
        TransactionSynchronizationManager.initSynchronization();
    }

    @AfterEach
    void clearSync() {
        TransactionSynchronizationManager.clear();
    }

    @Test
    void cancelOrder_removesReservationStoreAfterCommitAndPublishesInventoryChanged() {
        OrderRepository orders = mock(OrderRepository.class);
        OrderItemRepository items = mock(OrderItemRepository.class);
        ReservationStore store = mock(ReservationStore.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        User owner = User.builder().id(1L).email("buyer@test.local").fullName("Buyer").build();
        Event event = Event.builder().id(88L).title("Concert").venue("HN").build();
        TicketType tier = TicketType.builder().id(5L).event(event).name("VIP").price(BigDecimal.TEN).build();
        Order order = Order.builder()
                .id(100L)
                .user(owner)
                .orderCode("ORD-100")
                .status(OrderStatus.HOLDING)
                .totalAmount(BigDecimal.TEN)
                .holdExpiresAt(NOW.plusMinutes(5))
                .build();
        OrderItem line = OrderItem.builder()
                .id(1L)
                .order(order)
                .ticketType(tier)
                .quantity(2)
                .unitPrice(BigDecimal.TEN)
                .subtotal(new BigDecimal("20"))
                .build();

        when(orders.findByIdForUpdate(100L)).thenReturn(Optional.of(order));
        when(items.findByOrderId(100L)).thenReturn(List.of(line));

        OrderService service = new OrderService(orders, items, store, publisher);
        var resp = service.cancel(100L, "buyer@test.local", false, "Đổi ý");

        assertThat(resp.getStatus()).isEqualTo("CANCELLED");
        verify(publisher).publishEvent(new InventoryChangedEvent(Set.of(88L), "RESERVATION_RELEASED"));
        verify(store, never()).remove(100L);

        TransactionSynchronizationManager.getSynchronizations().forEach(s -> s.afterCommit());
        verify(store).remove(100L);
    }

    @Test
    void expireOverdueHolds_usesBookingClockRemovesMarkerAndPublishesHoldExpired() {
        OrderRepository orders = mock(OrderRepository.class);
        OrderItemRepository items = mock(OrderItemRepository.class);
        ReservationStore store = mock(ReservationStore.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        Event event = Event.builder().id(99L).title("Show").venue("HCM").build();
        TicketType tier = TicketType.builder().id(7L).event(event).name("GA").price(BigDecimal.ONE).build();
        Order overdue = Order.builder()
                .id(200L)
                .orderCode("ORD-200")
                .status(OrderStatus.HOLDING)
                .holdExpiresAt(NOW.minusSeconds(10))
                .totalAmount(BigDecimal.ONE)
                .build();
        OrderItem line = OrderItem.builder().id(2L).order(overdue).ticketType(tier).quantity(1).build();

        when(orders.findIdsByStatusAndHoldExpiresAtBefore(OrderStatus.HOLDING, NOW)).thenReturn(List.of(200L));
        when(orders.findByIdForUpdate(200L)).thenReturn(Optional.of(overdue));
        when(items.findByOrderId(200L)).thenReturn(List.of(line));

        OrderExpiryService expiryService = new OrderExpiryService(orders, items, store, publisher, CLOCK);
        int count = expiryService.expireOverdueHolds();

        assertThat(count).isEqualTo(1);
        assertThat(overdue.getStatus()).isEqualTo(OrderStatus.EXPIRED);
        verify(publisher).publishEvent(new InventoryChangedEvent(Set.of(99L), "HOLD_EXPIRED"));
        verify(store, never()).remove(200L);

        TransactionSynchronizationManager.getSynchronizations().forEach(s -> s.afterCommit());
        verify(store).remove(200L);
    }
}
