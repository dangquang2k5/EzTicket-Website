package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.exception.BookingException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RedissonClient;
import org.redisson.client.RedisException;
import org.redisson.client.codec.StringCodec;
import org.springframework.stereotype.Component;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;

/** Redis expiry marker. Inventory always uses durable, unexpired HOLDING order items. */
@Component
@Slf4j
@RequiredArgsConstructor
public class ReservationStore {
    private final RedissonClient redisson;
    private final Clock bookingClock;

    public static String key(Long orderId) { return "holding:order:" + orderId; }

    public void create(Long orderId, String orderCode, LocalDateTime expiresAt) {
        Duration remaining = Duration.between(LocalDateTime.now(bookingClock), expiresAt);
        if (remaining.isNegative() || remaining.isZero()) throw BookingException.unavailable();
        redisson.getBucket(key(orderId), StringCodec.INSTANCE).set(orderCode, remaining);
    }

    public void remove(Long orderId) {
        try {
            redisson.getBucket(key(orderId), StringCodec.INSTANCE).delete();
        } catch (RedisException e) {
            // No counter to compensate: an orphan marker cannot reserve inventory and expires on its own.
            log.warn("Could not delete reservation marker for order {}; TTL will clean it up", orderId);
        }
    }
}
