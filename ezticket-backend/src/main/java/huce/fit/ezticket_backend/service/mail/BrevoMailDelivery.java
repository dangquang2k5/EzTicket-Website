package huce.fit.ezticket_backend.service.mail;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.mail.MailSendException;
import org.springframework.web.util.HtmlUtils;

final class BrevoMailDelivery implements MailDelivery {
    private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();
    private final URI endpoint;
    private final ObjectMapper mapper;
    private final String key;
    private final Map<String, String> sender;

    BrevoMailDelivery(ObjectMapper mapper, String key, String from, String name) {
        this(mapper, key, from, name, URI.create("https://api.brevo.com/v3/smtp/email"));
    }

    BrevoMailDelivery(ObjectMapper mapper, String key, String from, String name, URI endpoint) {
        this.mapper = mapper;
        this.key = key;
        this.sender = Map.of("email", from, "name", name);
        this.endpoint = endpoint;
    }

    @Override
    public void sendText(String recipient, String subject, String text) {
        String html = "<html><body>" + HtmlUtils.htmlEscape(text, "UTF-8").replace("\n", "<br>") + "</body></html>";
        send(recipient, subject, html, text, List.of());
    }

    @Override
    public void sendTickets(String recipient, String subject, String html, List<Pdf> attachments) {
        send(recipient, subject, html, null, attachments);
    }

    private void send(String recipient, String subject, String html, String text, List<Pdf> attachments) {
        Map<String, Object> body = new HashMap<>();
        body.put("sender", sender);
        body.put("to", List.of(Map.of("email", recipient)));
        body.put("subject", subject);
        body.put("htmlContent", html);
        if (text != null) {
            body.put("textContent", text);
        }
        if (!attachments.isEmpty()) {
            // Jackson serializes each byte[] directly as a Base64 string.
            body.put("attachment", attachments);
        }
        try {
            HttpRequest request = HttpRequest.newBuilder(endpoint)
                    .timeout(Duration.ofSeconds(15))
                    .header("api-key", key)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(mapper.writeValueAsBytes(body)))
                    .build();
            int status = client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
            if (status != 201) {
                throw new MailSendException("Brevo HTTP " + status);
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new MailSendException("Brevo request interrupted");
        } catch (IOException | IllegalArgumentException ex) {
            // Do not log request headers, reset links or response bodies. A timeout may follow acceptance.
            throw new MailSendException("Brevo request failed (" + ex.getClass().getSimpleName() + ")");
        }
    }
}
