package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.exception.BookingException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.redisson.client.RedisException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

/** Shared by hold/payment: acquire before starting a DB transaction; commit before unlock. */
@Slf4j
@Component
@RequiredArgsConstructor
public class TicketInventoryLock {
    public static final long LEASE_SECONDS = 600;
    private final RedissonClient redisson;

    public static String key(Long ticketTypeId) { return "lock:ticket_type:" + ticketTypeId; }

    public <T> T withLocks(Collection<Long> ids, Supplier<T> action) {
        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("Acquire inventory locks before starting the database transaction");
        }
        List<RLock> acquired = new ArrayList<>();
        try {
            for (Long id : ids.stream().distinct().sorted().toList()) {
                RLock lock = redisson.getLock(key(id));
                // No waiting for another buyer; the lease also recovers abandoned locks after a crash.
                if (!lock.tryLock(0, LEASE_SECONDS, TimeUnit.SECONDS)) throw BookingException.busy();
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
