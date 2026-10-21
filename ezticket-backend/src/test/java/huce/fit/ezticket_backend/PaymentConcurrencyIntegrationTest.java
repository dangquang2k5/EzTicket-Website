package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import huce.fit.ezticket_backend.support.PaymentTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.stream.IntStream;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

class PaymentConcurrencyIntegrationTest extends PaymentTestSupport {
    @Autowired PlatformTransactionManager transactionManager;

    @Test
    void simultaneousDuplicateCallbacksOnlyDeductStockAndIssueOnce() throws Exception {
        var type = ticketType("Last", 1);
        Long id = hold(type, 1);
        checkout(id);
        var parameters = success(id);
        try (var pool = Executors.newFixedThreadPool(20)) {
            CountDownLatch start = new CountDownLatch(1);
            var futures = IntStream.range(0, 20).mapToObj(i -> pool.submit(() -> {
                start.await();
                return responseCode(notify(parameters));
            })).toList();
            start.countDown();
            int applied = 0;
            for (var future : futures) {
                String code = future.get(20, TimeUnit.SECONDS);
                assertThat(code).isIn("00", "02", "99");
                if ("00".equals(code)) applied++;
            }
            assertThat(applied).isEqualTo(1);
        }
        assertThat(responseCode(notify(parameters))).isEqualTo("02");
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(1);
        assertThat(tickets.findByOrderId(id)).hasSize(1);
    }

    @Test
    void differentOrdersCompetingForSameInventoryAreAllSafeOnProviderRetry() throws Exception {
        var type = ticketType("VIP", 5);
        List<Long> ids = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            Long id = hold(type, 1);
            checkout(id);
            ids.add(id);
        }
        var notifications = ids.stream().map(this::success).toList();
        try (var pool = Executors.newFixedThreadPool(5)) {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<String>> futures = notifications.stream().map(params -> pool.submit(() -> {
                start.await();
                return responseCode(notify(params));
            })).toList();
            start.countDown();
            for (var future : futures) assertThat(future.get(20, TimeUnit.SECONDS)).isIn("00", "99");
        }
        for (var parameters : notifications) assertThat(responseCode(notify(parameters))).isIn("00", "02");
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(5);
        assertThat(tickets.count()).isEqualTo(5);
        assertThat(orders.findAll()).allMatch(order -> order.getStatus() == OrderStatus.PAID);
    }

    @Test
    void paymentAndNewHoldUseSameInventoryGuard() throws Exception {
        var type = ticketType("VIP", 3);
        Long id = hold(type, 1);
        checkout(id);
        try (var pool = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            var payment = pool.submit(() -> { start.await(); return responseCode(notify(success(id))); });
            var reservation = pool.submit(() -> {
                start.await();
                return post("/api/v1/bookings/hold", Map.of("items", List.of(Map.of("ticketTypeId", type.getId(), "quantity", 2))), token);
            });
            start.countDown();
            assertThat(payment.get(20, TimeUnit.SECONDS)).isIn("00", "99");
            assertThat(reservation.get(20, TimeUnit.SECONDS).getStatusCode().value()).isIn(201, 409);
        }
        assertThat(responseCode(notify(success(id)))).isIn("00", "02");
        Long committed = jdbc.queryForObject("""
                select coalesce(sum(i.quantity), 0) from order_items i join orders o on o.id = i.order_id
                where i.ticket_type_id = ? and o.status = 'HOLDING' and o.hold_expires_at > CURRENT_TIMESTAMP
                """, Long.class, type.getId());
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity() + committed).isLessThanOrEqualTo(3);
        assertThat(tickets.findByOrderId(id)).hasSize(1);
    }

    @Test
    void pessimisticDatabaseLockWaitsAndExpiryIsRecheckedAfterAcquisition() throws Exception {
        var type = ticketType("VIP", 1);
        Long id = hold(type, 1);
        checkout(id);
        var parameters = success(id);
        CountDownLatch rowHeld = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var blocker = pool.submit(() -> new TransactionTemplate(transactionManager).execute(status -> {
                types.findByIdForUpdate(type.getId()).orElseThrow();
                rowHeld.countDown();
                try { if (!release.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Test timed out"); }
                catch (InterruptedException e) { throw new IllegalStateException(e); }
                return null;
            }));
            assertThat(rowHeld.await(5, TimeUnit.SECONDS)).isTrue();
            var callback = pool.submit(() -> notify(parameters));
            try {
                await().atMost(Duration.ofSeconds(5)).until(() -> redisson.getLock(TicketInventoryLock.key(type.getId())).isLocked());
                assertThat(callback.isDone()).isFalse();
                jdbc.update("update orders set hold_expires_at = CURRENT_TIMESTAMP - interval '1 hour' where id = ?", id);
            } finally { release.countDown(); }
            blocker.get(5, TimeUnit.SECONDS);
            assertThat(responseCode(callback.get(10, TimeUnit.SECONDS))).isEqualTo("00");
        }
        assertThat(orders.findById(id).orElseThrow().getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.EXPIRED);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(tickets.count()).isZero();
    }
}
