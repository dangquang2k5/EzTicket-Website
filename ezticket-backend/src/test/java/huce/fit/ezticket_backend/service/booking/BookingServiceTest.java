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
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-10-23T03:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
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
        assertThat(response.status()).isEqualTo(OrderStatus.HOLDING);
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
        var type = tier(2, "120000", 10, 6);
        available(type);
        when(items.heldQuantity(2L, NOW)).thenReturn(2L);
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request(2, 3)))
                .isInstanceOf(BookingException.class).extracting("errorCode").isEqualTo("TICKET_SOLD_OUT");
        verifyNoInteractions(orders, reservations, events);
    }

    @Test void hold_quantityEqualsRemainingStock_createsHold() {
        var type = tier(2, "120000", 10, 6);
        available(type);
        when(items.heldQuantity(2L, NOW)).thenReturn(2L);
        saveOrder();
        assertThat(service.hold(buyer.getEmail(), request(2, 2)).totalAmount()).isEqualByComparingTo("240000");
        assertThat(type.getSoldQuantity()).isEqualTo(6);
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
        var type = tier(2, "100", 10, 0);
        type.setMaxPerOrder(2);
        available(type);
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), request(2, 3))).extracting("errorCode").isEqualTo("INVALID_QUANTITY");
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

    @ParameterizedTest
    @CsvSource({"1,120000", "4,480000"})
    void hold_boundaryQuantity_savesRequestedUnits(int quantity, String total) {
        available(tier(2, "120000", 10, 0));
        saveOrder();
        var result = service.hold(buyer.getEmail(), request(2, quantity));
        assertThat(result.status()).isEqualTo(OrderStatus.HOLDING);
        assertThat(result.totalAmount()).isEqualByComparingTo(total);
        assertThat(savedOrder().getOrderItems().getFirst().getQuantity()).isEqualTo(quantity);
    }

    private Order savedOrder() {
        var captured = ArgumentCaptor.forClass(Order.class);
        verify(orders).saveAndFlush(captured.capture());
        return captured.getValue();
    }

    private HoldTicketRequest twoTiers(int a, int b) {
        return new HoldTicketRequest(List.of(new HoldTicketRequest.Item(2L, a), new HoldTicketRequest.Item(9L, b)));
    }

    @ParameterizedTest
    @CsvSource({"2,2,4,4,400000", "3,2,4,4,520000", "2,1,4,4,320000", "2,3,2,3,480000"})
    void hold_twoTiers_enforcesSeparateLimits(int a, int b, int maxA, int maxB, String total) {
        var first = tier(2, "120000", 10, 0);
        var second = tier(9, "80000", 10, 0);
        first.setMaxPerOrder(maxA);
        second.setMaxPerOrder(maxB);
        available(first, second);
        saveOrder();
        var response = service.hold(buyer.getEmail(), twoTiers(a, b));
        assertThat(response.status()).isEqualTo(OrderStatus.HOLDING);
        assertThat(response.totalAmount()).isEqualByComparingTo(total);
        var lines = savedOrder().getOrderItems();
        assertThat(lines).extracting(OrderItem::getQuantity).containsExactly(a, b);
        assertThat(lines.getFirst().getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(120000L * a));
        assertThat(lines.getLast().getSubtotal()).isEqualByComparingTo(BigDecimal.valueOf(80000L * b));
    }

    @Test void hold_noActiveHolds_allowsLastUnit() {
        available(tier(2, "120000", 10, 9));
        when(items.heldQuantity(2L, NOW)).thenReturn(0L);
        saveOrder();
        assertThat(service.hold(buyer.getEmail(), request(2, 1)).status()).isEqualTo(OrderStatus.HOLDING);
    }

    @Test void hold_secondTierEmpty_rejectsWholeCart() {
        available(tier(2, "120000", 3, 0), tier(9, "80000", 3, 3));
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), twoTiers(1, 1)))
                .extracting("errorCode").isEqualTo("TICKET_SOLD_OUT");
        verifyNoInteractions(orders, reservations, events);
    }

    @Test void hold_differentEvents_rejectsWholeCart() {
        var second = tier(9, "80000", 3, 0);
        second.setEvent(Event.builder().id(20L).status(EventStatus.OPEN).build());
        second.setShowing(EventShowing.builder().id(22L).event(second.getEvent())
                .startTime(showing.getStartTime()).status(ShowingStatus.OPEN).build());
        available(tier(2, "120000", 3, 0), second);
        assertThatThrownBy(() -> service.hold(buyer.getEmail(), twoTiers(1, 1)))
                .extracting("errorCode").isEqualTo("MIXED_EVENTS");
        verifyNoInteractions(orders, reservations);
    }

    @Test void hold_secondShowing_usesOnlySelectedStock() {
        var second = tier(9, "120000", 3, 0);
        second.setShowing(EventShowing.builder().id(22L).event(event)
                .startTime(NOW.plusDays(2)).status(ShowingStatus.OPEN).build());
        available(second);
        saveOrder();
        service.hold(buyer.getEmail(), request(9, 2));
        var line = savedOrder().getOrderItems().getFirst();
        assertThat(line.getTicketType()).isSameAs(second);
        assertThat(second.getTotalQuantity() - line.getQuantity()).isOne();
        verify(items).heldQuantity(9L, NOW);
        verifyNoMoreInteractions(items);
    }

    @Test void hold_beforeMidnight_expiresNextDay() {
        var clock = Clock.fixed(Instant.parse("2027-01-10T16:55:00Z"), CLOCK.getZone());
        showing.setStartTime(LocalDateTime.now(clock).plusDays(1));
        showing.setEndTime(showing.getStartTime().plusHours(2));
        service = new BookingService(locks, reservations, users, types, orders, items, clock,
                new InMemoryTransactions(), 600, events);
        available(tier(2, "120000", 10, 0));
        saveOrder();
        var result = service.hold(buyer.getEmail(), request(2, 2));
        assertThat(result.expiresAt().toLocalDateTime()).isEqualTo(LocalDateTime.of(2027, 1, 11, 0, 5));
        assertThat(result.expiresAt().toInstant()).isEqualTo(clock.instant().plusSeconds(600));
    }

    @Test void hold_freeAndPaidTiers_chargesPaidLine() {
        available(tier(2, "0", 3, 0), tier(9, "80000", 3, 0));
        saveOrder();
        assertThat(service.hold(buyer.getEmail(), twoTiers(1, 1)).totalAmount()).isEqualByComparingTo("80000");
    }
}
