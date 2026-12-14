package huce.fit.ezticket_backend.dto.inventory;

import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;

public record TicketInventoryItem(Long id, String name, BigDecimal price, int totalQuantity,
        int soldQuantity, long heldQuantity, long availableQuantity, int maxPerOrder,
        TicketTypeStatus status, Long showingId,
        @Schema(nullable = true) String zone,
        @Schema(nullable = true) String description) { }
