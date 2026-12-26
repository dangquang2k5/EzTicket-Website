package huce.fit.ezticket_backend.service.mail;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mail.javamail.JavaMailSender;

@Configuration(proxyBeanMethods = false)
class MailDeliveryConfig {
    enum Provider { SMTP, BREVO }

    @Bean
    MailDelivery mailDelivery(@Value("${app.mail.provider:smtp}") Provider provider,
                              @Value("${app.mail.enabled:true}") boolean enabled,
                              @Value("${app.mail.from}") String from,
                              @Value("${app.mail.from-name:EzTicket}") String name,
                              @Value("${app.mail.brevo-api-key:}") String key,
                              JavaMailSender smtp, ObjectMapper mapper) {
        if (provider == Provider.SMTP) {
            return new SmtpMailDelivery(smtp, from);
        }
        if (enabled && (key.isBlank() || from.isBlank() || name.isBlank())) {
            throw new IllegalStateException("Brevo requires BREVO_API_KEY, MAIL_FROM and MAIL_FROM_NAME");
        }
        return new BrevoMailDelivery(mapper, key.strip(), from.strip(), name.strip());
    }
}
