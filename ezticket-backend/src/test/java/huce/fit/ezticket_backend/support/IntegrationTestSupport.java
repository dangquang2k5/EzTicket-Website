package huce.fit.ezticket_backend.support;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import redis.embedded.RedisServer;
import java.net.ServerSocket;

/** Real, isolated services shared by the test JVM; never uses the developer's DB. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
public abstract class IntegrationTestSupport {
    private static final EmbeddedPostgres POSTGRES;
    private static final RedisServer REDIS;
    private static final int REDIS_PORT;

    static {
        try {
            POSTGRES = EmbeddedPostgres.builder().start();
            try (ServerSocket socket = new ServerSocket(0)) { REDIS_PORT = socket.getLocalPort(); }
            REDIS = RedisServer.newRedisServer().bind("127.0.0.1").port(REDIS_PORT).build();
            REDIS.start();
            Runtime.getRuntime().addShutdownHook(new Thread(() -> {
                try { REDIS.stop(); } catch (Exception ignored) { }
                try { POSTGRES.close(); } catch (Exception ignored) { }
            }));
        } catch (Exception e) {
            throw new ExceptionInInitializerError(e);
        }
    }

    @DynamicPropertySource
    static void infrastructure(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl("postgres", "postgres"));
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.password", () -> "postgres");
        registry.add("spring.data.redis.host", () -> "127.0.0.1");
        registry.add("spring.data.redis.port", () -> REDIS_PORT);
        registry.add("spring.data.redis.password", () -> "");
        registry.add("spring.data.redis.username", () -> "");
        registry.add("spring.data.redis.ssl.enabled", () -> false);
    }
}
