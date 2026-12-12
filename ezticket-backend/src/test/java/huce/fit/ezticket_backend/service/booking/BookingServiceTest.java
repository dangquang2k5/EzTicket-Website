package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.dto.booking.HoldTicketRequest;
import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.function.Supplier;
import java.util.stream.Stream;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BookingServiceTest {
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-10-23T12:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final LocalDateTime NOW = LocalDateTime.now(CLOCK);
    @Mock TicketInventoryLock locks;
    @Mock ReservationStore reservations;
    @Mock UserRepository users;
    @Mock TicketTypeRepository types;
    @Mock OrderRepository orders;
    @Mock OrderItemRepository items;
    @Mock ApplicationEventPublisher events;
    private BookingService service;
    private User buyer;
    private Event event;
    private EventShowing showing;

    /** Runs Spring transaction synchronization without opening any database connection. */
    private static class InMemoryTransactions extends AbstractPlatformTransactionManager {
        @Override protected Object doGetTransaction() { return new Object(); }
        @Override protected void doBegin(Object transaction, TransactionDefinition definition) { }
        @Override protected void doCommit(DefaultTransactionStatus status) { }
        @Override protected void doRollback(DefaultTransactionStatus status) { }
    }

    @BeforeEach void setup() {
        service = new BookingService(locks, reservations, users, types, orders, items, CLOCK, new InMemoryTransactions(), 600, events);
        buyer = User.builder().id(1L).email("buyer@test.local").fullName("Buyer").build();
        event = Event.builder().id(10L).status(EventStatus.OPEN).build();
        showing = EventShowing.builder().id(11L).event(event).status(ShowingStatus.OPEN)
                .startTime(NOW.plusDays(1)).endTime(NOW.plusDays(1).plusHours(2)).build();
        // The lock transport is shared scaffolding; tests below exercise the business callback.
        lenient().when(locks.withLocks(anyCollection(), any())).thenAnswer(call -> ((Supplier<?>) call.getArgument(1)).get());
    }

    private TicketType tier(long id, String price, int total, int sold) {
        return TicketType.builder().id(id).event(event).showing(showing).name("Tier " + id)
                .price(new BigDecimal(price)).totalQuantity(total).soldQuantity(sold).maxPerOrder(4).build();
    }
    private HoldTicketRequest request(long id, int quantity) {
        return new HoldTicketRequest(List.of(new HoldTicketRequest.Item(id, quantity)));
    }
    private void available(TicketType... selected) {
        when(users.findByEmail(buyer.getEmail())).thenReturn(Optional.of(buyer));
        for (var type : selected) when(types.findByIdForUpdateNowait(type.getId())).thenReturn(Optional.of(type));
    }
    private void saveOrder() {
        when(orders.saveAndFlush(any(Order.class))).thenAnswer(call -> {
            Order order = call.getArgument(0);
            order.setId(42L);
            return order;
        });
    }

    @ParameterizedTest(name = "{0} × {1} = {2}")
    @CsvSource({"100000,2,200000", "100000.25,3,300000.75", "0.10,3,0.30", "0,2,0", "9999999999.99,4,39999999999.96"})
    void hold_validQuantity_calculatesTotalFromExactServerPrice(String price, int quantity, String expected) {
        var type = tier(2, price, 100, 0);
        available(type);
        saveOrder();
        var response = service.hold(buyer.getEmail(), request(2, quantity));
        assertThat(response.totalAmount()).isEqualByComparingTo(expected);
        var captured = ArgumentCaptor.forClass(Order.class);
        verify(orders).saveAndFlush(captured.capture());
        var line = captured.getValue().getOrderItems().getFirst();
        assertThat(line.getUnitPrice()).isEqualByComparingTo(price);
        assertThat(line.getQuantity()).isEqualTo(quantity);
        assertThat(line.getSubtotal()).isEqualByComparingTo(expected);
        assertThat(response.expiresAt().toInstant()).isEqualTo(CLOCK.instant().plusSeconds(600));
        assertThat(response.serverTime().getOffset()).isEqualTo(ZoneOffset.ofHours(7));
        verify(reservations).create(42L, response.orderCode(), NOW.plusSeconds(600));
        assertThat(type.getSoldQuantity()).isZero(); // Holding does not permanently deduct inventory.
        verify(types, never()).save(any());
    }

    @Test void hold_multipleTiers_locksInIdOrderAndSnapshotsPrices() {
        var first = tier(2, "100.25", 10, 0);
        var second = tier(9, "25.10", 10, 0);
        available(first, second);
        saveOrder();
        var response = service.hold(buyer.getEmail(), new HoldTicketRequest(List.of(
                new HoldTicketRequest.Item(9L, 3), new HoldTicketRequest.Item(2L, 2))));
        assertThat(response.totalAmount()).isEqualByComparingTo("275.80");
        var ordered = inOrder(types);
        ordered.verify(types).findByIdForUpdateNowait(2L);
        ordered.verify(types).findByIdForUpdateNowait(9L);
        var captured = ArgumentCaptor.forClass(Order.class);
        verify(orders).saveAndFlush(captured.capture());
        first.setPrice(new BigDecimal("999999"));
        assertThat(captured.getValue().getOrderItems().getFirst().getUnitPrice()).isEqualByComparingTo("100.25");
    }

    @Test void hold_quantityExceedsUnreservedStock_throwsSoldOut() {
        var type = tier(2, "100", 10, 3);
        available(type);
        when(items.heldQuantity(2L, NOW)).thenReturn(5L);
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request(2, 3)))
                .isInstanceOf(BookingException.class).extracting("errorCode").isEqualTo("TICKET_SOLD_OUT");
        verifyNoInteractions(orders, reservations, events);
    }

    @Test void hold_quantityEqualsRemainingStock_createsHold() {
        var type = tier(2, "100", 10, 3);
        available(type);
        when(items.heldQuantity(2L, NOW)).thenReturn(5L);
        saveOrder();
        assertThat(service.hold(buyer.getEmail(), request(2, 2)).totalAmount()).isEqualByComparingTo("200");
        assertThat(type.getSoldQuantity()).isEqualTo(3);
    }

    static Stream<Arguments> invalidRequests() {
        return Stream.of(Arguments.of(null, "INVALID_ITEMS"),
                Arguments.of(new HoldTicketRequest(List.of()), "INVALID_ITEMS"),
                Arguments.of(new HoldTicketRequest(Collections.nCopies(11, new HoldTicketRequest.Item(1L, 1))), "INVALID_ITEMS"),
                Arguments.of(new HoldTicketRequest(Arrays.asList((HoldTicketRequest.Item) null)), "INVALID_QUANTITY"),
                Arguments.of(new HoldTicketRequest(List.of(new HoldTicketRequest.Item(null, 1))), "INVALID_QUANTITY"),
                Arguments.of(new HoldTicketRequest(List.of(new HoldTicketRequest.Item(0L, 1))), "INVALID_QUANTITY"),
                Arguments.of(new HoldTicketRequest(List.of(new HoldTicketRequest.Item(1L, null))), "INVALID_QUANTITY"),
                Arguments.of(new HoldTicketRequest(List.of(new HoldTicketRequest.Item(1L, 0))), "INVALID_QUANTITY"),
                Arguments.of(new HoldTicketRequest(List.of(new HoldTicketRequest.Item(1L, -1))), "INVALID_QUANTITY"),
                Arguments.of(new HoldTicketRequest(List.of(new HoldTicketRequest.Item(1L, 1), new HoldTicketRequest.Item(1L, 2))), "DUPLICATE_TICKET_TYPE"));
    }
    @ParameterizedTest @MethodSource("invalidRequests")
    void hold_invalidRequest_rejectsBeforeAcquiringLocks(HoldTicketRequest request, String code) {
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request)).isInstanceOf(BookingException.class)
                .extracting("errorCode").isEqualTo(code);
        verifyNoInteractions(locks, users, types, orders, reservations);
    }

    @ParameterizedTest @EnumSource(value = EventStatus.class, names = {"DRAFT", "CLOSED", "ENDED"})
    void hold_eventNotOpen_rejectsBooking(EventStatus status) {
        var type = tier(2, "100", 10, 0);
        event.setStatus(status);
        available(type);
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request(2, 1))).extracting("errorCode").isEqualTo("EVENT_NOT_OPEN");
        verifyNoInteractions(orders, reservations);
    }

    @ParameterizedTest @EnumSource(value = ShowingStatus.class, names = {"CLOSED", "CANCELLED", "SOLD_OUT"})
    void hold_unavailableShowing_rejectsBooking(ShowingStatus status) {
        showing.setStatus(status);
        available(tier(2, "100", 10, 0));
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request(2, 1))).extracting("errorCode")
                .isEqualTo(status == ShowingStatus.SOLD_OUT ? "TICKET_SOLD_OUT" : "SHOWING_NOT_OPEN");
    }

    @Test void hold_showingStartsNow_rejectsBooking() {
        showing.setStartTime(NOW);
        available(tier(2, "100", 10, 0));
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request(2, 1))).extracting("errorCode").isEqualTo("SHOWING_NOT_OPEN");
    }

    @ParameterizedTest @EnumSource(value = TicketTypeStatus.class, names = {"CLOSED", "SOLD_OUT"})
    void hold_unavailableTicketType_rejectsBooking(TicketTypeStatus status) {
        var type = tier(2, "100", 10, 0);
        type.setStatus(status);
        available(type);
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request(2, 1))).extracting("errorCode")
                .isEqualTo(status == TicketTypeStatus.CLOSED ? "TICKET_TYPE_CLOSED" : "TICKET_SOLD_OUT");
    }

    @Test void hold_quantityAbovePerOrderLimit_throwsInvalidQuantity() {
        available(tier(2, "100", 10, 0));
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request(2, 5))).extracting("errorCode").isEqualTo("INVALID_QUANTITY");
    }

    @Test void hold_itemsFromDifferentShowings_throwsMixedShowings() {
        var first = tier(2, "100", 10, 0);
        var second = tier(9, "100", 10, 0);
        second.setShowing(EventShowing.builder().id(99L).event(event).startTime(NOW.plusDays(2)).build());
        available(first, second);
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), new HoldTicketRequest(List.of(
                new HoldTicketRequest.Item(2L, 1), new HoldTicketRequest.Item(9L, 1)))))
                .extracting("errorCode").isEqualTo("MIXED_SHOWINGS");
    }

    @Test void hold_lockedBuyer_throwsAccountUnavailable() {
        buyer.setStatus(UserStatus.LOCKED);
        when(users.findByEmail(buyer.getEmail())).thenReturn(Optional.of(buyer));
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request(2, 1))).extracting("errorCode").isEqualTo("ACCOUNT_UNAVAILABLE");
        verifyNoInteractions(types, orders, reservations);
    }

    @Test void hold_missingTicketType_rejectsWithoutCreatingOrder() {
        when(users.findByEmail(buyer.getEmail())).thenReturn(Optional.of(buyer));
        when(types.findByIdForUpdateNowait(2L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request(2, 1))).extracting("errorCode").isEqualTo("TICKET_TYPE_NOT_FOUND");
        verifyNoInteractions(orders, reservations);
    }

    @Test void hold_reservationWriteFails_removesMarkerAndSkipsEvents() {
        available(tier(2, "100", 10, 0));
        saveOrder();
        doThrow(new IllegalStateException("reservation unavailable")).when(reservations).create(eq(42L), anyString(), any());
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request(2, 1))).isInstanceOf(IllegalStateException.class);
        verify(reservations).remove(42L);
        verifyNoInteractions(events);
    }
}
