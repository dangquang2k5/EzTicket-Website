package huce.fit.ezticket_backend.service.mail;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mail.javamail.JavaMailSender;

@Configuration(proxyBeanMethods = false)
class MailDeliveryConfig {
    enum Provider { SMTP, GMAIL }

    @Bean
    MailDelivery mailDelivery(@Value("${app.mail.provider:smtp}") Provider provider,
                              @Value("${app.mail.enabled:true}") boolean enabled,
                              @Value("${app.mail.from}") String from,
                              @Value("${app.mail.from-name:EzTicket}") String name,
                              @Value("${app.mail.gmail.client-id:}") String clientId,
                              @Value("${app.mail.gmail.client-secret:}") String clientSecret,
                              @Value("${app.mail.gmail.refresh-token:}") String refreshToken,
                              @Value("${app.mail.gmail.sender-email:}") String sender,
                              JavaMailSender smtp, ObjectMapper mapper) {
        if (provider == Provider.GMAIL) {
            if (enabled && (clientId.isBlank() || clientSecret.isBlank() || refreshToken.isBlank()
                    || sender.isBlank() || name.isBlank())) {
                throw new IllegalStateException("Gmail requires GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_SENDER_EMAIL and MAIL_FROM_NAME");
            }
            return new GmailMailDelivery(mapper, clientId.strip(), clientSecret.strip(), refreshToken.strip(),
                    sender.strip(), name.strip());
        }
        return new SmtpMailDelivery(smtp, from);
    }
}
