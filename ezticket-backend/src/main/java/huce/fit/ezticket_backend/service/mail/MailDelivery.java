package huce.fit.ezticket_backend.service.mail;

import java.util.List;

public interface MailDelivery {
    record Pdf(String name, byte[] content) {}

    void sendText(String recipient, String subject, String text);

    void sendTickets(String recipient, String subject, String html, List<Pdf> attachments);
}
