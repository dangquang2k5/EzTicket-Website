package huce.fit.ezticket_backend.dto.inventory;

import huce.fit.ezticket_backend.entity.enums.ShowingStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;
import java.util.List;

public record ShowingInventory(Long id, OffsetDateTime startTime, @Schema(nullable = true) OffsetDateTime endTime,
        ShowingStatus status, boolean salesOpen, List<TicketInventoryItem> ticketTypes) { }
