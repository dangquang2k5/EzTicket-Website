package huce.fit.ezticket_backend.service.payment;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import java.time.Duration;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RedissonClient;
import org.redisson.client.RedisException;
import org.redisson.client.codec.StringCodec;
import org.springframework.stereotype.Component;

/** Temporarily keeps buyer/holder details across the asynchronous VNPay redirect + IPN lifecycle. */
@Component
@Slf4j
@RequiredArgsConstructor
public class CheckoutDetailsStore {
    private static final Duration TTL = Duration.ofHours(24);
    private final RedissonClient redisson;
    private final ObjectMapper objectMapper;

    public static String key(Long orderId) {
        return "vnpay:checkout-details:" + orderId;
    }

    public void save(Long orderId, CheckoutDetailsRequest details) {
        if (orderId == null || details == null) {
            return;
        }
        try {
            String json = objectMapper.writeValueAsString(details);
            redisson.getBucket(key(orderId), StringCodec.INSTANCE).set(json, TTL);
        } catch (JsonProcessingException | RedisException e) {
            log.warn("Could not persist VNPay checkout details for order {}: {}", orderId, e.getMessage());
        }
    }

    public Optional<CheckoutDetailsRequest> get(Long orderId) {
        if (orderId == null) {
            return Optional.empty();
        }
        try {
            Object raw = redisson.getBucket(key(orderId), StringCodec.INSTANCE).get();
            if (!(raw instanceof String json) || json.isBlank()) {
                return Optional.empty();
            }
            return Optional.of(objectMapper.readValue(json, CheckoutDetailsRequest.class));
        } catch (JsonProcessingException | RedisException e) {
            log.warn("Could not load VNPay checkout details for order {}: {}", orderId, e.getMessage());
            return Optional.empty();
        }
    }

    public void remove(Long orderId) {
        if (orderId == null) {
            return;
        }
        try {
            redisson.getBucket(key(orderId), StringCodec.INSTANCE).delete();
        } catch (RedisException e) {
            log.warn("Could not remove VNPay checkout details for order {}; TTL will clean it up", orderId);
        }
    }
}
