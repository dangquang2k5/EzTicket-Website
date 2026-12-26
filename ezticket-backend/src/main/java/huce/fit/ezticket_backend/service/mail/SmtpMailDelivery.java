package huce.fit.ezticket_backend.service.mail;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.util.List;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;

public record SmtpMailDelivery(JavaMailSender sender, String from) implements MailDelivery {
    @Override
    public void sendText(String recipient, String subject, String text) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(recipient);
        message.setSubject(subject);
        message.setText(text);
        sender.send(message);
    }

    @Override
    public void sendTickets(String recipient, String subject, String html, List<Pdf> attachments) {
        MimeMessage message = sender.createMimeMessage();
        try {
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(from);
            helper.setTo(recipient);
            helper.setSubject(subject);
            helper.setText(html, true);
            for (Pdf pdf : attachments) {
                helper.addAttachment(pdf.name(), new ByteArrayResource(pdf.content()), "application/pdf");
            }
        } catch (MessagingException ex) {
            throw new MailPreparationException("Cannot prepare ticket email", ex);
        }
        sender.send(message);
    }
}
