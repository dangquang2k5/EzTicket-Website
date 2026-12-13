package huce.fit.ezticket_backend.event;

import java.util.List;

public record TicketsReadyEvent(Long orderId, List<Long> ticketIds, String recipientEmail, String recipientName) {
    public TicketsReadyEvent(Long orderId, List<Long> ticketIds) {
        this(orderId, ticketIds, null, null);
    }
}
