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
            .withPropertyValues("app.mail.from=sender@example.test");

    @Test
    void gmailUsesOnlyOAuthCredentials() {
        context.withPropertyValues("app.mail.provider=gmail", "app.mail.gmail.client-id=id",
                "app.mail.gmail.client-secret=secret", "app.mail.gmail.refresh-token=refresh",
                "app.mail.gmail.sender-email=sender@example.test")
                .run(ctx -> assertThat(ctx.getBean(MailDelivery.class)).isInstanceOf(GmailMailDelivery.class));
    }

    @Test
    void gmailMissingConfigurationFailsOnlyWhenEnabled() {
        var gmail = context.withPropertyValues("app.mail.provider=gmail");
        gmail.run(ctx -> assertThat(ctx).hasFailed());
        gmail.withPropertyValues("app.mail.enabled=false").run(ctx -> assertThat(ctx).hasNotFailed());
    }

    @Test
    void selectProvider_noSetting_usesSmtp() {
        context.run(ctx -> assertThat(ctx.getBean(MailDelivery.class)).isInstanceOf(SmtpMailDelivery.class));
    }

    @Test
    void selectProvider_unknownSetting_rejectsTypo() {
        context.withPropertyValues("app.mail.provider=unknown")
                .run(ctx -> assertThat(ctx).hasFailed());
    }
}
