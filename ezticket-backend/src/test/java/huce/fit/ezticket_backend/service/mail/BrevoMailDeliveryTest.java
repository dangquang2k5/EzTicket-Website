package huce.fit.ezticket_backend.service.mail;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import huce.fit.ezticket_backend.dto.auth.ForgotPasswordRequest;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.security.JwtUtils;
import huce.fit.ezticket_backend.service.AuthService;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mail.MailSendException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class BrevoMailDeliveryTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final AtomicInteger calls = new AtomicInteger();
    private HttpServer server;
    private BrevoMailDelivery delivery;
    private volatile JsonNode payload;
    private volatile int status = 201;

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v3/smtp/email", exchange -> {
            try (exchange) {
                calls.incrementAndGet();
                var headers = exchange.getRequestHeaders();
                if (!"POST".equals(exchange.getRequestMethod())
                        || !"test-key".equals(headers.getFirst("api-key"))
                        || !"application/json".equals(headers.getFirst("Content-Type"))) {
                    exchange.sendResponseHeaders(400, -1);
                    return;
                }
                payload = mapper.readTree(exchange.getRequestBody());
                exchange.sendResponseHeaders(status, 0);
                exchange.getResponseBody().write((status == 201
                        ? "{\"messageId\":\"accepted\"}" : "private response").getBytes());
            }
        });
        server.start();
        delivery = new BrevoMailDelivery(mapper, "test-key", "sender@example.test", "EzTicket",
                URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/v3/smtp/email"));
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    @Test
    void forgotPassword_activeAccount_sendsEscapedResetLinkToUser() {
        var users = mock(UserRepository.class);
        var jwt = mock(JwtUtils.class);
        var auth = new AuthService(users, mock(PasswordEncoder.class), jwt, delivery);
        ReflectionTestUtils.setField(auth, "frontendUrl", "https://web.example.test/");
        String email = "buyer@example.test";
        when(users.findByEmail(email)).thenReturn(Optional.of(User.builder().email(email)
                .fullName("<b>Khách</b>").passwordHash("hash").status(UserStatus.ACTIVE).build()));
        when(jwt.generatePasswordResetToken(email, "hash")).thenReturn("a+b");

        auth.forgotPassword(new ForgotPasswordRequest(email));

        assertThat(calls.get()).isOne();
        assertThat(payload.at("/to/0/email").asText()).isEqualTo(email);
        String link = "https://web.example.test/reset-password?token=a%2Bb";
        assertThat(payload.path("textContent").asText()).contains(link);
        assertThat(payload.path("htmlContent").asText()).contains(link, "&lt;b&gt;Khách").doesNotContain("<b>Khách");
        assertThat(payload.has("attachment")).isFalse();
    }

    @Test
    void sendTickets_twoPdfs_postsBothFilesWithOriginalNamesAndBytes() throws IOException {
        byte[] first = {1, 2, 3};
        byte[] second = {4, 5, -1, 7};
        delivery.sendTickets("buyer@example.test", "Đơn số 1", "<p>Đã đặt vé</p>", List.of(
                new MailDelivery.Pdf("ve-1.pdf", first), new MailDelivery.Pdf("ve-2.pdf", second)));

        assertThat(calls.get()).isOne();
        assertThat(payload.at("/sender/email").asText()).isEqualTo("sender@example.test");
        assertThat(payload.at("/sender/name").asText()).isEqualTo("EzTicket");
        assertThat(payload.at("/to/0/email").asText()).isEqualTo("buyer@example.test");
        assertThat(payload.path("subject").asText()).isEqualTo("Đơn số 1");
        assertThat(payload.path("htmlContent").asText()).isEqualTo("<p>Đã đặt vé</p>");
        assertThat(payload.at("/attachment/0/name").asText()).isEqualTo("ve-1.pdf");
        assertThat(payload.at("/attachment/0/content").binaryValue()).isEqualTo(first);
        assertThat(payload.at("/attachment/1/name").asText()).isEqualTo("ve-2.pdf");
        assertThat(payload.at("/attachment/1/content").binaryValue()).isEqualTo(second);
        assertThat(payload.toString()).doesNotContain("test-key");
    }

    @ParameterizedTest
    @ValueSource(ints = {302, 400, 401, 403, 429, 500})
    void sendText_rejectedRequest_reportsOnlyStatusWithoutRetry(int code) {
        status = code;
        assertThatThrownBy(() -> delivery.sendText("buyer@example.test", "Reset", "private token"))
                .isInstanceOf(MailSendException.class).hasMessage("Brevo HTTP " + code);
        assertThat(calls.get()).isOne();
    }

    @Test
    void sendText_connectionRefused_wrapsTransportError() {
        server.stop(0);
        assertThatThrownBy(() -> delivery.sendText("buyer@example.test", "Reset", "private token"))
                .isInstanceOf(MailSendException.class)
                .hasMessageStartingWith("Brevo request failed")
                .hasMessageNotContaining("private token")
                .hasMessageNotContaining("test-key");
    }
}
