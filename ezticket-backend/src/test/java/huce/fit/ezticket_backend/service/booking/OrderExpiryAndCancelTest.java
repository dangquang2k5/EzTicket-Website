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
            Clock.fixed(Instant.parse("2027-01-10T17:06:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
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
    void cancelOrder_holdingOrder_releasesReservationAfterCommit() {
        OrderRepository orders = mock(OrderRepository.class);
        OrderItemRepository items = mock(OrderItemRepository.class);
        ReservationStore store = mock(ReservationStore.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        User owner = User.builder().id(1L).email("buyer@test.local").fullName("Buyer").build();
        Event event = Event.builder().id(88L).title("Concert").venue("HN").build();
        TicketType tier = TicketType.builder().id(5L).event(event).name("VIP").soldQuantity(6).price(BigDecimal.TEN).build();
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
        assertThat(tier.getSoldQuantity()).isEqualTo(6);
        verify(publisher).publishEvent(new InventoryChangedEvent(Set.of(88L), "RESERVATION_RELEASED"));
        verify(store, never()).remove(100L);

        TransactionSynchronizationManager.getSynchronizations().forEach(s -> s.afterCommit());
        verify(store).remove(100L);
    }

    @Test
    void expireOverdueHolds_expiredOrders_releasesReservationsAndPublishesExpiry() {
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
                .holdExpiresAt(NOW.minusMinutes(1))
                .totalAmount(BigDecimal.ONE)
                .build();
        OrderItem line = OrderItem.builder().id(2L).order(overdue).ticketType(tier).quantity(2).build();

        when(orders.findIdsByStatusAndHoldExpiresAtBefore(OrderStatus.HOLDING, NOW)).thenReturn(List.of(200L));
        when(orders.findByIdForUpdate(200L)).thenReturn(Optional.of(overdue));
        when(items.findByOrderId(200L)).thenReturn(List.of(line));

        OrderExpiryService expiryService = new OrderExpiryService(orders, items, store, publisher, CLOCK);
        int count = expiryService.expireOverdueHolds();

        assertThat(count).isEqualTo(1);
        assertThat(expiryService.expireOverdueHolds()).isZero();
        assertThat(overdue.getStatus()).isEqualTo(OrderStatus.EXPIRED);
        verify(publisher).publishEvent(new InventoryChangedEvent(Set.of(99L), "HOLD_EXPIRED"));
        verify(store, never()).remove(200L);

        TransactionSynchronizationManager.getSynchronizations().forEach(s -> s.afterCommit());
        verify(store).remove(200L);
    }

    @Test
    void expireOverdueHolds_paidDuringScan_skipsRelease() {
        var orders = mock(OrderRepository.class);
        var items = mock(OrderItemRepository.class);
        var store = mock(ReservationStore.class);
        var publisher = mock(ApplicationEventPublisher.class);
        var paid = Order.builder().id(200L).status(OrderStatus.PAID).holdExpiresAt(NOW.minusMinutes(1)).build();
        when(orders.findIdsByStatusAndHoldExpiresAtBefore(OrderStatus.HOLDING, NOW)).thenReturn(List.of(200L));
        when(orders.findByIdForUpdate(200L)).thenReturn(Optional.of(paid));
        assertThat(new OrderExpiryService(orders, items, store, publisher, CLOCK).expireOverdueHolds()).isZero();
        assertThat(paid.getStatus()).isEqualTo(OrderStatus.PAID);
        org.mockito.Mockito.verifyNoInteractions(items, store, publisher);
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({"HOLDING,other@test.local,FORBIDDEN", "CANCELLED,an@test.local,INVALID_ORDER_STATUS"})
    void cancel_invalidRequest_preservesStock(OrderStatus status, String email, String code) {
        var orders = mock(OrderRepository.class);
        var items = mock(OrderItemRepository.class);
        var store = mock(ReservationStore.class);
        var publisher = mock(ApplicationEventPublisher.class);
        var order = Order.builder().id(100L).user(User.builder().email("an@test.local").build()).status(status).build();
        when(orders.findByIdForUpdate(100L)).thenReturn(Optional.of(order));
        var service = new OrderService(orders, items, store, publisher);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> service.cancel(100L, email, false, ""))
                .extracting("errorCode").isEqualTo(code);
        assertThat(order.getStatus()).isEqualTo(status);
        org.mockito.Mockito.verifyNoInteractions(items, store, publisher);
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({"HOLDING,2,240000", "PAID,1,120000"})
    void getDetail_priceChanged_preservesOrderSnapshot(OrderStatus status, int quantity, BigDecimal total) {
        var orders = mock(OrderRepository.class);
        var owner = User.builder().email("an@test.local").fullName("An").build();
        var tier = TicketType.builder().id(5L).event(Event.builder().title("E1").build())
                .price(new BigDecimal("150000")).build();
        var line = OrderItem.builder().ticketType(tier).quantity(quantity)
                .unitPrice(new BigDecimal("120000")).subtotal(total).build();
        var deadline = LocalDateTime.of(2027, 1, 10, 10, 10);
        var order = Order.builder().id(100L).user(owner).orderCode("D1").status(status)
                .totalAmount(total).orderItems(List.of(line)).holdExpiresAt(deadline).build();
        when(orders.findDetailById(100L)).thenReturn(Optional.of(order));
        var service = new OrderService(orders, mock(OrderItemRepository.class), mock(ReservationStore.class),
                mock(ApplicationEventPublisher.class));
        var result = service.getDetail(100L, owner.getEmail(), false);
        assertThat(result.getItems().getFirst().getUnitPrice()).isEqualByComparingTo("120000");
        assertThat(result.getTotalAmount()).isEqualByComparingTo(total);
        assertThat(result.getStatus()).isEqualTo(status.name());
        assertThat(result.getUserName()).isEqualTo("An");
        assertThat(result.getEventTitle()).isEqualTo("E1");
        assertThat(result.getOrderCode()).isEqualTo("D1");
        assertThat(result.getHoldExpiresAt()).isEqualTo(deadline);
        assertThat(java.time.Duration.between(deadline.withMinute(8), result.getHoldExpiresAt()).toSeconds()).isEqualTo(120);
    }
}
