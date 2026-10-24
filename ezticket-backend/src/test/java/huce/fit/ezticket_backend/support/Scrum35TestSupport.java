package huce.fit.ezticket_backend.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.service.mail.OrderMailService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.*;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

/** SCRUM-35 uses the actual hold, verified IPN, issuance and PDF services. */
public abstract class Scrum35TestSupport extends VnpayTestSupport {
    @Autowired protected ObjectMapper objectMapper;
    @Autowired protected Clock bookingClock;
    @MockBean protected OrderMailService mail;

    protected User newUser(String email) {
        return users.save(User.builder().fullName("Buyer " + email).email(email)
                .passwordHash("unused-password-hash").role(UserRole.USER).status(UserStatus.ACTIVE).build());
    }

    protected User newAdmin(String email) {
        User user = newUser(email);
        user.setRole(UserRole.ADMIN);
        return users.save(user);
    }

    protected Event newEvent(String slug) {
        Category category = categories.save(Category.builder().name("Category " + slug)
                .slug("category-" + slug).build());
        LocalDateTime start = LocalDateTime.now(bookingClock).plusDays(10);
        return events.save(Event.builder().category(category).title("Event " + slug).slug(slug)
                .description("Description " + slug).venue("Ha Noi Theatre").city("Ha Noi")
                .startTime(start).endTime(start.plusHours(3)).status(EventStatus.OPEN).build());
    }

    protected TicketType newTicketType(Event event, String name, int total, int maxPerOrder) {
        EventShowing showing = showings.findByEventIdOrderByStartTimeAscIdAsc(event.getId()).stream()
                .findFirst().orElseGet(() -> showings.save(EventShowing.builder().event(event)
                        .startTime(event.getStartTime()).endTime(event.getEndTime()).build()));
        return types.save(TicketType.builder().event(event).showing(showing).name(name)
                .price(new BigDecimal("500000")).totalQuantity(total).soldQuantity(0)
                .maxPerOrder(maxPerOrder).status(TicketTypeStatus.OPEN).build());
    }

    protected String tokenFor(String email) { return jwt.generateAccessToken(email, "USER"); }
    protected String adminTokenFor(String email) { return jwt.generateAccessToken(email, "ADMIN"); }
    protected String uniqueSuffix() { return UUID.randomUUID().toString().substring(0, 8); }

    protected ResponseEntity<String> postJson(String path, Object body, String token) {
        return rest.postForEntity(path, new HttpEntity<>(body, bearer(token)), String.class);
    }

    protected ResponseEntity<String> getJson(String path, String token) {
        return rest.exchange(path, HttpMethod.GET, new HttpEntity<>(bearer(token)), String.class);
    }

    protected JsonNode readBody(ResponseEntity<String> response) {
        try { return objectMapper.readTree(response.getBody()); }
        catch (Exception e) { throw new IllegalStateException("Expected JSON: " + response.getBody(), e); }
    }

    protected String errorCode(ResponseEntity<String> response) {
        return readBody(response).path("errorCode").asText();
    }

    protected void checkoutAs(Long orderId, String token) {
        var response = postJson("/api/v1/payments/vnpay/orders/" + orderId + "/checkout", Map.of(), token);
        assertEquals(200, response.getStatusCode().value(), response.getBody());
    }

    protected void pay(Long orderId, String token) {
        checkoutAs(orderId, token);
        assertEquals("00", deliverNotification(success(orderId)));
    }

    /** Model VNPay retries only when the application explicitly asks for retry (99). */
    protected String deliverNotification(Map<String, String> callback) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(15);
        while (true) {
            String code = responseCode(notify(callback));
            if (!"99".equals(code)) return code;
            if (System.nanoTime() >= deadline) fail("VNPay IPN remained retryable after 15 seconds");
            pauseBeforeRetry();
        }
    }

    /** A fail-fast busy response does not mean stock was exhausted; retry only that error. */
    protected ResponseEntity<String> holdUntilSettled(Long ticketTypeId, String token) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(15);
        while (true) {
            var response = postJson("/api/v1/bookings/hold",
                    Map.of("items", List.of(Map.of("ticketTypeId", ticketTypeId, "quantity", 1))), token);
            if (response.getStatusCode().value() != 409 || !"TICKET_BUSY".equals(errorCode(response))) {
                return response;
            }
            if (System.nanoTime() >= deadline) fail("Hold remained busy after 15 seconds");
            pauseBeforeRetry();
        }
    }

    private void pauseBeforeRetry() {
        try { Thread.sleep(ThreadLocalRandom.current().nextInt(5, 30)); }
        catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while retrying", e);
        }
    }

    /** Independent SQL assertion: Redis contains an expiry marker, never stock counters. */
    protected long availableQuantity(Long ticketTypeId) {
        return jdbc.queryForObject("""
                SELECT tt.total_quantity - tt.sold_quantity - COALESCE((
                    SELECT SUM(i.quantity) FROM order_items i JOIN orders o ON o.id = i.order_id
                    WHERE i.ticket_type_id = tt.id AND o.status = 'HOLDING' AND o.hold_expires_at > ?
                ), 0) FROM ticket_types tt WHERE tt.id = ?
                """, Long.class, LocalDateTime.now(bookingClock), ticketTypeId);
    }

    protected long soldQuantity(Long ticketTypeId) {
        return jdbc.queryForObject("SELECT sold_quantity FROM ticket_types WHERE id = ?", Long.class, ticketTypeId);
    }

    protected <T> List<T> runConcurrently(List<Callable<T>> tasks) {
        ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
        CountDownLatch waiting = new CountDownLatch(tasks.size());
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<T>> futures = tasks.stream().map(task -> pool.submit(() -> {
                waiting.countDown();
                if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Start barrier timed out");
                return task.call();
            })).toList();
            assertTrue(waiting.await(10, TimeUnit.SECONDS), "All callers must reach the start barrier");
            start.countDown();
            List<T> results = new ArrayList<>();
            for (Future<T> future : futures) results.add(future.get(60, TimeUnit.SECONDS));
            return results;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Concurrent test interrupted", e);
        } catch (ExecutionException | TimeoutException e) {
            throw new IllegalStateException("Concurrent request failed", e);
        } finally {
            start.countDown();
            pool.shutdownNow();
        }
    }
}
