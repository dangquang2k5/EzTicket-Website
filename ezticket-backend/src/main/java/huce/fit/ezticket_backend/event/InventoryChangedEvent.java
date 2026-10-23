package huce.fit.ezticket_backend.event;

import java.util.Set;

public record InventoryChangedEvent(Set<Long> eventIds, String reason) {
    public InventoryChangedEvent { eventIds = Set.copyOf(eventIds); }
    public InventoryChangedEvent(Long eventId, String reason) { this(Set.of(eventId), reason); }
}
