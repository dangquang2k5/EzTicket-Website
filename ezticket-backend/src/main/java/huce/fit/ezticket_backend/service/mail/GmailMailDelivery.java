package huce.fit.ezticket_backend.service.mail;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.mail.MessagingException;
import jakarta.mail.Session;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.MimeMessageHelper;

import static java.nio.charset.StandardCharsets.UTF_8;

final class GmailMailDelivery implements MailDelivery {
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    private final ObjectMapper mapper;
    private final URI tokenUri;
    private final URI sendUri;
    private final String form;
    private final String sender;
    private final String name;
    private String token;
    private Instant refreshAt = Instant.EPOCH;

    GmailMailDelivery(ObjectMapper mapper, String id, String secret, String refresh, String sender, String name) {
        this(mapper, id, secret, refresh, sender, name, URI.create("https://oauth2.googleapis.com/token"),
                URI.create("https://gmail.googleapis.com/gmail/v1/users/me/messages/send"));
    }

    GmailMailDelivery(ObjectMapper mapper, String id, String secret, String refresh, String sender, String name,
                      URI tokenUri, URI sendUri) {
        this.mapper = mapper;
        this.sender = sender;
        this.name = name;
        this.tokenUri = tokenUri;
        this.sendUri = sendUri;
        form = "grant_type=refresh_token&client_id=" + URLEncoder.encode(id, UTF_8)
                + "&client_secret=" + URLEncoder.encode(secret, UTF_8)
                + "&refresh_token=" + URLEncoder.encode(refresh, UTF_8);
    }

    @Override
    public void sendText(String recipient, String subject, String text) {
        send(recipient, subject, text, false, List.of());
    }

    @Override
    public void sendTickets(String recipient, String subject, String html, List<Pdf> attachments) {
        send(recipient, subject, html, true, attachments);
    }

    private void send(String recipient, String subject, String body, boolean html, List<Pdf> attachments) {
        try {
            MimeMessage message = new MimeMessage(Session.getInstance(new Properties()));
            MimeMessageHelper helper = new MimeMessageHelper(message, !attachments.isEmpty(), "UTF-8");
            helper.setFrom(new InternetAddress(sender, name, "UTF-8"));
            helper.setTo(new InternetAddress(recipient, true));
            helper.setSubject(subject);
            helper.setText(body, html);
            for (Pdf pdf : attachments) {
                helper.addAttachment(pdf.name(), new ByteArrayResource(pdf.content()), "application/pdf");
            }
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            message.writeTo(output);
            String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(output.toByteArray());
            String json = mapper.writeValueAsString(Map.of("raw", raw));
            String bearer = accessToken(null);
            int status = deliver(json, bearer);
            // Only an explicit authentication rejection is safe to replay.
            if (status == 401) status = deliver(json, accessToken(bearer));
            if (status != 200) throw new MailSendException("Gmail HTTP " + status);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new MailSendException("Gmail interrupted");
        } catch (IOException | MessagingException | IllegalArgumentException ex) {
            throw new MailSendException("Gmail message preparation or transport failed");
        }
    }

    private int deliver(String json, String bearer) throws IOException, InterruptedException {
        var request = HttpRequest.newBuilder(sendUri).timeout(Duration.ofSeconds(20))
                .header("Authorization", "Bearer " + bearer).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json)).build();
        return http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
    }

    private synchronized String accessToken(String rejected) throws IOException, InterruptedException {
        Instant now = Instant.now();
        if (token != null && !token.equals(rejected) && now.isBefore(refreshAt)) return token;
        refreshAt = Instant.EPOCH;
        var request = HttpRequest.newBuilder(tokenUri).timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form)).build();
        var response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new MailSendException("Gmail OAuth HTTP " + response.statusCode() + " - check OAuth credentials");
        }
        var data = mapper.readTree(response.body());
        String value = data.path("access_token").asText("");
        if (value.isBlank()) throw new MailSendException("Missing Gmail access token");
        token = value;
        refreshAt = now.plusSeconds(Math.max(0, Math.min(3600, data.path("expires_in").asLong()) - 60));
        return token;
    }
}
