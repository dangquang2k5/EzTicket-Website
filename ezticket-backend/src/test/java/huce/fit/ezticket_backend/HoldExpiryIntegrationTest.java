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
    void realTtlReleasesStockEvenBeforeCleanupJobThenCleanupIsIdempotent() {
        var type = ticketType("Last", 1);
        var body = Map.of("items", List.of(Map.of("ticketTypeId", type.getId(), "quantity", 1)));
        var first = post("/api/v1/bookings/hold", body, token);
        assertThat(first.getStatusCode().value()).isEqualTo(201);
        Long firstId = first.getBody().path("data").path("orderId").asLong();
        await().atMost(Duration.ofSeconds(6)).until(() -> !redisson.getBucket(ReservationStore.key(firstId)).isExists());
        assertThat(orders.findById(firstId).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        var second = post("/api/v1/bookings/hold", body, token);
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
        Long paidId = post("/api/v1/bookings/hold", body, token).getBody().path("data").path("orderId").asLong();
        Long cancelledId = post("/api/v1/bookings/hold", body, token).getBody().path("data").path("orderId").asLong();
        jdbc.update("update orders set status = 'PAID', hold_expires_at = CURRENT_TIMESTAMP - interval '1 hour' where id = ?", paidId);
        jdbc.update("update orders set status = 'CANCELLED', hold_expires_at = CURRENT_TIMESTAMP - interval '1 hour' where id = ?", cancelledId);
        jdbc.update("update ticket_types set sold_quantity = 1 where id = ?", type.getId());
        assertThat(expiry.expireOverdueHolds()).isZero();
        assertThat(orders.findById(paidId).orElseThrow().getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(orders.findById(cancelledId).orElseThrow().getStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(1);
    }
}
