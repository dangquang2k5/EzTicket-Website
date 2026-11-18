package huce.fit.ezticket_backend.support;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.repository.*;
import huce.fit.ezticket_backend.security.JwtUtils;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;

public abstract class DatabaseTestSupport extends IntegrationTestSupport {
    @Autowired protected TestRestTemplate rest;
    @Autowired protected JdbcTemplate jdbc;
    @Autowired protected JwtUtils jwt;
    @Autowired protected UserRepository users;
    @Autowired protected CategoryRepository categories;
    @Autowired protected EventRepository events;
    @Autowired protected EventShowingRepository showings;
    @Autowired protected TicketTypeRepository types;
    @Autowired protected OrderRepository orders;
    @Autowired protected TicketRepository tickets;
    @Autowired protected PasswordEncoder passwords;
    @Autowired protected org.redisson.api.RedissonClient redisson;
    @Autowired @Qualifier("ticketTaskExecutor") private java.util.concurrent.Executor ticketExecutor;
    @Autowired private huce.fit.ezticket_backend.service.inventory.InventoryBroadcaster inventoryBroadcaster;
    protected User buyer;
    protected Event event;
    protected String token;

    @BeforeEach
    void fixtures() {
        awaitTicketWorkers();
        // JDK HttpClient preserves Origin and returns 401 bodies without HttpURLConnection retry errors.
        rest.getRestTemplate().setRequestFactory(new org.springframework.http.client.JdkClientHttpRequestFactory());
        jdbc.execute("TRUNCATE tickets, order_items, orders, ticket_types, event_showings, events, organizers, categories, users RESTART IDENTITY CASCADE");
        redisson.getKeys().flushdb();
        buyer = users.save(User.builder().fullName("Test Buyer").email("buyer@example.test")
                .passwordHash(passwords.encode("Password123!")).role(UserRole.USER).status(UserStatus.ACTIVE).build());
        Category category = categories.save(Category.builder().name("Music").slug("music").build());
        event = events.save(Event.builder().category(category).title("Test Event").slug("test-event")
                .venue("Ha Noi").status(EventStatus.OPEN).startTime(LocalDateTime.now(bookingClock).plusDays(1))
                .endTime(LocalDateTime.now(bookingClock).plusDays(2)).build());
        token = jwt.generateAccessToken(buyer.getEmail(), buyer.getRole().name());
    }

    @AfterEach
    protected void awaitTicketWorkers() {
        org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(15))
                .until(inventoryBroadcaster::isIdle);
        if (ticketExecutor instanceof ThreadPoolTaskExecutor pool) {
            org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(15))
                    .until(() -> pool.getActiveCount() == 0 && pool.getThreadPoolExecutor().getQueue().isEmpty());
        }
    }

    protected TicketType ticketType(String name, int total) {
        var showing = showings.findByEventIdOrderByStartTimeAscIdAsc(event.getId()).stream().findFirst()
                .orElseGet(() -> showings.save(EventShowing.builder().event(event)
                        .startTime(event.getStartTime()).endTime(event.getEndTime()).build()));
        return types.save(TicketType.builder().event(event).showing(showing).name(name).price(new BigDecimal("100000"))
                .totalQuantity(total).soldQuantity(0).maxPerOrder(4).status(TicketTypeStatus.OPEN).build());
    }

    protected HttpHeaders bearer(String value) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (value != null) headers.setBearerAuth(value);
        return headers;
    }

    protected ResponseEntity<JsonNode> post(String path, Object body, String value) {
        return rest.postForEntity(path, new HttpEntity<>(body, bearer(value)), JsonNode.class);
    }

    protected ResponseEntity<JsonNode> get(String path, String value) {
        return rest.exchange(path, HttpMethod.GET, new HttpEntity<>(bearer(value)), JsonNode.class);
    }
}
