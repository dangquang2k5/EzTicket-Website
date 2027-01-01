package huce.fit.ezticket_backend.config;

import org.redisson.config.SingleServerConfig;
import org.redisson.spring.starter.RedissonAutoConfigurationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.util.StringUtils;
import java.time.Clock;
import java.time.ZoneId;

@Configuration
@EnableScheduling
public class BookingConfig {
    @Bean
    public Clock bookingClock() {
        // Existing TIMESTAMP WITHOUT TIME ZONE columns contain Vietnamese local time.
        return Clock.system(ZoneId.of("Asia/Ho_Chi_Minh"));
    }

    @Bean
    public RedissonAutoConfigurationCustomizer bookingRedisConfiguration(
            @Value("${app.redisson.minimum-idle:2}") int minimumIdle,
            @Value("${app.redisson.pool-size:16}") int poolSize) {
        return config -> {
            config.setThreads(2).setNettyThreads(4);
            // Reuse the starter's host, port, database, credentials and TLS configuration.
            SingleServerConfig server = config.useSingleServer();
            server.setConnectionMinimumIdleSize(minimumIdle).setConnectionPoolSize(poolSize)
                    .setSubscriptionConnectionMinimumIdleSize(1).setSubscriptionConnectionPoolSize(4)
                    .setRetryAttempts(0);
            if (!StringUtils.hasText(server.getUsername())) server.setUsername(null);
            if (!StringUtils.hasText(server.getPassword())) server.setPassword(null);
        };
    }
}
