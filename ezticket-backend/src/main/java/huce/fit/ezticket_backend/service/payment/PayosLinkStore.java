package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.dto.payment.PayosCheckoutResponse;
import lombok.RequiredArgsConstructor;
import org.redisson.api.RBucket;
import org.redisson.api.RedissonClient;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Optional;

@Component
@RequiredArgsConstructor
public class PayosLinkStore {

    private static final String KEY_PREFIX = "payos:link:";
    private static final Duration DEFAULT_TTL = Duration.ofHours(24);

    private final RedissonClient redissonClient;

    public void save(Long orderId, PayosCheckoutResponse link, Duration ttl) {
        if (orderId == null || link == null) {
            return;
        }
        Duration effectiveTtl = (ttl != null && !ttl.isNegative() && !ttl.isZero()) ? ttl : DEFAULT_TTL;
        RBucket<PayosCheckoutResponse> bucket = redissonClient.getBucket(KEY_PREFIX + orderId);
        bucket.set(link, effectiveTtl);
    }

    public Optional<PayosCheckoutResponse> get(Long orderId) {
        if (orderId == null) {
            return Optional.empty();
        }
        RBucket<PayosCheckoutResponse> bucket = redissonClient.getBucket(KEY_PREFIX + orderId);
        return Optional.ofNullable(bucket.get());
    }

    public void remove(Long orderId) {
        if (orderId == null) {
            return;
        }
        redissonClient.getBucket(KEY_PREFIX + orderId).delete();
    }
}
