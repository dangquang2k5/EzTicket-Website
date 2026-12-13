package huce.fit.ezticket_backend.event;

public record OrderPaidEvent(Long orderId, String recipientEmail, String recipientName) {
    public OrderPaidEvent(Long orderId) {
        this(orderId, null, null);
    }
}
