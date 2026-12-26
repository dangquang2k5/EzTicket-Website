package huce.fit.ezticket_backend.ticket;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.Result;
import com.google.zxing.client.j2se.BufferedImageLuminanceSource;
import com.google.zxing.common.HybridBinarizer;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import huce.fit.ezticket_backend.support.IntegrationTestSupport;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.awt.image.BufferedImage;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import static org.awaitility.Awaitility.await;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * SCRUM-35 - TC nhóm D: nội dung PDF và QR nhúng phải khớp dữ liệu trong DB.
 */
@DisplayName("SCRUM-35 - Doi chieu PDF ve voi du lieu DB")
class TicketPdfIntegrityTest extends IntegrationTestSupport {

    private static final String QR_SECRET = "test-secret-123";

    @Autowired
    private TicketRepository ticketRepository;

    @Autowired
    private TicketPdfService ticketPdfService;

    private Ticket issueTicketWithPdf(String prefix) {
        Event event = newEvent(prefix + "-" + uniqueSuffix());
        var start = event.getStartTime().toLocalDate().atTime(19, 30);
        event.setStartTime(start);
        event.setEndTime(start.plusHours(2));
        eventRepository.saveAndFlush(event);
        TicketType type = newTicketType(event, "VIP", 3, 4);
        User user = newUser(prefix + "-" + uniqueSuffix() + "@ezticket.test");
        String token = tokenFor(user.getEmail());

        ResponseEntity<String> hold = postJson("/api/bookings/hold",
                Map.of("items", List.of(Map.of("ticketTypeId", type.getId(), "quantity", 2))), token);
        assertEquals(201, hold.getStatusCode().value());
        long orderId = readBody(hold).get("data").get("orderId").asLong();

        ResponseEntity<String> pay = postJson("/api/orders/" + orderId + "/payment",
                Map.of("paymentMethod", "VN_PAY_SANDBOX"), token);
        assertEquals(200, pay.getStatusCode().value());

        await().atMost(Duration.ofSeconds(30))
                .pollInterval(Duration.ofMillis(200))
                .until(() -> ticketRepository.findByOrderId(orderId).size() == 2
                        && ticketRepository.findByOrderId(orderId).stream()
                        .allMatch(t -> t.getPdfUrl() != null));

        List<Ticket> tickets = ticketRepository.findByOrderId(orderId);
        assertEquals(2, tickets.size(), "Mua 2 ve phai sinh dung 2 ve");
        // Nap eagerly event/ticketType/user de doc thong tin ngoai transaction.
        return ticketRepository.findDetailByTicketCode(tickets.get(0).getTicketCode())
                .orElseThrow();
    }

    private String hmacBase64Url(String payload) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(QR_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }

    private String decodeQr(BufferedImage image) throws Exception {
        BinaryBitmap bitmap = new BinaryBitmap(
                new HybridBinarizer(new BufferedImageLuminanceSource(image)));
        Result result = new MultiFormatReader().decode(bitmap);
        return result.getText();
    }

    @Test
    @DisplayName("TC-D01: PDF chua dung ma ve, nguoi giu ve, su kien, hang ve trong DB")
    void pdfChuaThongTinKhopDb() throws Exception {
        Ticket ticket = issueTicketWithPdf("pdf-text");
        byte[] pdf = ticketPdfService.getPdfBytes(ticket.getId());

        assertEquals("%PDF", new String(pdf, 0, 4, StandardCharsets.US_ASCII));

        try (PDDocument document = PDDocument.load(pdf)) {
            String text = new PDFTextStripper().getText(document);
            assertTrue(text.contains("19:30"), "PDF must show the selected showing time");
            assertTrue(text.contains(ticket.getTicketCode()),
                    "PDF phai chua ma ve " + ticket.getTicketCode());
            assertTrue(text.contains(ticket.getHolderName()),
                    "PDF phai chua ten nguoi giu ve");
            assertTrue(text.contains(ticket.getEvent().getTitle()),
                    "PDF phai chua ten su kien");
            assertTrue(text.contains(ticket.getTicketType().getName()),
                    "PDF phai chua hang ve");
        }
    }

    @Test
    @DisplayName("TC-D02: QR nhung trong PDF giai ma ra dung chuoi QR trong DB")
    void qrTrongPdfKhopDb() throws Exception {
        Ticket ticket = issueTicketWithPdf("pdf-qr");
        byte[] pdf = ticketPdfService.getPdfBytes(ticket.getId());
        String expectedQr = ticket.getQrPayload() + "." + ticket.getQrSignature();

        String decoded;
        try (PDDocument document = PDDocument.load(pdf)) {
            BufferedImage page = new PDFRenderer(document).renderImageWithDPI(0, 300);
            decoded = decodeQr(page);
        }

        assertNotNull(decoded, "Phai giai ma duoc QR trong PDF");
        assertEquals(expectedQr, decoded, "QR trong PDF phai trung chuoi QR trong DB");
        assertEquals(ticket.getQrPayload() + "." + hmacBase64Url(ticket.getQrPayload()), decoded,
                "Chu ky trong QR phai khop HMAC tinh lai");
    }

    @Test
    @DisplayName("TC-D03: moi ve trong cung don co QR rieng, khong trung nhau")
    void moiVeCoQrRieng() {
        Ticket first = issueTicketWithPdf("pdf-unique");
        List<Ticket> tickets = ticketRepository.findByOrderId(first.getOrder().getId());

        assertEquals(2, tickets.size());
        assertEquals(2, tickets.stream().map(Ticket::getQrPayload).distinct().count(),
                "Hai ve phai co payload QR khac nhau");
        assertEquals(2, tickets.stream().map(Ticket::getQrSignature).distinct().count(),
                "Hai ve phai co chu ky khac nhau");
    }
}
