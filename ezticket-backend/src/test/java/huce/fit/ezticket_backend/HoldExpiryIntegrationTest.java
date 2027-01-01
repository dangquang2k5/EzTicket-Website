package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.service.booking.OrderExpiryService;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/** Accelerate only the business TTL; Redis expiry and PostgreSQL queries are real. */
@TestPropertySource(properties = "app.booking.hold-ttl-seconds=2")
class HoldExpiryIntegrationTest extends DatabaseTestSupport {
    @Autowired OrderExpiryService expiry;

    @Test
    void scanDetectsEndedEventEvenWhenLastShowingAlreadyClosed() {
        ticketType("Standard", 2);
        assertThat(expiry.dueWork().getSchedules()).isFalse();
        assertThat(expiry.dueWork().getHolds()).isFalse();
        jdbc.update("update event_showings set start_time = timestamp '2020-01-01', end_time = null, status = 'CLOSED' where event_id = ?", event.getId());
        assertThat(expiry.dueWork().getSchedules()).isTrue();
        assertThat(expiry.syncPastShowingsAndEvents()).isOne();
        assertThat(expiry.dueWork().getSchedules()).isFalse();
    }

    @Test
    void realTtlReleasesStockEvenBeforeCleanupJobThenCleanupIsIdempotent() {
        var type = ticketType("Last", 1);
        var body = Map.of("items", List.of(Map.of("ticketTypeId", type.getId(), "quantity", 1)));
        var first = post("/api/bookings/hold", body, token);
        assertThat(first.getStatusCode().value()).isEqualTo(201);
        Long firstId = first.getBody().path("data").path("orderId").asLong();
        await().atMost(Duration.ofSeconds(6)).until(() -> !redisson.getBucket(ReservationStore.key(firstId)).isExists());
        assertThat(orders.findById(firstId).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(expiry.dueWork().getHolds()).isTrue();
        var second = post("/api/bookings/hold", body, token);
        assertThat(second.getStatusCode().value()).isEqualTo(201);
        assertThat(expiry.expireOverdueHolds()).isEqualTo(1);
        assertThat(expiry.expireOverdueHolds()).isZero();
        assertThat(orders.findById(firstId).orElseThrow().getStatus()).isEqualTo(OrderStatus.EXPIRED);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
    }

    @Test
    void cleanupNeverExpiresPaidOrCancelledOrdersOrDecrementsSoldQuantity() {
        var type = ticketType("VIP", 4);
        var body = Map.of("items", List.of(Map.of("ticketTypeId", type.getId(), "quantity", 1)));
        Long paidId = post("/api/bookings/hold", body, token).getBody().path("data").path("orderId").asLong();
        Long cancelledId = post("/api/bookings/hold", body, token).getBody().path("data").path("orderId").asLong();
        jdbc.update("update orders set status = 'PAID', hold_expires_at = CURRENT_TIMESTAMP - interval '1 hour' where id = ?", paidId);
        jdbc.update("update orders set status = 'CANCELLED', hold_expires_at = CURRENT_TIMESTAMP - interval '1 hour' where id = ?", cancelledId);
        jdbc.update("update ticket_types set sold_quantity = 1 where id = ?", type.getId());
        assertThat(expiry.expireOverdueHolds()).isZero();
        assertThat(orders.findById(paidId).orElseThrow().getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(orders.findById(cancelledId).orElseThrow().getStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(1);
    }

    private long holdUntil(long tierId, java.time.LocalDateTime deadline) {
        var response = post("/api/bookings/hold", Map.of("items", List.of(
                Map.of("ticketTypeId", tierId, "quantity", 2))), token);
        assertThat(response.getStatusCode().value()).isEqualTo(201);
        long id = response.getBody().path("data").path("orderId").asLong();
        jdbc.update("update orders set hold_expires_at=? where id=?", deadline, id);
        return id;
    }

    @Test
    void ut038And039_stockChangesExactlyAtDeadlineBeforeCleanup() {
        var tier = ticketType("A", 10);
        var deadline = java.time.LocalDate.now(bookingClock).minusDays(1).atTime(10, 10);
        long id = holdUntil(tier.getId(), deadline);
        assertThat(orderItemRepository.heldQuantity(tier.getId(), deadline.minusSeconds(1))).isEqualTo(2);
        assertThat(orderItemRepository.heldQuantity(tier.getId(), deadline)).isZero();
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(expiry.expireOverdueHolds()).isOne();
        assertThat(expiry.expireOverdueHolds()).isZero();
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.EXPIRED);
        assertThat(types.findById(tier.getId()).orElseThrow().getSoldQuantity()).isZero();
    }

    @Test
    void ut090_cleanupOnlyExpiresOverdueHolds() {
        long tier = ticketType("A", 10).getId();
        var now = java.time.LocalDateTime.now(bookingClock);
        long overdue = holdUntil(tier, now.minusMinutes(1));
        long active = holdUntil(tier, now.plusMinutes(1));
        long paid = holdUntil(tier, now.minusMinutes(1));
        jdbc.update("update orders set status='PAID' where id=?", paid);
        assertThat(expiry.expireOverdueHolds()).isOne();
        assertThat(orders.findById(overdue).orElseThrow().getStatus()).isEqualTo(OrderStatus.EXPIRED);
        assertThat(orders.findById(active).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(orders.findById(paid).orElseThrow().getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(orderItemRepository.heldQuantity(tier, now)).isEqualTo(2);
    }
}
