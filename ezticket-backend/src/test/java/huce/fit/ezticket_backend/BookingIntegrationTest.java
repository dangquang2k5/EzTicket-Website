package huce.fit.ezticket_backend;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.dto.booking.HoldTicketRequest;
import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.service.booking.*;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import org.junit.jupiter.api.Test;
import org.redisson.Redisson;
import org.redisson.api.RedissonClient;
import org.redisson.client.RedisException;
import org.redisson.config.Config;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.*;
import java.util.stream.IntStream;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.doAnswer;

class BookingIntegrationTest extends DatabaseTestSupport {
    @Autowired TicketInventoryLock inventoryLock;
    @Autowired PlatformTransactionManager transactionManager;
    @SpyBean ReservationStore reservations;

    private Map<String, Object> request(Long id, int quantity) {
        return Map.of("items", List.of(Map.of("ticketTypeId", id, "quantity", quantity)));
    }
    private ResponseEntity<JsonNode> hold(Long id, int quantity) {
        return post("/api/bookings/hold", request(id, quantity), token);
    }
    private Long orderId(ResponseEntity<JsonNode> response) {
        assertThat(response.getStatusCode().value()).isEqualTo(201);
        return response.getBody().path("data").path("orderId").asLong();
    }

    @Test
    void cardsUseEditedDescriptionWithoutWaitingForCacheExpiry() {
        ticketType("Standard", 2);
        for (String text : List.of("Before", "After")) {
            jdbc.update("update events set description = ? where id = ?", "<b>" + text + "</b>", event.getId());
            assertThat(get("/api/events/cards", null).getBody().path("data").get(0).path("descriptionText").asText())
                    .isEqualTo(text);
        }
    }

    @Test
    void cardsSeparateFullyHeldShowingFromLaterAvailableShowing() {
        var first = ticketType("Early", 1);
        var later = ticketType("Late", 3);
        later.setShowing(showings.save(EventShowing.builder().event(event)
                .startTime(event.getStartTime().plusHours(2)).build()));
        types.save(later);
        orderId(hold(first.getId(), 1));
        var slots = get("/api/events/cards", null).getBody().at("/data/0/showings");
        assertThat(slots.size()).isEqualTo(2);
        assertThat(slots.at("/0/availableQuantity").asInt(-1)).isZero();
        assertThat(slots.at("/0/status").asText()).isEqualTo("SOLD_OUT");
        assertThat(slots.at("/1/availableQuantity").asInt(-1)).isEqualTo(3);
        assertThat(slots.at("/1/id").asLong()).isEqualTo(later.getShowing().getId());
        assertThat(slots.at("/1/minPrice").decimalValue()).isEqualByComparingTo("100000");
    }

    @Test
    void cardPriceTracksFreeStockAndFallsBackToPaidTickets() {
        var free = ticketType("Free", 1);
        ticketType("VIP", 5);
        jdbc.update("update ticket_types set price = 0 where id = ?", free.getId());
        assertThat(firstCardPrice()).isZero();
        var order = orderId(hold(free.getId(), 1));
        assertThat(firstCardPrice()).isEqualByComparingTo("100000");
        jdbc.update("update orders set hold_expires_at = ? where id = ?", java.time.LocalDateTime.now(bookingClock).minusMinutes(1), order);
        assertThat(firstCardPrice()).isZero();
        jdbc.update("update ticket_types set sold_quantity = 1 where id = ?", free.getId());
        assertThat(firstCardPrice()).isEqualByComparingTo("100000");
    }

    private java.math.BigDecimal firstCardPrice() {
        var price = get("/api/events/cards", null).getBody().at("/data/0/minPrice");
        assertThat(price.isNumber()).isTrue();
        return price.decimalValue();
    }

