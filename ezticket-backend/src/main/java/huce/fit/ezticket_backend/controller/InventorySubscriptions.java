package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.inventory.InventorySnapshot;
import huce.fit.ezticket_backend.service.inventory.InventoryBroadcaster;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.simp.annotation.SubscribeMapping;
import org.springframework.stereotype.Controller;

@Controller
@RequiredArgsConstructor
public class InventorySubscriptions {
    private final InventoryBroadcaster broadcasts;

    // With ordered inbound frames, the topic subscription is registered first.
    // This reply then closes the gap between subscribing and the initial HTTP read.
    @SubscribeMapping("/events/{eventId}")
    public InventorySnapshot initial(@DestinationVariable Long eventId) {
        return broadcasts.snapshot(eventId);
    }
}
