package huce.fit.ezticket_backend.service.mail;

import org.junit.jupiter.params.provider.CsvSource;

import org.junit.jupiter.params.ParameterizedTest;

import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.OrderItem;
import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * SCRUM-28: JUnit5 + Mockito, không cần SMTP/DB/Redis thật (BR-10).
 */
@ExtendWith(MockitoExtension.class)
class OrderMailServiceTest {

    @Mock
    JavaMailSender mailSender;
    @Mock
    TicketPdfService ticketPdfService;
    @Mock
    OrderRepository orderRepository;
    @Mock
    TicketRepository ticketRepository;

    TemplateEngine realTemplateEngine;
    OrderMailServiceImpl service;

    jakarta.mail.Session session = jakarta.mail.Session.getInstance(new java.util.Properties());

    @BeforeEach
    void setUp() {
        ClassLoaderTemplateResolver resolver = new ClassLoaderTemplateResolver();
        resolver.setPrefix("templates/");
        resolver.setSuffix(".html");
        resolver.setTemplateMode(TemplateMode.HTML);
        resolver.setCharacterEncoding("UTF-8");
        SpringTemplateEngine engine = new SpringTemplateEngine();
        engine.setTemplateResolver(resolver);
        realTemplateEngine = engine;

        service = new OrderMailServiceImpl(
                new SmtpMailDelivery(mailSender, "no-reply@ezticket.vn"),
                realTemplateEngine, ticketPdfService, orderRepository, ticketRepository);
    }

    private Order orderFixture() {
        User user = User.builder().id(7L).fullName("Nguyen Van A")
                .email("nguyenvana@example.com").build();
        Order order = Order.builder().id(501L).user(user)
                .orderCode("ORD-20260101-001")
                .totalAmount(new BigDecimal("1000000.00")).build();
        TicketType vip = TicketType.builder().id(11L).showing(huce.fit.ezticket_backend.entity.EventShowing.builder().startTime(LocalDateTime.of(2026, 12, 20, 20, 0)).build()).name("VIP")
                .price(new BigDecimal("500000")).build();
        OrderItem item = OrderItem.builder().id(1L).order(order)
                .ticketType(vip).quantity(2)
                .unitPrice(new BigDecimal("500000")).subtotal(new BigDecimal("1000000")).build();
        order.setOrderItems(List.of(item));
        return order;
    }

    private Ticket ticketFixture(Long id, String code, Order order) {
        Event event = Event.builder().id(101L).title("Dem nhac Hoi An")
                .venue("Nha hat Lon").city("Ha Noi")
                .startTime(LocalDateTime.of(2026, 12, 20, 20, 0)).build();
        User user = order.getUser();
        return Ticket.builder().id(id).ticketCode(code).order(order)
                .ticketType(order.getOrderItems().getFirst().getTicketType())
                .user(user).event(event).qrPayload("p").qrSignature("s").build();
    }

    @Test
    void renderTemplate_orderDetailsProvided_includesOrderCodeAndEventTitle() {
        Context ctx = new Context(java.util.Locale.forLanguageTag("vi-VN"));
        ctx.setVariable("fullName", "Nguyen Van A");
        ctx.setVariable("orderCode", "ORD-20260101-001");
        ctx.setVariable("eventTitle", "Dem nhac Hoi An");
        ctx.setVariable("startTime", "20:00 20/12/2026");
        ctx.setVariable("venue", "Nha hat Lon - Ha Noi");
        ctx.setVariable("items", List.of());
        ctx.setVariable("totalAmount", "1.000.000 ₫");
        ctx.setVariable("ticketCount", 2);

        String html = realTemplateEngine.process("mail/order-confirmation", ctx);

        assertThat(html).contains("ORD-20260101-001");
        assertThat(html).contains("Dem nhac Hoi An");
        assertThat(html).contains("Đặt vé thành công! Vé đã được gửi đến email của bạn.");
    }

