package huce.fit.ezticket_backend.ticket;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.support.Scrum35TestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * SCRUM-35 - TC nhóm C: toàn vẹn QR HMAC-SHA256.
 *
 * <p>Test tính lại chữ ký bằng HMAC độc lập (không gọi lại code production) để
 * chứng minh chữ ký trong DB đúng chuẩn, và kiểm tra các trường hợp bị sửa.
 */
@DisplayName("SCRUM-35 - Toan ven QR HMAC-SHA256")
class TicketQrIntegrityTest extends Scrum35TestSupport {

    private static final String QR_SECRET = "test-only-qr-secret";

    @Autowired
    private TicketRepository ticketRepository;

    @Value("${ticket.qr.secret}")
    private String configuredSecret;

    /** Tao 1 don da thanh toan va doi worker sinh ve xong. */
    private Ticket issueOneTicket(String prefix) {
        Event event = newEvent(prefix + "-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 2, 4);
        User user = newUser(prefix + "-" + uniqueSuffix() + "@ezticket.test");
        String token = tokenFor(user.getEmail());

        ResponseEntity<String> hold = postJson("/api/v1/bookings/hold",
                Map.of("items", List.of(Map.of("ticketTypeId", type.getId(), "quantity", 1))), token);
        assertEquals(201, hold.getStatusCode().value(), "Giu cho phai thanh cong");
        long orderId = readBody(hold).get("data").get("orderId").asLong();

        pay(orderId, token);


        List<Ticket> tickets = ticketRepository.findByOrderId(orderId);
        assertEquals(1, tickets.size(), "Don 1 ve phai sinh dung 1 ve");
        return ticketRepository.findDetailByTicketCode(tickets.get(0).getTicketCode()).orElseThrow();
    }

    private String hmacBase64Url(String payload) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(QR_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }

    private ResponseEntity<String> verifyFor(Ticket ticket, String qrContent, Long eventId, String adminToken) {
        Long showingId = ticket.getTicketType().getShowing().getId();
        Map<String, Object> body = eventId == null
                ? Map.of("qrContent", qrContent, "showingId", showingId)
                : Map.of("qrContent", qrContent, "eventId", eventId, "showingId", showingId);
        return postJson("/api/v1/tickets/verify", body, adminToken);
    }

    @Test
    @DisplayName("TC-C01: chu ky QR trong DB khop HMAC tinh lai va verify thanh cong")
    void chuKyQrKhopHmac() throws Exception {
        Ticket ticket = issueOneTicket("qr-ok");
        User admin = newAdmin("qr-admin-" + uniqueSuffix() + "@ezticket.test");

        assertEquals(QR_SECRET, configuredSecret, "Profile test phai dung secret co dinh");
        assertEquals(hmacBase64Url(ticket.getQrPayload()), ticket.getQrSignature(),
                "Chu ky trong DB phai bang HMAC-SHA256 cua payload");

        String qrContent = ticket.getQrPayload() + "." + ticket.getQrSignature();
        assertEquals(4, qrContent.split("\\.").length,
                "Format QR phai la ticketCode.eventId.epochSec.signature");

        ResponseEntity<String> response = verifyFor(ticket, qrContent, null, adminTokenFor(admin.getEmail()));
        assertEquals(200, response.getStatusCode().value());
        assertTrue(readBody(response).get("data").get("valid").asBoolean());
        assertEquals(ticket.getTicketCode(),
                readBody(response).get("data").get("code").asText());
    }

    @Test
    @DisplayName("TC-C02: sua payload (doi eventId) -> 400 INVALID_SIGNATURE")
    void payloadBiSuaBiTuChoi() {
        Ticket ticket = issueOneTicket("qr-payload");
        User admin = newAdmin("qr-admin2-" + uniqueSuffix() + "@ezticket.test");

        String[] parts = ticket.getQrPayload().split("\\.");
        long tamperedEventId = Long.parseLong(parts[1]) + 1;
        String tampered = parts[0] + "." + tamperedEventId + "." + parts[2]
                + "." + ticket.getQrSignature();
        assertNotEquals(ticket.getQrPayload() + "." + ticket.getQrSignature(), tampered);

        ResponseEntity<String> response = verifyFor(ticket, tampered, null, adminTokenFor(admin.getEmail()));

        assertEquals(400, response.getStatusCode().value());
        assertEquals("INVALID_SIGNATURE", errorCode(response));
    }

    @Test
    @DisplayName("TC-C03: sua chu ky -> 400 INVALID_SIGNATURE")
    void chuKyBiSuaBiTuChoi() {
        Ticket ticket = issueOneTicket("qr-signature");
        User admin = newAdmin("qr-admin3-" + uniqueSuffix() + "@ezticket.test");

        String signature = ticket.getQrSignature();
        char last = signature.charAt(signature.length() - 1);
        char replacement = last == 'A' ? 'B' : 'A';
        String tamperedSignature = signature.substring(0, signature.length() - 1) + replacement;

        ResponseEntity<String> response = verifyFor(ticket,
                ticket.getQrPayload() + "." + tamperedSignature, null,
                adminTokenFor(admin.getEmail()));

        assertEquals(400, response.getStatusCode().value());
        assertEquals("INVALID_SIGNATURE", errorCode(response));
    }

    @Test
    @DisplayName("TC-C04: quet lai ve da su dung -> 409 ALREADY_USED, khong doi trang thai lan 2")
    void quetLaiVeDaSuDung() {
        Ticket ticket = issueOneTicket("qr-rescan");
        User admin = newAdmin("qr-admin4-" + uniqueSuffix() + "@ezticket.test");
        String adminToken = adminTokenFor(admin.getEmail());
        String qrContent = ticket.getQrPayload() + "." + ticket.getQrSignature();

        ResponseEntity<String> first = postJson(
                "/api/v1/tickets/" + ticket.getTicketCode() + "/check-in",
                Map.of("gate", "Cổng A", "showingId", ticket.getTicketType().getShowing().getId()), adminToken);
        assertEquals(200, first.getStatusCode().value());
        assertEquals("USED", readBody(first).get("data").get("status").asText());

        ResponseEntity<String> second = postJson(
                "/api/v1/tickets/" + ticket.getTicketCode() + "/check-in",
                Map.of("gate", "Cổng A", "showingId", ticket.getTicketType().getShowing().getId()), adminToken);
        assertEquals(409, second.getStatusCode().value());
        assertEquals("ALREADY_USED", errorCode(second));

        ResponseEntity<String> verifyAgain = verifyFor(ticket, qrContent, null, adminToken);
        assertEquals(409, verifyAgain.getStatusCode().value());
        assertEquals("ALREADY_USED", errorCode(verifyAgain));

        String status = jdbc.queryForObject(
                "SELECT status FROM tickets WHERE id = ?", String.class, ticket.getId());
        assertEquals("USED", status);
        assertNotNull(jdbc.queryForObject(
                "SELECT checked_in_at FROM tickets WHERE id = ?", Object.class, ticket.getId()));
    }

    @Test
    @DisplayName("TC-C05: quet ve dung chu ky nhung sai su kien -> 400 WRONG_EVENT")
    void veDungChuKyNhungSaiSuKien() {
        Ticket ticket = issueOneTicket("qr-wrong-event");
        User admin = newAdmin("qr-admin5-" + uniqueSuffix() + "@ezticket.test");

        ResponseEntity<String> response = verifyFor(ticket,
                ticket.getQrPayload() + "." + ticket.getQrSignature(),
                ticket.getEvent().getId() + 999,
                adminTokenFor(admin.getEmail()));

        assertEquals(400, response.getStatusCode().value());
        assertEquals("WRONG_EVENT", errorCode(response));
    }

    @Test
    @DisplayName("TC-C06: GET /tickets/my tra ve dung ve cua nguoi dung (chong loi 42P18)")
    void danhSachVeCuaToi() {
        Event event = newEvent("my-tickets-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 2, 4);
        User user = newUser("mytickets-" + uniqueSuffix() + "@ezticket.test");
        String token = tokenFor(user.getEmail());

        ResponseEntity<String> hold = postJson("/api/v1/bookings/hold",
                Map.of("items", List.of(Map.of("ticketTypeId", type.getId(), "quantity", 1))), token);
        assertEquals(201, hold.getStatusCode().value());
        long orderId = readBody(hold).get("data").get("orderId").asLong();

        pay(orderId, token);

        String code = ticketRepository.findByOrderId(orderId).get(0).getTicketCode();

        // Khong truyen tham so loc: truoc day loi SQL 42P18 -> 500/403.
        ResponseEntity<String> response = getJson("/api/v1/tickets/my", token);
        assertEquals(200, response.getStatusCode().value(), response.getBody());
        JsonNode data = readBody(response).get("data");
        assertEquals(1, data.get("totalElements").asInt());
        assertEquals(code, data.get("content").get(0).get("code").asText());

        // Co tham so upcoming=true cung phai hoat dong.
        assertEquals(200, getJson("/api/v1/tickets/my?upcoming=true", token).getStatusCode().value());

        // Nguoi khac khong thay ve nay.
        User stranger = newUser("mytickets-other-" + uniqueSuffix() + "@ezticket.test");
        ResponseEntity<String> other = getJson("/api/v1/tickets/my", tokenFor(stranger.getEmail()));
        assertEquals(0, readBody(other).get("data").get("totalElements").asInt());
    }

    @Test
    @DisplayName("TC-C07: ve cua suat A khong duoc verify/check-in tai suat B cung su kien")
    void chanVeSaiSuatDienCungSuKien() {
        Ticket ticket = issueOneTicket("qr-wrong-showing");
        var original = ticket.getTicketType().getShowing();
        var other = showings.save(huce.fit.ezticket_backend.entity.EventShowing.builder()
                .event(ticket.getEvent()).startTime(original.getStartTime().plusDays(1))
                .endTime(original.getEndTime().plusDays(1)).build());
        String adminToken = adminTokenFor(newAdmin("showing-admin-" + uniqueSuffix() + "@ezticket.test").getEmail());
        String qr = ticket.getQrPayload() + "." + ticket.getQrSignature();

        var verify = postJson("/api/v1/tickets/verify",
                Map.of("qrContent", qr, "showingId", other.getId()), adminToken);
        assertEquals(400, verify.getStatusCode().value(), verify.getBody());
        assertEquals("WRONG_SHOWING", errorCode(verify));
        var checkin = postJson("/api/v1/tickets/" + ticket.getTicketCode() + "/check-in",
                Map.of("showingId", other.getId()), adminToken);
        assertEquals(400, checkin.getStatusCode().value(), checkin.getBody());
        assertEquals("WRONG_SHOWING", errorCode(checkin));
        assertEquals("VALID", ticketRepository.findById(ticket.getId()).orElseThrow().getStatus().name());
        assertEquals(200, verifyFor(ticket, qr, null, adminToken).getStatusCode().value());
    }

    @Test
    @DisplayName("TC-C08: verify/check-in thieu showingId bi tu choi va khong tieu thu ve")
    void batBuocChonSuatDienTruocKhiSoatVe() {
        Ticket ticket = issueOneTicket("qr-require-showing");
        String adminToken = adminTokenFor(newAdmin("required-admin-" + uniqueSuffix() + "@ezticket.test").getEmail());
        var verify = postJson("/api/v1/tickets/verify",
                Map.of("qrContent", ticket.getQrPayload() + "." + ticket.getQrSignature()), adminToken);
        assertEquals(400, verify.getStatusCode().value(), verify.getBody());
        assertEquals("VALIDATION_ERROR", errorCode(verify));
        var checkin = postJson("/api/v1/tickets/" + ticket.getTicketCode() + "/check-in",
                Map.of("gate", "Gate A"), adminToken);
        assertEquals(400, checkin.getStatusCode().value(), checkin.getBody());
        assertEquals("VALIDATION_ERROR", errorCode(checkin));
        assertEquals("VALID", ticketRepository.findById(ticket.getId()).orElseThrow().getStatus().name());
        assertEquals(200, postJson("/api/v1/tickets/" + ticket.getTicketCode() + "/check-in",
                Map.of("showingId", ticket.getTicketType().getShowing().getId()), adminToken)
                .getStatusCode().value());
    }

}
