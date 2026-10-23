package huce.fit.ezticket_backend.dto.inventory;

import huce.fit.ezticket_backend.entity.enums.ShowingStatus;
import java.time.OffsetDateTime;
import java.util.List;

public record ShowingInventory(Long id, OffsetDateTime startTime, OffsetDateTime endTime,
        ShowingStatus status, boolean salesOpen, List<TicketInventoryItem> ticketTypes) { }
