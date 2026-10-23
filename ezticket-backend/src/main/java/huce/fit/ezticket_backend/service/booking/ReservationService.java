package huce.fit.ezticket_backend.service.booking;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RAtomicLong;
import org.redisson.api.RLock;
import org.redisson.api.RMap;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Luu tru trang thai giu cho tam thoi tren Redis (SAD 5.5).
 *
 * <p>Key:
 * <ul>
 *   <li>{@code lock:ticket_type:{id}} - Redisson RLock tuan tu hoa cac yeu cau tranh mua.</li>
 *   <li>{@code holding:order:{orderId}} - RMap cac hang ve dang giu, TTL 10 phut.</li>
 *   <li>{@code holding:ticket_type:{id}:qty} - bo dem nguyen tu so ve dang giu.</li>
 * </ul>
 *
 * <p>Bo dem khong dung TTL ngan vi neu key het han truoc khi job quet don se lam sai
 * ton kho kha dung; TTL duoc lam moi moi lan tang/giam va job quet se giai phong som.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ReservationService {

    public static final String TYPE_LOCK_PREFIX = "lock:ticket_type:";
    private static final String ORDER_HOLD_PREFIX = "holding:order:";
    private static final String TYPE_HELD_PREFIX = "holding:ticket_type:";
    private static final String RELEASE_LOCK_PREFIX = "lock:holding:";

    private final RedissonClient redissonClient;

    @Value("${app.booking.hold-ttl-seconds:600}")
    private long holdTtlSeconds;

    public RLock ticketTypeLock(Long ticketTypeId) {
        return redissonClient.getLock(TYPE_LOCK_PREFIX + ticketTypeId);
    }

    /** So ve dang duoc giu (chua thanh toan) cua mot hang ve. */
    public long heldQuantity(Long ticketTypeId) {
        return Math.max(0L, counter(ticketTypeId).get());
    }

    /** Tang so ve dang giu; goi trong vung da khoa ticket_type. */
    public void addHeld(Long ticketTypeId, int quantity) {
        RAtomicLong counter = counter(ticketTypeId);
        counter.addAndGet(quantity);
        counter.expire(Duration.ofHours(24));
    }

    /** Luu chi tiet phien giu cho de co the hoan kho chinh xac. */
    public void storeHold(Long orderId, Map<Long, Integer> quantities) {
        RMap<String, Integer> hold = redissonClient.getMap(ORDER_HOLD_PREFIX + orderId);
        quantities.forEach((ticketTypeId, quantity) -> hold.put(String.valueOf(ticketTypeId), quantity));
        hold.expire(Duration.ofSeconds(holdTtlSeconds + 60));
    }

    public Map<Long, Integer> readHold(Long orderId) {
        RMap<String, Integer> hold = redissonClient.getMap(ORDER_HOLD_PREFIX + orderId);
        Map<Long, Integer> result = new LinkedHashMap<>();
        hold.forEach((key, value) -> {
            try {
                result.put(Long.parseLong(key), value);
            } catch (NumberFormatException e) {
                log.warn("Bo qua key hold khong hop le: {}", key);
            }
        });
        return result;
    }

    /**
     * Hoan kho cho mot don. Idempotent nho khoa theo orderId va viec xoa map sau khi hoan.
     * An toan khi ca job het han va request huy cung goi.
     */
    public void release(Long orderId) {
        RLock lock = redissonClient.getLock(RELEASE_LOCK_PREFIX + orderId);
        boolean locked = false;
        try {
            locked = lock.tryLock(2, 10, TimeUnit.SECONDS);
            if (!locked) {
                log.warn("Khong lay duoc khoa hoan kho cho don {}", orderId);
                return;
            }
            Map<Long, Integer> hold = readHold(orderId);
            if (hold.isEmpty()) {
                return;
            }
            hold.forEach(this::subtractHeld);
            redissonClient.getMap(ORDER_HOLD_PREFIX + orderId).delete();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Bi ngat khi hoan kho cho don {}", orderId);
        } catch (Exception e) {
            log.error("Loi hoan kho cho don {}: {}", orderId, e.getMessage(), e);
        } finally {
            if (locked && lock.isHeldByCurrentThread()) {
                lock.unlock();
            }
        }
    }

    /** Hoan kho khi khong doc duoc map (vi du loi giua luc giu cho). */
    public void releaseQuantities(Map<Long, Integer> quantities) {
        quantities.forEach(this::subtractHeld);
    }

    private void subtractHeld(Long ticketTypeId, int quantity) {
        RAtomicLong counter = counter(ticketTypeId);
        long remaining = counter.addAndGet(-quantity);
        if (remaining < 0) {
            counter.set(0);
        }
        counter.expire(Duration.ofHours(24));
    }

    private RAtomicLong counter(Long ticketTypeId) {
        return redissonClient.getAtomicLong(TYPE_HELD_PREFIX + ticketTypeId + ":qty");
    }
}