    @Test
    void cards_activeHold_isolatedByEventAndReflectsAvailability() {
        var tier = ticketType("VIP", 10);
        orderId(hold(tier.getId(), 2));
        var second = events.save(Event.builder().category(event.getCategory()).title("Second").slug("second")
                .venue("Ha Noi").status(EventStatus.OPEN).startTime(event.getStartTime().plusDays(3)).build());
        showings.save(EventShowing.builder().event(second).startTime(second.getStartTime()).build());
        var response = rest.getForEntity("/api/events/cards", JsonNode.class);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        var rows = response.getBody().path("data");
        assertThat(rows.size()).isEqualTo(2);
        assertThat(rows.get(0).path("id").asLong()).isEqualTo(event.getId());
        assertThat(rows.get(0).path("availableQuantity").asLong()).isEqualTo(8);
        assertThat(rows.get(0).path("heldQuantity").asLong(-1)).isEqualTo(2);
        assertThat(rows.get(0).path("openTierCount").asInt(-1)).isOne();
        assertThat(rows.get(1).path("openTierCount").asInt(-1)).isZero();
        assertThat(rows.get(0).path("minPrice").decimalValue()).isEqualByComparingTo("100000");
        assertThat(rows.get(0).has("ticketTypes")).isFalse();
        assertThat(rows.get(0).at("/showings/0").has("ticketTypes")).isFalse();
        assertThat(rows.get(1).path("tierCount").asInt(-1)).isZero();
        assertThat(rows.get(1).path("showings").size()).isOne();
    }

    @Test
    void holdReservesOnlyRequestedQuantityFor600SecondsWithServerPrices() {
        TicketType type = ticketType("VIP", 10);
        var response = hold(type.getId(), 2);
        Long id = orderId(response);
        JsonNode data = response.getBody().path("data");
        assertThat(data.path("status").asText()).isEqualTo("HOLDING");
        assertThat(data.path("totalAmount").decimalValue()).isEqualByComparingTo("200000");
        assertThat(Duration.between(OffsetDateTime.parse(data.path("serverTime").asText()),
                OffsetDateTime.parse(data.path("expiresAt").asText()))).isEqualTo(Duration.ofSeconds(600));
        assertThat(redisson.getBucket(ReservationStore.key(id)).remainTimeToLive()).isBetween(590000L, 600000L);
        assertThat(redisson.getLock(TicketInventoryLock.key(type.getId())).isLocked()).isFalse();
        assertThat(hold(type.getId(), 4).getStatusCode().value()).isEqualTo(201);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(jdbc.queryForObject("select sum(quantity) from order_items", Integer.class)).isEqualTo(6);
    }

    @Test
    void concurrentBuyersOfLastTicketProduceOneHoldAndConflicts() throws Exception {
        TicketType type = ticketType("Last ticket", 1);
        try (var pool = Executors.newFixedThreadPool(30)) {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<ResponseEntity<JsonNode>>> futures = IntStream.range(0, 30)
                    .mapToObj(i -> pool.submit(() -> { start.await(); return hold(type.getId(), 1); })).toList();
            start.countDown();
            int successes = 0;
            for (var future : futures) {
                var result = future.get(20, TimeUnit.SECONDS);
                if (result.getStatusCode().value() == 201) successes++;
                else {
                    assertThat(result.getStatusCode().value()).isEqualTo(409);
                    assertThat(result.getBody().path("errorCode").asText()).isIn("TICKET_BUSY", "TICKET_SOLD_OUT");
                }
            }
            assertThat(successes).isEqualTo(1);
        }
        assertThat(orders.count()).isEqualTo(1);
        assertThat(jdbc.queryForObject("select sum(quantity) from order_items", Integer.class)).isEqualTo(1);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
    }

