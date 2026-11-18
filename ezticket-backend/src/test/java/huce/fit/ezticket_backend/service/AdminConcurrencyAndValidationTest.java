package huce.fit.ezticket_backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import huce.fit.ezticket_backend.dto.ticket.TierReq;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.EventShowing;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.entity.enums.ShowingStatus;
import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.EventShowingRepository;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.repository.TicketTypeRepository;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

class AdminConcurrencyAndValidationTest {

    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-11-18T08:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));

    private static TransactionTemplate noopTxTemplate() {
        PlatformTransactionManager tm = new PlatformTransactionManager() {
            @Override
            public TransactionStatus getTransaction(org.springframework.transaction.TransactionDefinition definition) {
                return new SimpleTransactionStatus();
            }

            @Override
            public void commit(TransactionStatus status) {}

            @Override
            public void rollback(TransactionStatus status) {}
        };
        return new TransactionTemplate(tm);
    }

    @Test
    void listPublicShowings_hidesDraftEventsWith404() {
        EventRepository events = mock(EventRepository.class);
        Event draft = Event.builder().id(77L).title("Draft Event").status(EventStatus.DRAFT).build();
        when(events.findById(77L)).thenReturn(Optional.of(draft));

        TicketTypesService service = new TicketTypesService(
                events,
                mock(EventShowingRepository.class),
                mock(TicketTypeRepository.class),
                mock(TicketRepository.class),
                mock(OrderRepository.class),
                mock(OrderItemRepository.class),
                mock(TicketInventoryLock.class),
                noopTxTemplate(),
                CLOCK,
                mock(ApplicationEventPublisher.class)
        );

        assertThatThrownBy(() -> service.listPublicShowings(77L))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> {
                    AuthException ae = (AuthException) ex;
                    assertThat(ae.getHttpStatus()).isEqualTo(HttpStatus.NOT_FOUND);
                    assertThat(ae.getErrorCode()).isEqualTo("EVENT_NOT_FOUND");
                });
    }

    @Test
    void updateTier_acquiresInventoryLockAndForUpdateAndProtectsSoldPlusHeld() throws Exception {
        EventRepository events = mock(EventRepository.class);
        EventShowingRepository showings = mock(EventShowingRepository.class);
        TicketTypeRepository types = mock(TicketTypeRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        OrderRepository orders = mock(OrderRepository.class);
        OrderItemRepository orderItems = mock(OrderItemRepository.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        RedissonClient redisson = mock(RedissonClient.class);
        RLock rLock = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:15")).thenReturn(rLock);
        when(rLock.tryLock(anyLong(), anyLong(), eq(TimeUnit.SECONDS))).thenReturn(true);
        when(rLock.isHeldByCurrentThread()).thenReturn(true);
        TicketInventoryLock lock = new TicketInventoryLock(redisson, 0, 600);

        Event event = Event.builder().id(10L).status(EventStatus.OPEN).build();
        EventShowing showing = EventShowing.builder()
                .id(20L)
                .event(event)
                .startTime(LocalDateTime.now(CLOCK).plusDays(5))
                .status(ShowingStatus.OPEN)
                .build();
        TicketType tier = TicketType.builder()
                .id(15L)
                .event(event)
                .showing(showing)
                .name("VIP")
                .price(new BigDecimal("500000"))
                .totalQuantity(50)
                .soldQuantity(10)
                .status(TicketTypeStatus.OPEN)
                .build();

        when(types.findByIdForUpdate(15L)).thenReturn(Optional.of(tier));
        when(orderItems.heldQuantity(eq(15L), any())).thenReturn(5L);
        when(types.save(any(TicketType.class))).thenAnswer(inv -> inv.getArgument(0));

        TicketTypesService service = new TicketTypesService(
                events, showings, types, tickets, orders, orderItems, lock, noopTxTemplate(), CLOCK, publisher);

        // Giảm xuống 12 (< 10 đã bán + 5 đang giữ = 15) phải bị từ chối
        assertThatThrownBy(() -> service.update(15L, TierReq.builder().totalQuantity(12).build()))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> assertThat(((AuthException) ex).getErrorCode()).isEqualTo("INVALID_TOTAL_QUANTITY"));

        // Cập nhật lên 20 (>= 15) thành công và giữ nguyên soldQuantity = 10
        var updated = service.update(15L, TierReq.builder().totalQuantity(20).build());
        assertThat(updated.getTotalQuantity()).isEqualTo(20);
        assertThat(updated.getSoldQuantity()).isEqualTo(10);
        assertThat(updated.getAvailableQuantity()).isEqualTo(5);
        verify(types, org.mockito.Mockito.times(2)).findByIdForUpdate(15L);
    }

    @Test
    void deleteShowing_rejectsShowingWithSales() throws Exception {
        EventRepository events = mock(EventRepository.class);
        EventShowingRepository showings = mock(EventShowingRepository.class);
        TicketTypeRepository types = mock(TicketTypeRepository.class);
        OrderRepository orders = mock(OrderRepository.class);

        RedissonClient redisson = mock(RedissonClient.class);
        RLock rLock = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:31")).thenReturn(rLock);
        when(rLock.tryLock(anyLong(), anyLong(), eq(TimeUnit.SECONDS))).thenReturn(true);
        when(rLock.isHeldByCurrentThread()).thenReturn(true);
        TicketInventoryLock lock = new TicketInventoryLock(redisson, 0, 600);

        Event event = Event.builder().id(10L).status(EventStatus.OPEN).build();
        EventShowing s1 = EventShowing.builder().id(21L).event(event).startTime(LocalDateTime.now(CLOCK).plusDays(2)).status(ShowingStatus.OPEN).build();
        EventShowing s2 = EventShowing.builder().id(22L).event(event).startTime(LocalDateTime.now(CLOCK).plusDays(3)).status(ShowingStatus.OPEN).build();
        TicketType soldTier = TicketType.builder().id(31L).event(event).showing(s2).name("GA").soldQuantity(2).totalQuantity(50).status(TicketTypeStatus.OPEN).build();

        when(showings.findById(22L)).thenReturn(Optional.of(s2));
        when(showings.findByEventIdOrderByStartTimeAscIdAsc(10L)).thenReturn(List.of(s1, s2));
        when(types.findByShowingIdOrderByIdAsc(22L)).thenReturn(List.of(soldTier));
        when(types.findByIdForUpdate(31L)).thenReturn(Optional.of(soldTier));

        TicketTypesService service = new TicketTypesService(
                events, showings, types, mock(TicketRepository.class), orders,
                mock(OrderItemRepository.class), lock, noopTxTemplate(), CLOCK, mock(ApplicationEventPublisher.class));

        assertThatThrownBy(() -> service.deleteShowing(22L))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> assertThat(((AuthException) ex).getErrorCode()).isEqualTo("SHOWING_HAS_SALES"));
    }
}
