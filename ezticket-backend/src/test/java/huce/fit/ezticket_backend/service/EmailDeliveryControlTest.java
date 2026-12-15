package huce.fit.ezticket_backend.service;

import huce.fit.ezticket_backend.dto.auth.ForgotPasswordRequest;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.security.JwtUtils;
import huce.fit.ezticket_backend.service.mail.OrderMailServiceImpl;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.thymeleaf.TemplateEngine;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class EmailDeliveryControlTest {
    private final JavaMailSender sender = mock(JavaMailSender.class);
    private final OrderRepository orders = mock(OrderRepository.class);
    private final TicketRepository tickets = mock(TicketRepository.class);
    private final TicketPdfService pdf = mock(TicketPdfService.class);
    private final TemplateEngine templates = mock(TemplateEngine.class);

    private OrderMailServiceImpl disabledOrderMail() {
        OrderMailServiceImpl service = new OrderMailServiceImpl(sender, templates, pdf, orders, tickets);
        ReflectionTestUtils.setField(service, "mailEnabled", false);
        return service;
    }

    @Test
    void sendOrderConfirmation_emailDisabled_skipsEmailAndDocumentPreparation() {
        disabledOrderMail().sendOrderConfirmation(1L, List.of(2L));

        verifyNoInteractions(sender, orders, tickets, pdf, templates);
    }

    @Test
    void sendOrderConfirmation_recipientOverrideAndEmailDisabled_skipsEmailAndDocumentPreparation() {
        disabledOrderMail().sendOrderConfirmation(1L, List.of(2L), "buyer@example.test", "Buyer");

        verifyNoInteractions(sender, orders, tickets, pdf, templates);
    }

    @Test
    void sendOrderConfirmationStrict_emailDisabled_reportsMailDisabled() {
        assertThatThrownBy(() -> disabledOrderMail().sendOrderConfirmationStrict(1L, List.of(2L), null, null))
                .isInstanceOf(BookingException.class)
                .hasFieldOrPropertyWithValue("errorCode", "MAIL_DISABLED")
                .hasFieldOrPropertyWithValue("httpStatus", org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE);

        verifyNoInteractions(sender, orders, tickets, pdf, templates);
    }

    @Test
    void forgotPassword_emailDisabled_skipsTokenCreationAndEmailDelivery() {
        UserRepository users = mock(UserRepository.class);
        JwtUtils jwt = mock(JwtUtils.class);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        AuthService auth = new AuthService(users, encoder, jwt, sender);
        ReflectionTestUtils.setField(auth, "mailEnabled", false);

        auth.forgotPassword(new ForgotPasswordRequest("buyer@example.test"));

        verifyNoInteractions(users, jwt, encoder, sender);
    }
}
