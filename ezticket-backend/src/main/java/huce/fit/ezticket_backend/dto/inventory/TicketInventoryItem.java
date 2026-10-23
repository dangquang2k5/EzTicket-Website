package huce.fit.ezticket_backend.dto.inventory;

import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import java.math.BigDecimal;

public record TicketInventoryItem(Long id, String name, BigDecimal price, int totalQuantity,
        int soldQuantity, long heldQuantity, long availableQuantity, int maxPerOrder,
        TicketTypeStatus status, Long showingId, String color, String zone, String description) { }
