package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.service.TicketsService;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import huce.fit.ezticket_backend.service.qr.QrImageService;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.SpyBean;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.doAnswer;

class PdfCheckInConcurrencyIntegrationTest extends DatabaseTestSupport {
    @Autowired TicketsService issuance;
    @Autowired TicketPdfService pdf;
    @SpyBean QrImageService images;

    @Test
    @DisplayName("TC-D04: PDF render loaded VALID cannot overwrite a concurrent committed check-in")
    void generatingPdfCannotUndoCommittedCheckIn() throws Exception {
        TicketType type = ticketType("VIP", 5);
        type.setSoldQuantity(1);
        types.save(type);
        Order order = Order.builder().user(buyer).orderCode("PDF-CHECKIN-RACE")
                .status(OrderStatus.PAID).totalAmount(type.getPrice()).build();
        order.getOrderItems().add(OrderItem.builder().order(order).ticketType(type).quantity(1)
                .unitPrice(type.getPrice()).subtotal(type.getPrice()).build());
        Long orderId = orders.save(order).getId();
        // No OrderPaidEvent: the test owns the only PDF rendering task.
        Ticket ticket = issuance.generateTickets(orderId).getFirst();
        Long showingId = type.getShowing().getId();
        User staff = users.save(User.builder().fullName("Gate Admin").email("gate-admin@example.test")
                .passwordHash("unused-password-hash").role(UserRole.ADMIN).status(UserStatus.ACTIVE).build());
        String adminToken = jwt.generateAccessToken(staff.getEmail(), "ADMIN");

        CountDownLatch loadedForRendering = new CountDownLatch(1);
        CountDownLatch resumeRendering = new CountDownLatch(1);
        String qr = ticket.getQrPayload() + "." + ticket.getQrSignature();
        doAnswer(invocation -> {
            // generatePdf already loaded the VALID entity in its own transaction.
            loadedForRendering.countDown();
            assertTrue(resumeRendering.await(10, TimeUnit.SECONDS), "Rendering must be resumed");
            return invocation.callRealMethod();
        }).when(images).generateQrPng(qr);

        ExecutorService pool = Executors.newSingleThreadExecutor();
        try {
            Future<byte[]> rendering = pool.submit(() -> pdf.generatePdf(ticket.getId()));
            assertTrue(loadedForRendering.await(10, TimeUnit.SECONDS), "PDF must reach the rendering barrier");

            var checkin = post("/api/v1/tickets/" + ticket.getTicketCode() + "/check-in",
                    Map.of("showingId", showingId, "gate", "Gate A"), adminToken);
            assertThat(checkin.getStatusCode().value()).isEqualTo(200);
            Map<String, Object> committedCheckin = checkinState(ticket.getId());
            assertThat(committedCheckin).containsEntry("status", "USED")
                    .containsEntry("check_in_gate", "Gate A").containsEntry("checked_in_by", staff.getId());
            assertThat(committedCheckin.get("checked_in_at")).isNotNull();

            resumeRendering.countDown();
            byte[] bytes = rendering.get(10, TimeUnit.SECONDS);
            assertThat(new String(bytes, 0, 4, StandardCharsets.US_ASCII)).isEqualTo("%PDF");
            assertThat(checkinState(ticket.getId())).isEqualTo(committedCheckin);
            String storedPath = jdbc.queryForObject("SELECT pdf_url FROM tickets WHERE id = ?",
                    String.class, ticket.getId());
            assertThat(storedPath).isNotBlank();
            assertThat(Files.isRegularFile(Path.of(storedPath))).isTrue();

            var replay = post("/api/v1/tickets/" + ticket.getTicketCode() + "/check-in",
                    Map.of("showingId", showingId, "gate", "Gate B"), adminToken);
            assertThat(replay.getStatusCode().value()).isEqualTo(409);
            assertThat(replay.getBody().path("errorCode").asText()).isEqualTo("ALREADY_USED");
            assertThat(checkinState(ticket.getId())).isEqualTo(committedCheckin);
        } finally {
            resumeRendering.countDown();
            pool.shutdownNow();
            assertTrue(pool.awaitTermination(10, TimeUnit.SECONDS), "PDF task must terminate");
        }
    }

    private Map<String, Object> checkinState(Long ticketId) {
        return jdbc.queryForMap("""
                SELECT status, checked_in_at, check_in_gate, checked_in_by
                FROM tickets WHERE id = ?
                """, ticketId);
    }
}