    @Test
    void sendOrderConfirmation_multipleTickets_attachesOnePdfPerTicket() throws Exception {
        Order order = orderFixture();
        Ticket t1 = ticketFixture(1L, "CODE-1", order);
        order.getUser().setEmail("an@example.test");
        Ticket t2 = ticketFixture(2L, "CODE-2", order);
        when(orderRepository.findForMail(501L)).thenReturn(Optional.of(order));
        when(ticketRepository.findAllByIdIn(List.of(1L, 2L))).thenReturn(List.of(t1, t2));
        when(ticketPdfService.getPdfBytes(1L)).thenReturn(new byte[]{1, 2, 3});
        when(ticketPdfService.getPdfBytes(2L)).thenReturn(new byte[]{4, 5, 6});
        MimeMessage mime = new MimeMessage(session);
        when(mailSender.createMimeMessage()).thenReturn(mime);

        service.sendOrderConfirmation(501L, List.of(1L, 2L));

        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(captor.capture());
        assertThat(mime.getAllRecipients()[0].toString()).contains("an@example.test");
        assertThat(mime.getSubject()).contains(order.getOrderCode());
        Object content = captor.getValue().getContent();
        assertThat(content).isInstanceOf(jakarta.mail.internet.MimeMultipart.class);
        jakarta.mail.internet.MimeMultipart mp = (jakarta.mail.internet.MimeMultipart) content;
        // 1 body + 2 attachments
        assertThat(mp.getCount()).isEqualTo(3);
    }

    @Test
    void sendOrderConfirmation_smtpFailure_doesNotPropagate() {
        Order order = orderFixture();
        Ticket t1 = ticketFixture(1L, "CODE-1", order);
        when(orderRepository.findForMail(501L)).thenReturn(Optional.of(order));
        when(ticketRepository.findAllByIdIn(List.of(1L))).thenReturn(List.of(t1));
        when(ticketPdfService.getPdfBytes(1L)).thenReturn(new byte[]{9});
        MimeMessage mime = new MimeMessage(session);
        when(mailSender.createMimeMessage()).thenReturn(mime);
        doThrow(new MailSendException("smtp down")).when(mailSender).send(any(MimeMessage.class));

        order.setStatus(huce.fit.ezticket_backend.entity.enums.OrderStatus.PAID);
        assertThatCode(() -> service.sendOrderConfirmation(501L, List.of(1L)))
                .doesNotThrowAnyException();
        verify(mailSender).send(mime);
        assertThat(order.getStatus().name()).isEqualTo("PAID");
        org.mockito.Mockito.verifyNoMoreInteractions(orderRepository, ticketRepository);
    }

    @Test
    void sendOrderConfirmation_brevoUnavailable_preservesPaidOrder() {
        MailDelivery delivery = org.mockito.Mockito.mock(MailDelivery.class);
        var orders = new OrderMailServiceImpl(delivery, realTemplateEngine, ticketPdfService,
                orderRepository, ticketRepository);
        Order order = orderFixture();
        order.setStatus(huce.fit.ezticket_backend.entity.enums.OrderStatus.PAID);
        when(orderRepository.findForMail(501L)).thenReturn(Optional.of(order));
        when(ticketRepository.findAllByIdIn(List.of(1L))).thenReturn(List.of(ticketFixture(1L, "ONE", order)));
        when(ticketPdfService.getPdfBytes(1L)).thenReturn(new byte[]{1});
        doThrow(new MailSendException("Brevo HTTP 503")).when(delivery).sendTickets(any(), any(), any(), any());

        assertThatCode(() -> orders.sendOrderConfirmation(501L, List.of(1L))).doesNotThrowAnyException();

        verify(delivery).sendTickets(any(), any(), any(), any());
        assertThat(order.getStatus().name()).isEqualTo("PAID");
        org.mockito.Mockito.verifyNoMoreInteractions(orderRepository, ticketRepository);
    }

    @Test
    void sendOrderConfirmationStrict_smtpFailure_throwsBookingException() {
        Order order = orderFixture();
        Ticket t1 = ticketFixture(1L, "CODE-1", order);
        when(orderRepository.findForMail(501L)).thenReturn(Optional.of(order));
        when(ticketRepository.findAllByIdIn(List.of(1L))).thenReturn(List.of(t1));
        when(ticketPdfService.getPdfBytes(1L)).thenReturn(new byte[]{9});
        MimeMessage mime = new MimeMessage(session);
        when(mailSender.createMimeMessage()).thenReturn(mime);
        doThrow(new MailSendException("smtp down")).when(mailSender).send(any(MimeMessage.class));

        org.assertj.core.api.Assertions.assertThatThrownBy(
                        () -> service.sendOrderConfirmationStrict(501L, List.of(1L), null, null))
                .isInstanceOf(huce.fit.ezticket_backend.exception.BookingException.class)
                .hasFieldOrPropertyWithValue("errorCode", "MAIL_SEND_FAILED")
                .hasFieldOrPropertyWithValue("httpStatus", org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE);
    }

