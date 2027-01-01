package huce.fit.ezticket_backend.service.mail;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import huce.fit.ezticket_backend.dto.auth.ForgotPasswordRequest;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.security.JwtUtils;
import huce.fit.ezticket_backend.service.AuthService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import static org.mockito.Mockito.*;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import java.io.ByteArrayInputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.util.Base64;
import java.util.List;
import java.util.Properties;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.*;
import org.springframework.mail.MailSendException;

import static org.assertj.core.api.Assertions.*;

class GmailMailDeliveryTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final AtomicInteger refreshes = new AtomicInteger();
    private final AtomicInteger sends = new AtomicInteger();
    private HttpServer server;
    private GmailMailDelivery delivery;
    private volatile byte[] raw;
    private volatile int tokenStatus = 200;
    private volatile int firstStatus = 200;
    private volatile String form;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/token", exchange -> {
            try (exchange) {
                form = new String(exchange.getRequestBody().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
                String token = "fake" + refreshes.incrementAndGet();
                exchange.sendResponseHeaders(tokenStatus, 0);
                exchange.getResponseBody().write(mapper.writeValueAsBytes(
                        java.util.Map.of("access_token", token, "expires_in", 3600)));
            }
        });
        server.createContext("/send", exchange -> {
            try (exchange) {
                int status = sends.incrementAndGet() == 1 ? firstStatus : 200;
                if (!("Bearer fake" + refreshes.get()).equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
                    status = 403;
                }
                raw = Base64.getUrlDecoder().decode(mapper.readTree(exchange.getRequestBody()).path("raw").asText());
                exchange.sendResponseHeaders(status, -1);
            }
        });
        server.start();
        URI root = URI.create("http://127.0.0.1:" + server.getAddress().getPort());
        delivery = new GmailMailDelivery(mapper, "id", "secret&", "r+1", "from@example.test", "EzTicket",
                root.resolve("/token"), root.resolve("/send"));
    }

    @AfterEach
    void stop() { server.stop(0); }

    private MimeMessage message() throws Exception {
        return new MimeMessage(Session.getInstance(new Properties()), new ByteArrayInputStream(raw));
    }

    private void send() {
        delivery.sendText("to@example.test", "Đặt lại mật khẩu", "https://example.test/reset?token=a%2Bb");
    }

    @Test
    void passwordResetUsesActualEncodedLink() throws Exception {
        var users = mock(UserRepository.class);
        var jwt = mock(JwtUtils.class);
        var auth = new AuthService(users, mock(PasswordEncoder.class), jwt, delivery);
        ReflectionTestUtils.setField(auth, "frontendUrl", "https://web.example.test/");
        String email = "buyer@example.test";
        when(users.findByEmail(email)).thenReturn(java.util.Optional.of(User.builder().email(email)
                .fullName("Khách").passwordHash("hash").status(UserStatus.ACTIVE).build()));
        when(jwt.generatePasswordResetToken(email, "hash")).thenReturn("a+b");
        auth.forgotPassword(new ForgotPasswordRequest(email));
        assertThat(message().getAllRecipients()[0].toString()).isEqualTo(email);
        assertThat(message().getContent().toString()).contains("https://web.example.test/reset-password?token=a%2Bb");
    }

    @Test
    void textAndTicketsShareTokenAndPreserveMime() throws Exception {
        send();
        assertThat(form).contains("client_id=id", "client_secret=secret%26", "refresh_token=r%2B1", "grant_type=refresh_token");
        var reset = message();
        assertThat(reset.getSubject()).isEqualTo("Đặt lại mật khẩu");
        assertThat(reset.getFrom()[0].toString()).contains("from@example.test");
        assertThat(reset.getAllRecipients()[0].toString()).isEqualTo("to@example.test");
        assertThat(reset.getContent().toString()).contains("reset?token=a%2Bb");
        delivery.sendTickets("to@example.test", "Vé", "<b>Vé</b>", List.of(
                new MailDelivery.Pdf("1.pdf", new byte[]{1}), new MailDelivery.Pdf("2.pdf", new byte[]{2})));
        var parts = (MimeMultipart) message().getContent();
        assertThat(parts.getCount()).isEqualTo(3);
        var content = (MimeMultipart) parts.getBodyPart(0).getContent();
        assertThat(content.getBodyPart(0).getContent().toString()).contains("<b>Vé</b>");
        for (int i = 1; i <= 2; i++) {
            assertThat(parts.getBodyPart(i).getFileName()).isEqualTo(i + ".pdf");
            assertThat(parts.getBodyPart(i).getInputStream().readAllBytes()).containsExactly((byte)i);
        }
        assertThat(refreshes.get()).isOne();
    }

    @Test
    void refreshesOnceAfterUnauthorized() {
        firstStatus = 401;
        send();
        assertThat(refreshes.get()).isEqualTo(2);
        assertThat(sends.get()).isEqualTo(2);
    }

    @Test
    void invalidRefreshTokenNeverSends() {
        tokenStatus = 400;
        assertThatThrownBy(this::send).isInstanceOf(MailSendException.class)
                .hasMessageContaining("OAuth HTTP 400").hasMessageNotContaining("fake");
        assertThat(sends.get()).isZero();
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(ints = {302, 400, 403, 429, 500, 503})
    void ambiguousFailureDoesNotResend(int status) {
        firstStatus = status;
        assertThatThrownBy(this::send).hasMessage("Gmail HTTP " + status);
        assertThat(sends.get()).isOne();
    }
}