    @Test
    void independentRedisClientCausesImmediateConflictAndPartialLocksAreReleased() throws Exception {
        TicketType first = ticketType("First", 5);
        TicketType second = ticketType("Second", 5);
        RedissonClient other = Redisson.create(new Config(redisson.getConfig()));
        try {
            var foreignLock = other.getLock(TicketInventoryLock.key(second.getId()));
            foreignLock.lock(600, TimeUnit.SECONDS);
            long start = System.nanoTime();
            var result = post("/api/bookings/hold", new HoldTicketRequest(List.of(
                    new HoldTicketRequest.Item(second.getId(), 1), new HoldTicketRequest.Item(first.getId(), 1))), token);
            assertThat(result.getStatusCode().value()).isEqualTo(409);
            assertThat(result.getBody().path("errorCode").asText()).isEqualTo("TICKET_BUSY");
            assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(2));
            assertThat(redisson.getLock(TicketInventoryLock.key(first.getId())).isLocked()).isFalse();
            assertThat(foreignLock.isHeldByCurrentThread()).isTrue();
            foreignLock.unlock();
            assertThat(hold(first.getId(), 1).getStatusCode().value()).isEqualTo(201);
        } finally { other.shutdown(); }
    }

    @Test
    void inventoryLockHasBoundedLeaseAndEnclosesTransactionCommit() {
        TicketType type = ticketType("VIP", 3);
        inventoryLock.withLocks(List.of(type.getId()), () -> {
            var lock = redisson.getLock(TicketInventoryLock.key(type.getId()));
            assertThat(lock.remainTimeToLive()).isBetween(590000L, 600000L);
            new TransactionTemplate(transactionManager).execute(status -> {
                org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                    new org.springframework.transaction.support.TransactionSynchronization() {
                        @Override public void afterCommit() { assertThat(lock.isHeldByCurrentThread()).isTrue(); }
                    });
                return null;
            });
            return null;
        });
        assertThat(redisson.getLock(TicketInventoryLock.key(type.getId())).isLocked()).isFalse();
    }

    @Test
    void soldAndHeldTicketsAreBothExcludedAndMultiTierFailureIsAtomic() {
        TicketType first = ticketType("VIP", 3);
        first.setSoldQuantity(2);
        types.save(first);
        TicketType second = ticketType("Standard", 1);
        Long existing = orderId(hold(second.getId(), 1));
        var result = post("/api/bookings/hold", new HoldTicketRequest(List.of(
                new HoldTicketRequest.Item(first.getId(), 1), new HoldTicketRequest.Item(second.getId(), 1))), token);
        assertThat(result.getStatusCode().value()).isEqualTo(409);
        assertThat(result.getBody().path("errorCode").asText()).isEqualTo("TICKET_SOLD_OUT");
        assertThat(orders.count()).isEqualTo(1);
        assertThat(redisson.getBucket(ReservationStore.key(existing)).isExists()).isTrue();
        assertThat(hold(first.getId(), 2).getStatusCode().value()).isEqualTo(409);
        assertThat(hold(first.getId(), 1).getStatusCode().value()).isEqualTo(201);
    }

    @Test
    void successfulMultiTierOrderSnapshotsEveryLine() {
        TicketType first = ticketType("VIP", 5);
        TicketType second = ticketType("Standard", 5);
        var response = post("/api/bookings/hold", new HoldTicketRequest(List.of(
                new HoldTicketRequest.Item(first.getId(), 2), new HoldTicketRequest.Item(second.getId(), 3))), token);
        Long id = orderId(response);
        Order order = orders.findForMail(id).orElseThrow();
        assertThat(order.getOrderItems()).hasSize(2);
        assertThat(order.getTotalAmount()).isEqualByComparingTo("500000");
    }

    @Test
    void redisFailureAfterWritingMarkerRollsBackWholeOrderWithoutTouchingAnotherHold() {
        TicketType type = ticketType("VIP", 3);
        Long existing = orderId(hold(type.getId(), 1));
        doAnswer(call -> {
            call.callRealMethod();
            throw new RedisException("Injected timeout after SET");
        }).when(reservations).create(anyLong(), anyString(), any());
        var failed = hold(type.getId(), 1);
        assertThat(failed.getStatusCode().value()).isEqualTo(503);
        assertThat(failed.getBody().path("errorCode").asText()).isEqualTo("BOOKING_UNAVAILABLE");
        assertThat(orders.count()).isEqualTo(1);
        assertThat(redisson.getKeys().getKeysStreamByPattern("holding:order:*").toList()).containsExactly(ReservationStore.key(existing));
        assertThat(redisson.getLock(TicketInventoryLock.key(type.getId())).isLocked()).isFalse();
    }

    @Test
    void losingRedisMarkerCannotReleaseAnUnexpiredHold() {
        TicketType type = ticketType("VIP", 1);
        Long id = orderId(hold(type.getId(), 1));
        redisson.getBucket(ReservationStore.key(id)).delete();
        assertThat(hold(type.getId(), 1).getStatusCode().value()).isEqualTo(409);
        assertThat(orders.count()).isEqualTo(1);
    }

    @Test
    void databaseCommitFailureAlsoRemovesRedisMarker() {
        TicketType type = ticketType("VIP", 1);
        jdbc.execute("ALTER TABLE orders ALTER CONSTRAINT fk_orders_users DEFERRABLE INITIALLY DEFERRED");
        try {
            doAnswer(call -> {
                call.callRealMethod();
                // The deferred FK fails only at commit, after the Redis marker has been written.
                jdbc.update("update orders set user_id = -1 where id = ?", call.getArgument(0, Long.class));
                return null;
            }).when(reservations).create(anyLong(), anyString(), any());
            var response = hold(type.getId(), 1);
            assertThat(response.getStatusCode().value()).isEqualTo(409);
            assertThat(response.getBody().path("errorCode").asText()).isEqualTo("DATA_INTEGRITY_VIOLATION");
            assertThat(orders.count()).isZero();
            assertThat(redisson.getKeys().getKeysStreamByPattern("holding:order:*").toList()).isEmpty();
            assertThat(redisson.getLock(TicketInventoryLock.key(type.getId())).isLocked()).isFalse();
        } finally {
            jdbc.execute("ALTER TABLE orders ALTER CONSTRAINT fk_orders_users NOT DEFERRABLE");
        }
    }

    @Test
    void requestCannotMixEventsOrHoldClosedTicketTypes() {
        TicketType first = ticketType("VIP", 5);
        Event otherEvent = events.save(Event.builder().category(event.getCategory()).title("Other event")
                .slug("other-event").venue("Ha Noi").status(EventStatus.OPEN)
                .startTime(event.getStartTime()).endTime(event.getEndTime()).build());
        TicketType second = ticketType("Standard", 5);
        second.setEvent(otherEvent);
        second.setShowing(showings.save(huce.fit.ezticket_backend.entity.EventShowing.builder().event(otherEvent)
                .startTime(otherEvent.getStartTime()).endTime(otherEvent.getEndTime()).build()));
        types.save(second);
        var response = post("/api/bookings/hold", new HoldTicketRequest(List.of(
                new HoldTicketRequest.Item(first.getId(), 1), new HoldTicketRequest.Item(second.getId(), 1))), token);
        assertThat(response.getStatusCode().value()).isEqualTo(400);
        assertThat(response.getBody().path("errorCode").asText()).isEqualTo("MIXED_EVENTS");
        first.setStatus(TicketTypeStatus.CLOSED);
        types.save(first);
        assertThat(hold(first.getId(), 1).getBody().path("errorCode").asText()).isEqualTo("TICKET_TYPE_CLOSED");
        assertThat(orders.count()).isZero();
    }

    @Test
    void postgresStillRejectsContentionWhenRedisLockIsLost() throws Exception {
        TicketType type = ticketType("VIP", 1);
        CountDownLatch rowLocked = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        try (var pool = Executors.newSingleThreadExecutor()) {
            Future<?> transaction = pool.submit(() -> inventoryLock.withLocks(List.of(type.getId()), () ->
                    new TransactionTemplate(transactionManager).execute(status -> {
                        types.findByIdForUpdateNowait(type.getId()).orElseThrow();
                        rowLocked.countDown();
                        try { if (!release.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Test timed out"); }
                        catch (InterruptedException e) { throw new IllegalStateException(e); }
                        return null;
                    })));
            try {
                assertThat(rowLocked.await(5, TimeUnit.SECONDS)).isTrue();
                redisson.getKeys().delete(TicketInventoryLock.key(type.getId()));
                var result = hold(type.getId(), 1);
                assertThat(result.getStatusCode().value()).isEqualTo(409);
                assertThat(result.getBody().path("errorCode").asText()).isEqualTo("TICKET_BUSY");
                assertThat(orders.count()).isZero();
            } finally { release.countDown(); }
            transaction.get(5, TimeUnit.SECONDS);
        }
        assertThat(hold(type.getId(), 1).getStatusCode().value()).isEqualTo(201);
    }

    @Test
    void invalidRequestsAndMissingAuthenticationDoNotCreateHolds() {
        TicketType type = ticketType("VIP", 10);
        assertThat(post("/api/bookings/hold", request(type.getId(), 1), null).getStatusCode().value()).isEqualTo(401);
        assertThat(hold(type.getId(), 0).getStatusCode().value()).isEqualTo(400);
        assertThat(hold(type.getId(), -1).getStatusCode().value()).isEqualTo(400);
        assertThat(hold(type.getId(), 5).getStatusCode().value()).isEqualTo(400);
        assertThat(hold(999999L, 1).getStatusCode().value()).isEqualTo(404);
        assertThat(post("/api/bookings/hold", Map.of("items", List.of()), token).getStatusCode().value()).isEqualTo(400);
        assertThat(post("/api/bookings/hold", new HoldTicketRequest(List.of(
                new HoldTicketRequest.Item(type.getId(), 1), new HoldTicketRequest.Item(type.getId(), 1))), token).getStatusCode().value()).isEqualTo(400);
        var decimalQuantity = post("/api/bookings/hold",
                "{\"items\":[{\"ticketTypeId\":" + type.getId() + ",\"quantity\":1.5}]}", token);
        assertThat(decimalQuantity.getStatusCode().value()).isEqualTo(400);
        assertThat(decimalQuantity.getBody().path("errorCode").asText()).isEqualTo("VALIDATION_ERROR");
        User admin = users.save(User.builder().fullName("Admin").email("admin@example.test")
                .passwordHash(passwords.encode("Password123!")).role(UserRole.ADMIN).status(UserStatus.ACTIVE).build());
        String adminToken = jwt.generateAccessToken(admin.getEmail(), admin.getRole().name());
        var decimalTierQuantity = rest.exchange("/api/admin/ticket-types/" + type.getId(),
                org.springframework.http.HttpMethod.PUT,
                new org.springframework.http.HttpEntity<>("{\"totalQuantity\":1.5}", bearer(adminToken)),
                JsonNode.class);
        assertThat(decimalTierQuantity.getStatusCode().value()).isEqualTo(400);
        assertThat(decimalTierQuantity.getBody().path("errorCode").asText()).isEqualTo("VALIDATION_ERROR");
        var manualSoldOut = rest.exchange("/api/admin/ticket-types/" + type.getId(),
                org.springframework.http.HttpMethod.PUT,
                new org.springframework.http.HttpEntity<>("{\"status\":\"SOLD_OUT\"}", bearer(adminToken)),
                JsonNode.class);
        assertThat(manualSoldOut.getStatusCode().value()).isEqualTo(400);
        assertThat(manualSoldOut.getBody().path("errorCode").asText()).isEqualTo("CANNOT_MARK_SOLD_OUT");
        var manualClosed = rest.exchange("/api/admin/ticket-types/" + type.getId(),
                org.springframework.http.HttpMethod.PUT,
                new org.springframework.http.HttpEntity<>("{\"status\":\"CLOSED\"}", bearer(adminToken)),
                JsonNode.class);
        assertThat(manualClosed.getStatusCode().value()).isEqualTo(200);
        assertThat(manualClosed.getBody().path("data").path("status").asText()).isEqualTo("CLOSED");
        assertThat(orders.count()).isZero();
    }

    @Test
    void closedEventsAndLockedUsersCannotHold() {
        TicketType type = ticketType("VIP", 10);
        event.setStatus(EventStatus.CLOSED);
        events.save(event);
        assertThat(hold(type.getId(), 1).getBody().path("errorCode").asText()).isEqualTo("EVENT_NOT_OPEN");
        buyer.setStatus(UserStatus.LOCKED);
        users.save(buyer);
        assertThat(hold(type.getId(), 1).getStatusCode().value()).isEqualTo(401);
        assertThat(orders.count()).isZero();
    }
}