    @Test
    void onTicketsReady_mailServiceFailure_doesNotPropagate() {
        OrderMailService failing = (o, t) -> {
            throw new RuntimeException("boom");
        };
        OrderMailListener listener = new OrderMailListener(failing);
        assertThatCode(() -> listener.onTicketsReady(
                new huce.fit.ezticket_backend.event.TicketsReadyEvent(501L, List.of(1L))))
                .doesNotThrowAnyException();
    }

    @Test
    void renderTemplate_untrustedText_escapesHtml() {
        Context ctx = new Context(java.util.Locale.forLanguageTag("vi-VN"));
        ctx.setVariable("fullName", "<script>alert(1)</script>");
        ctx.setVariable("orderCode", "ORD-1");
        ctx.setVariable("eventTitle", "E");
        ctx.setVariable("startTime", "t");
        ctx.setVariable("venue", "v");
        ctx.setVariable("items", List.of());
        ctx.setVariable("totalAmount", "0 ₫");
        ctx.setVariable("ticketCount", 1);
        String html = realTemplateEngine.process("mail/order-confirmation", ctx);
        assertThat(html).doesNotContain("<script>alert(1)</script>");
        assertThat(html).contains("&lt;script&gt;");
    }

    @Test
    void sendOrderConfirmationStrict_nullOrderId_throwsInvalidMailData() throws Exception {
        org.assertj.core.api.Assertions.assertThatThrownBy(
                        () -> service.sendOrderConfirmationStrict(null, List.of(1L), null, null))
                .isInstanceOf(huce.fit.ezticket_backend.exception.BookingException.class)
                .hasFieldOrPropertyWithValue("errorCode", "INVALID_MAIL_DATA");
    }

    @Test
    void sendOrderConfirmationStrict_ticketBelongsToAnotherOrder_throwsInvalidMailData() throws Exception {
        Order order = orderFixture();
        Order otherOrder = Order.builder().id(999L).build();
        Ticket mismatched = Ticket.builder().id(3L).order(otherOrder).build();
        when(orderRepository.findForMail(501L)).thenReturn(Optional.of(order));
        when(ticketRepository.findAllByIdIn(List.of(3L))).thenReturn(List.of(mismatched));

        org.assertj.core.api.Assertions.assertThatThrownBy(
                        () -> service.sendOrderConfirmationStrict(501L, List.of(3L), null, null))
                .isInstanceOf(huce.fit.ezticket_backend.exception.BookingException.class)
                .hasFieldOrPropertyWithValue("errorCode", "INVALID_MAIL_DATA");
    }

    @Test
    void sendOrderConfirmationStrict_emptyPdf_throwsMailSendFailed() throws Exception {
        Order order = orderFixture();
        when(orderRepository.findForMail(501L)).thenReturn(Optional.of(order));
        Ticket t1 = ticketFixture(1L, "CODE-1", order);
        when(ticketRepository.findAllByIdIn(List.of(1L))).thenReturn(List.of(t1));
        when(ticketPdfService.getPdfBytes(1L)).thenReturn(new byte[0]);

        org.assertj.core.api.Assertions.assertThatThrownBy(
                        () -> service.sendOrderConfirmationStrict(501L, List.of(1L), null, null))
                .isInstanceOf(huce.fit.ezticket_backend.exception.BookingException.class)
                .hasFieldOrPropertyWithValue("errorCode", "MAIL_SEND_FAILED");
    }

    @Test
    void sendOrderConfirmationStrict_recipientOverride_sendsToOverrideAddress() throws Exception {
        Order order = orderFixture();
        when(orderRepository.findForMail(501L)).thenReturn(Optional.of(order));
        Ticket t1 = ticketFixture(1L, "CODE-1", order);
        when(ticketRepository.findAllByIdIn(List.of(1L))).thenReturn(List.of(t1));
        MimeMessage mime = new MimeMessage(session);
        when(mailSender.createMimeMessage()).thenReturn(mime);
        when(ticketPdfService.getPdfBytes(1L)).thenReturn(new byte[]{1, 2});
        service.sendOrderConfirmationStrict(501L, List.of(1L), "override@ezticket.vn", "Tran Thi B");
        verify(mailSender).send(mime);
        assertThat(mime.getAllRecipients()[0].toString()).contains("override@ezticket.vn");
    }

    @ParameterizedTest
    @CsvSource(value = {"NULL,***", "invalid,***", "ab@ezticket.vn,***@ezticket.vn", "buyer@ezticket.vn,bu***@ezticket.vn"}, nullValues = "NULL")
    void maskEmail_emailShape_returnsMaskedAddress(String email, String expected) {
        assertThat(OrderMailServiceImpl.maskEmail(email)).isEqualTo(expected);
    }
}
