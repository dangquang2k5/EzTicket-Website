package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.exception.BookingException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.redisson.client.RedisException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Shared by hold/payment/admin-tier-update: acquire before starting a DB transaction; commit before unlock. */
@Slf4j
@Component
public class TicketInventoryLock {
    public static final long LEASE_SECONDS = 600;
    private final RedissonClient redisson;
    private final long waitSeconds;
    private final long leaseSeconds;

    public TicketInventoryLock(RedissonClient redisson) {
        this(redisson, 0L, LEASE_SECONDS);
    }

    @Autowired
    public TicketInventoryLock(
            RedissonClient redisson,
            @Value("${app.booking.lock-wait-seconds:0}") long waitSeconds,
            @Value("${app.booking.lock-lease-seconds:600}") long leaseSeconds) {
        this.redisson = redisson;
        this.waitSeconds = Math.max(0L, waitSeconds);
        this.leaseSeconds = leaseSeconds > 0 ? leaseSeconds : LEASE_SECONDS;
    }

    public static String key(Long ticketTypeId) { return "lock:ticket_type:" + ticketTypeId; }

    public <T> T withLocks(Collection<Long> ids, Supplier<T> action) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Acquire inventory locks before starting the database transaction");
        }
        List<RLock> acquired = new ArrayList<>();
        try {
            for (Long id : ids.stream().distinct().sorted().toList()) {
                RLock lock = redisson.getLock(key(id));
                if (!lock.tryLock(waitSeconds, leaseSeconds, TimeUnit.SECONDS)) throw BookingException.busy();
                acquired.add(lock);
            }
            return action.get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw BookingException.unavailable();
        } catch (RedisException e) {
            log.warn("Redis unavailable during booking: {}", e.getClass().getSimpleName());
            throw BookingException.unavailable();
        } finally {
            for (RLock lock : acquired.reversed()) {
                try {
                    if (lock.isHeldByCurrentThread()) lock.unlock();
                } catch (RedisException | IllegalMonitorStateException e) {
                    // A committed order remains valid. The bounded lease recovers the lock.
                    log.warn("Could not release inventory lock {}; waiting for lease expiry", lock.getName());
                }
            }
        }
    }
}
