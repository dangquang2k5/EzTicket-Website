package huce.fit.ezticket_backend.service.mail;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.boot.convert.ApplicationConversionService;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;

import static org.assertj.core.api.Assertions.assertThat;

class MailDeliveryConfigTest {
    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withInitializer(ctx -> ctx.getBeanFactory().setConversionService(new ApplicationConversionService()))
            .withUserConfiguration(MailDeliveryConfig.class)
            .withBean(ObjectMapper.class, ObjectMapper::new)
            .withBean(JavaMailSender.class, JavaMailSenderImpl::new)
            .withPropertyValues("app.mail.from=sender@example.test", "app.mail.brevo-api-key=");

    @Test
    void selectProvider_noSetting_usesSmtp() {
        context.run(ctx -> assertThat(ctx.getBean(MailDelivery.class)).isInstanceOf(SmtpMailDelivery.class));
    }

    @Test
    void selectProvider_brevoConfigured_usesOnlyBrevo() {
        context.withPropertyValues("app.mail.provider=brevo", "app.mail.brevo-api-key=test-key")
                .run(ctx -> assertThat(ctx.getBean(MailDelivery.class)).isInstanceOf(BrevoMailDelivery.class));
    }

    @Test
    void selectProvider_brevoWithoutKey_rejectsIncompleteConfiguration() {
        context.withPropertyValues("app.mail.provider=brevo")
                .run(ctx -> assertThat(ctx.getStartupFailure()).hasRootCauseMessage(
                        "Brevo requires BREVO_API_KEY, MAIL_FROM and MAIL_FROM_NAME"));
    }

    @Test
    void selectProvider_deliveryDisabled_allowsMissingKey() {
        context.withPropertyValues("app.mail.provider=brevo", "app.mail.enabled=false")
                .run(ctx -> assertThat(ctx).hasNotFailed());
    }

    @Test
    void selectProvider_unknownSetting_rejectsTypo() {
        context.withPropertyValues("app.mail.provider=brev")
                .run(ctx -> assertThat(ctx).hasFailed());
    }
}
