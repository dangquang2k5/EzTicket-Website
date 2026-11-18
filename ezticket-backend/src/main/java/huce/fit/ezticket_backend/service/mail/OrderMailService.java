package huce.fit.ezticket_backend.service.mail;

import java.util.List;

@FunctionalInterface
public interface OrderMailService {

    void sendOrderConfirmation(Long orderId, List<Long> ticketIds);

    default void sendOrderConfirmation(Long orderId, List<Long> ticketIds, String recipientEmail, String recipientName) {
        sendOrderConfirmation(orderId, ticketIds);
    }

    default void sendOrderConfirmationStrict(Long orderId, List<Long> ticketIds, String recipientEmail, String recipientName) {
        sendOrderConfirmation(orderId, ticketIds, recipientEmail, recipientName);
    }
}
