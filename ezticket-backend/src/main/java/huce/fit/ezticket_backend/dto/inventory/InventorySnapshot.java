package huce.fit.ezticket_backend.dto.inventory;

import huce.fit.ezticket_backend.entity.enums.EventStatus;
import java.time.OffsetDateTime;
import java.util.List;

/** Public aggregate data only. A stream changes on application restart. */
public record InventorySnapshot(Long eventId, EventStatus eventStatus, boolean salesOpen,
        String streamId, long revision, OffsetDateTime asOf, String reason,
        List<TicketInventoryItem> ticketTypes, List<ShowingInventory> showings) { }
