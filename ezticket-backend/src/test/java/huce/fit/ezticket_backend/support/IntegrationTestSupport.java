package huce.fit.ezticket_backend.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.entity.Category;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.EventShowing;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import huce.fit.ezticket_backend.entity.enums.UserRole;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.repository.CategoryRepository;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.EventShowingRepository;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.TicketTypeRepository;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.security.JwtUtils;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import redis.embedded.RedisServer;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.ServerSocket;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.awaitility.Awaitility.await;

/**
 * Ha tang test tich hop cho SCRUM-35.
 *
 * <p>Khoi dong <b>Postgres nhung</b> (zonky embedded-postgres) va <b>Redis nhung</b>
 * (embedded-redis) mot lan cho ca JVM test, roi tiem URL/port qua
 * {@link DynamicPropertySource}. Khong phu thuoc Docker nen chay duoc tren Windows
 * khong co WSL2. Tren CI co Docker thi co the thay bang Testcontainers ma khong
 * phai sua test (chi doi lop base nay).
 *
 * <p>Moi test bat dau voi DB rong va Redis sach de ket qua doc lap.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
public abstract class IntegrationTestSupport {

    private static final EmbeddedPostgres POSTGRES;
    private static final RedisServer REDIS;
    private static final int REDIS_PORT;

    static {
        try {
            POSTGRES = EmbeddedPostgres.builder().start();
            REDIS_PORT = freePort();
            REDIS = RedisServer.newRedisServer()
                    .bind("127.0.0.1")
                    .port(REDIS_PORT)
                    .build();
            REDIS.start();
            Runtime.getRuntime().addShutdownHook(new Thread(() -> {
                try {
                    REDIS.stop();
                } catch (Exception ignored) {
                    // best effort khi JVM thoat
                }
                try {
                    POSTGRES.close();
                } catch (Exception ignored) {
                    // best effort khi JVM thoat
                }
            }));
        } catch (Exception e) {
            throw new ExceptionInInitializerError(
                    new IllegalStateException("Khong khoi dong duoc Postgres/Redis nhung cho test", e));
        }
    }

    @DynamicPropertySource
    static void registerInfra(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",
                () -> POSTGRES.getJdbcUrl("postgres", "postgres"));
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.password", () -> "postgres");
        registry.add("spring.data.redis.host", () -> "127.0.0.1");
        registry.add("spring.data.redis.port", () -> REDIS_PORT);
    }

    private static int freePort() throws IOException {
        try (ServerSocket socket = new ServerSocket(0)) {
            socket.setReuseAddress(true);
            return socket.getLocalPort();
        }
    }

    @AfterAll
    static void keepInfraAlive() {
        // Ha tang dung chung cho ca JVM test; chi dong trong shutdown hook.
    }

    @Autowired
    protected TestRestTemplate rest;

    @Autowired
    protected JwtUtils jwtUtils;

    @Autowired
    protected UserRepository userRepository;

    @Autowired
    protected EventRepository eventRepository;

    @Autowired
    protected EventShowingRepository eventShowingRepository;

    @Autowired
    protected TicketTypeRepository ticketTypeRepository;

    @Autowired
    protected OrderItemRepository orderItemRepository;

    @Autowired
    protected CategoryRepository categoryRepository;

    @Autowired
    protected Clock bookingClock;

    @Autowired
    protected JdbcTemplate jdbc;

    @Autowired
    protected RedissonClient redissonClient;

    @Autowired
    protected ObjectMapper objectMapper;

    @Autowired
    @Qualifier("ticketTaskExecutor")
    private Executor ticketTaskExecutor;

    /**
     * Doi worker sinh ve/PDF chay xong truoc khi don DB cho test tiep theo.
     * Neu khong, TRUNCATE co the deadlock voi transaction dang mo cua worker.
     */
    @AfterEach
    void waitForAsyncWorkers() {
        if (ticketTaskExecutor instanceof ThreadPoolTaskExecutor executor) {
            await().atMost(Duration.ofSeconds(30))
                    .pollInterval(Duration.ofMillis(100))
                    .until(() -> executor.getActiveCount() == 0);
        }
    }

    /** DB rong + Redis sach truoc moi test. */
    @BeforeEach
    void resetState() {
        truncateWithRetry(3);
        redissonClient.getKeys().flushall();
    }

    private void truncateWithRetry(int attempts) {
        for (int i = 1; ; i++) {
            try {
                jdbc.execute("TRUNCATE TABLE tickets, order_items, orders, ticket_types, event_showings, "
                        + "events, organizers, categories, users RESTART IDENTITY CASCADE");
                return;
            } catch (DataAccessException e) {
                if (i >= attempts) {
                    throw e;
                }
                try {
                    Thread.sleep(500);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException("Bi ngat khi don DB test", interrupted);
                }
            }
        }
    }

    // ------------------------------------------------------------------
    // Du lieu mau
    // ------------------------------------------------------------------

    protected User newUser(String email) {
        return userRepository.save(User.builder()
                .fullName("Nguoi dung " + email)
                .email(email)
                // Khong dung mat khau trong test: xac thuc qua JWT.
                .passwordHash("$2a$10$test.hash.khong.dung.de.dang.nhap")
                .role(UserRole.USER)
                .status(UserStatus.ACTIVE)
                .build());
    }

    protected User newAdmin(String email) {
        return userRepository.save(User.builder()
                .fullName("Admin " + email)
                .email(email)
                .passwordHash("$2a$10$test.hash.khong.dung.de.dang.nhap")
                .role(UserRole.ADMIN)
                .status(UserStatus.ACTIVE)
                .build());
    }

    protected Event newEvent(String slug) {
        Category category = categoryRepository.save(Category.builder()
                .name("Danh muc " + slug)
                .slug("danh-muc-" + slug)
                .description("Danh muc cho " + slug)
                .build());
        LocalDateTime now = LocalDateTime.now(bookingClock);
        return eventRepository.save(Event.builder()
                .category(category)
                .title("Su kien " + slug)
                .slug(slug)
                .description("Mo ta cho " + slug)
                .bannerUrl(null)
                .venue("Nha hat Lon Ha Noi")
                .city("Ha Noi")
                .startTime(now.plusDays(10))
                .endTime(now.plusDays(10).plusHours(3))
                .status(EventStatus.OPEN)
                .build());
    }

    protected TicketType newTicketType(Event event, String name, int totalQuantity, int maxPerOrder) {
        EventShowing showing = eventShowingRepository.findByEventIdOrderByStartTimeAscIdAsc(event.getId()).stream()
                .findFirst()
                .orElseGet(() -> {
                    LocalDateTime start = event.getStartTime() != null
                            ? event.getStartTime()
                            : LocalDateTime.now(bookingClock).plusHours(1);
                    LocalDateTime end = event.getEndTime() != null
                            ? event.getEndTime()
                            : start.plusHours(2);
                    return eventShowingRepository.save(EventShowing.builder()
                            .event(event)
                            .startTime(start)
                            .endTime(end)
                            .build());
                });
        return ticketTypeRepository.save(TicketType.builder()
                .event(event)
                .showing(showing)
                .name(name)
                .price(new BigDecimal("500000"))
                .totalQuantity(totalQuantity)
                .soldQuantity(0)
                .maxPerOrder(maxPerOrder)
                .status(TicketTypeStatus.OPEN)
                .build());
    }

    protected String tokenFor(String email) {
        return jwtUtils.generateAccessToken(email, "USER");
    }

    protected String adminTokenFor(String email) {
        return jwtUtils.generateAccessToken(email, "ADMIN");
    }

    // ------------------------------------------------------------------
    // HTTP helpers
    // ------------------------------------------------------------------

    protected HttpHeaders jsonBearer(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(token);
        return headers;
    }

    protected ResponseEntity<String> postJson(String path, Object body, String token) {
        try {
            String json = objectMapper.writeValueAsString(body);
            return rest.postForEntity(path, new HttpEntity<>(json, jsonBearer(token)), String.class);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    protected ResponseEntity<String> getForString(String path, String token) {
        return rest.exchange(path, org.springframework.http.HttpMethod.GET,
                new HttpEntity<>(jsonBearer(token)), String.class);
    }

    protected JsonNode readBody(ResponseEntity<String> response) {
        try {
            return objectMapper.readTree(response.getBody());
        } catch (Exception e) {
            throw new IllegalStateException("Body khong phai JSON: " + response.getBody(), e);
        }
    }

    protected String errorCode(ResponseEntity<String> response) {
        JsonNode body = readBody(response);
        JsonNode code = body.get("errorCode");
        return code == null ? null : code.asText();
    }

    /** So ve con lai theo cong thuc cua BookingService: total - sold - dang giu (trong PostgreSQL). */
    protected long availableQuantity(Long ticketTypeId) {
        Long total = jdbc.queryForObject(
                "SELECT total_quantity FROM ticket_types WHERE id = ?", Long.class, ticketTypeId);
        Long sold = jdbc.queryForObject(
                "SELECT sold_quantity FROM ticket_types WHERE id = ?", Long.class, ticketTypeId);
        long held = orderItemRepository.heldQuantity(ticketTypeId, LocalDateTime.now(bookingClock));
        return total - sold - held;
    }

    protected long soldQuantity(Long ticketTypeId) {
        return jdbc.queryForObject(
                "SELECT sold_quantity FROM ticket_types WHERE id = ?", Long.class, ticketTypeId);
    }

    // ------------------------------------------------------------------
    // Chay song song
    // ------------------------------------------------------------------

    /**
     * Chay N tac vu cung luc (barrier bang CountDownLatch) va doi tat ca ket thuc.
     * Dung chung cho cac test tranh mua.
     */
    protected <T> List<T> runConcurrently(List<java.util.concurrent.Callable<T>> tasks) {
        ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
        CountDownLatch ready = new CountDownLatch(1);
        try {
            List<java.util.concurrent.Future<T>> futures = tasks.stream()
                    .map(task -> pool.submit(() -> {
                        ready.await(10, TimeUnit.SECONDS);
                        return task.call();
                    }))
                    .toList();
            ready.countDown();
            return futures.stream().map(future -> {
                try {
                    return future.get(60, TimeUnit.SECONDS);
                } catch (Exception e) {
                    throw new IllegalStateException("Tac vu dong thoi that bai", e);
                }
            }).toList();
        } finally {
            pool.shutdownNow();
        }
    }

    protected String uniqueSuffix() {
        return UUID.randomUUID().toString().substring(0, 8);
    }
}
