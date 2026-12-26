package huce.fit.ezticket_backend.service.inventory;

import huce.fit.ezticket_backend.dto.inventory.InventorySnapshot;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.exception.BookingException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.*;

@Component
public class InventoryBroadcaster {
    private static final Logger log = LoggerFactory.getLogger(InventoryBroadcaster.class);
    private final InventoryQueryService queries;
    private final SimpMessagingTemplate messaging;
    private final String streamId = UUID.randomUUID().toString();
    private final AtomicLong revision = new AtomicLong();
    private final Map<Long, String> pending = new ConcurrentHashMap<>();
    private final AtomicInteger active = new AtomicInteger();
    private final Object[] stripes = new Object[64];

    public InventoryBroadcaster(InventoryQueryService queries, SimpMessagingTemplate messaging) {
        this.queries = queries;
        this.messaging = messaging;
        Arrays.setAll(stripes, i -> new Object());
    }

    @TransactionalEventListener
    public void afterCommit(InventoryChangedEvent event) {
        event.eventIds().forEach(id -> pending.put(id, event.reason()));
    }

    public InventorySnapshot snapshot(Long eventId) {
        synchronized (stripe(eventId)) {
            return queries.snapshot(eventId, streamId, revision.incrementAndGet(), "SNAPSHOT");
        }
    }

    /** Read and send are serialized per stripe, including REST snapshots. */
    public void publishNow(Long eventId, String reason) {
        synchronized (stripe(eventId)) {
            var payload = queries.snapshot(eventId, streamId, revision.incrementAndGet(), reason);
            messaging.convertAndSend("/topic/events/" + eventId, payload);
        }
    }

    @Scheduled(fixedDelayString = "${app.realtime.publish-delay-ms:100}")
    public void flushPending() {
        // Coalesce bursts into current stock. No DB connection from an AFTER_COMMIT
        // thread is reused, and a notification failure cannot turn a committed hold into HTTP 500.
        for (var entry : pending.entrySet().stream().limit(32).toList()) {
            active.incrementAndGet();
            try {
                if (pending.remove(entry.getKey(), entry.getValue())) publishNow(entry.getKey(), entry.getValue());
            } catch (BookingException e) {
                if (e.getHttpStatus().value() == 404 && ("EVENT_DELETED".equals(entry.getValue()) || "CATEGORY_DISABLED".equals(entry.getValue()))) {
                    synchronized (stripe(entry.getKey())) {
                        var payload = queries.closedSnapshot(
                                entry.getKey(), streamId, revision.incrementAndGet(), entry.getValue());
                        messaging.convertAndSend("/topic/events/" + entry.getKey(), payload);
                    }
                } else if (e.getHttpStatus().value() != 404) {
                    // Deleted/private events have no public inventory to broadcast unless notifying deletion.
                    pending.putIfAbsent(entry.getKey(), entry.getValue());
                }
            } catch (RuntimeException e) {
                pending.putIfAbsent(entry.getKey(), entry.getValue());
                log.warn("Inventory broadcast will retry for event {}: {}", entry.getKey(), e.getClass().getSimpleName());
            } finally { active.decrementAndGet(); }
        }
    }

    public boolean isIdle() { return pending.isEmpty() && active.get() == 0; }
    private Object stripe(Long id) { return stripes[Math.floorMod(id.hashCode(), stripes.length)]; }
}
