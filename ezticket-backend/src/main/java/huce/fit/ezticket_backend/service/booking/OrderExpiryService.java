package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import org.springframework.context.ApplicationEventPublisher;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class OrderExpiryService {
    private final OrderRepository orders;
    private final Clock bookingClock;
    private final OrderItemRepository items;
    private final ApplicationEventPublisher events;

    // Availability already ignores expired holds; this job only updates their displayed status.
    @Scheduled(fixedDelayString = "${app.booking.expiry-scan-ms:1000}",
            initialDelayString = "${app.booking.expiry-scan-ms:1000}")
    @Transactional
    public int expireOverdueHolds() {
        LocalDateTime now = LocalDateTime.now(bookingClock);
        var affectedEvents = items.findEventIdsWithOverdueHolds(now);
        int expired = orders.expireHolds(now);
        if (expired > 0 && !affectedEvents.isEmpty()) {
            events.publishEvent(new InventoryChangedEvent(new java.util.HashSet<>(affectedEvents), "HOLD_EXPIRED"));
        }
        return expired;
    }
}
