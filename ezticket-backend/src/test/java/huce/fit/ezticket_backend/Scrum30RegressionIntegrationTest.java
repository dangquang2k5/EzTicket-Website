package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.service.TicketsService;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import huce.fit.ezticket_backend.service.mail.OrderMailService;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import huce.fit.ezticket_backend.service.qr.HmacQrPayloadCodec;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Real HTTP, JPA and isolated DB/Redis; only PDF transport/SMTP are mocked. */
class Scrum30RegressionIntegrationTest extends DatabaseTestSupport {
    @Autowired TicketsService issuance;
    @Autowired OrderMailService mail;
    @Autowired Clock bookingClock;
    @MockBean TicketPdfService pdf;
    @MockBean JavaMailSenderImpl sender;
    @SpyBean HmacQrPayloadCodec qr;

    @BeforeEach void documents() {
        when(pdf.generatePdf(anyLong())).thenReturn(new byte[]{1, 2, 3});
        when(pdf.getPdfBytes(anyLong())).thenReturn(new byte[]{1, 2, 3});
        when(sender.createMimeMessage()).thenAnswer(call -> new MimeMessage(Session.getInstance(new Properties())));
    }

    private String admin() {
        var staff = users.save(User.builder().email("staff@example.test").fullName("Gate staff")
                .passwordHash("unused").role(UserRole.ADMIN).build());
        return jwt.generateAccessToken(staff.getEmail(), "ADMIN");
    }

    private List<Ticket> issued(TicketType type, int quantity) {
        var order = Order.builder().user(buyer).orderCode("TEST-" + UUID.randomUUID()).status(OrderStatus.PAID)
                .totalAmount(type.getPrice().multiply(BigDecimal.valueOf(quantity))).build();
        order.getOrderItems().add(OrderItem.builder().order(order).ticketType(type).quantity(quantity)
                .unitPrice(type.getPrice()).subtotal(order.getTotalAmount()).build());
        return issuance.generateTickets(orders.save(order).getId());
    }

    private TicketType freeType(int quantity) {
        var type = ticketType("FREE", quantity);
        type.setPrice(BigDecimal.ZERO);
        return types.save(type);
    }

    private long hold(TicketType type, int quantity) {
        var response = post("/api/bookings/hold", Map.of("items", List.of(Map.of(
                "ticketTypeId", type.getId(), "quantity", quantity))), token);
        assertThat(response.getStatusCode().value()).isEqualTo(201);
        return response.getBody().path("data").path("orderId").asLong();
    }

    private String freePath(long id) { return "/api/payments/orders/" + id + "/confirm-free"; }

    @Test void lockedDeletedAndDemotedAccountsCannotUseOldPrivileges() {
        buyer.setRole(UserRole.ADMIN);
        users.save(buyer);
        String privileged = jwt.generateAccessToken(buyer.getEmail(), "ADMIN");
        assertThat(get("/api/admin/dashboard", privileged).getStatusCode().value()).isEqualTo(200);
        buyer.setStatus(UserStatus.LOCKED);
        users.save(buyer);
        assertThat(get("/api/admin/dashboard", privileged).getStatusCode().value()).isEqualTo(401);
        assertThat(get("/api/tickets/my", privileged).getStatusCode().value()).isEqualTo(401);
        buyer.setStatus(UserStatus.ACTIVE);
        buyer.setRole(UserRole.USER);
        users.save(buyer);
        assertThat(get("/api/admin/dashboard", privileged).getStatusCode().value()).isEqualTo(403);
        users.deleteById(buyer.getId());
        assertThat(get("/api/tickets/my", privileged).getStatusCode().value()).isEqualTo(401);
    }

    @Test void scannerRequiresShowingAndRejectsAnotherShowingOfTheSameEvent() {
        var type = ticketType("VIP", 5);
        var ticket = issued(type, 1).getFirst();
        var other = showings.save(EventShowing.builder().event(event).startTime(event.getStartTime().plusDays(1)).build());
        String staff = admin();
        String content = ticket.getQrPayload() + "." + ticket.getQrSignature();
        assertThat(post("/api/tickets/verify", Map.of("qrContent", content), staff).getStatusCode().value()).isEqualTo(400);
        var rejected = post("/api/tickets/verify", Map.of("qrContent", content, "eventId", event.getId(), "showingId", other.getId()), staff);
        assertThat(rejected.getBody().path("errorCode").asText()).isEqualTo("WRONG_SHOWING");
        String checkIn = "/api/tickets/" + ticket.getTicketCode() + "/check-in";
        assertThat(post(checkIn, Map.of(), staff).getStatusCode().value()).isEqualTo(400);
        assertThat(post(checkIn, Map.of("showingId", other.getId()), staff).getBody().path("errorCode").asText()).isEqualTo("WRONG_SHOWING");
        assertThat(tickets.findById(ticket.getId()).orElseThrow().getStatus()).isEqualTo(TicketStatus.VALID);
        assertThat(post(checkIn, Map.of("showingId", type.getShowing().getId(), "gate", "A1"), staff).getStatusCode().value()).isEqualTo(200);
        assertThat(post(checkIn, Map.of("showingId", type.getShowing().getId()), staff).getStatusCode().value()).isEqualTo(409);
    }

    @Test void effectiveStatusFilterMatchesReturnedStatusAndCountsBeforePagination() {
        var type = ticketType("VIP", 30);
        issued(type, 12);
        jdbc.update("update event_showings set status='CANCELLED' where id=?", type.getShowing().getId());
        var first = get("/api/tickets/my?status=CANCELLED&size=10&page=0", token).getBody().path("data");
        assertThat(first.path("content")).hasSize(10);
        assertThat(first.path("totalElements").asInt()).isEqualTo(12);
        assertThat(first.path("totalPages").asInt()).isEqualTo(2);
        first.path("content").forEach(ticket -> assertThat(ticket.path("status").asText()).isEqualTo("CANCELLED"));
        assertThat(get("/api/tickets/my?status=CANCELLED&size=10&page=1", token).getBody().path("data").path("content")).hasSize(2);
        assertThat(get("/api/tickets/my?status=VALID", token).getBody().path("data").path("totalElements").asInt()).isZero();
        var now = LocalDateTime.now(bookingClock);
        jdbc.update("update event_showings set status='OPEN',start_time=?,end_time=? where id=?", now.minusHours(2), now.minusHours(1), type.getShowing().getId());
        var expired = get("/api/tickets/my?status=EXPIRED", token).getBody().path("data");
        assertThat(expired.path("totalElements").asInt()).isEqualTo(12);
        expired.path("content").forEach(ticket -> assertThat(ticket.path("status").asText()).isEqualTo("EXPIRED"));
    }

    @Test void vietnamClockAndWireOffsetAreIndependentOfUtcHost() {
        var type = ticketType("VIP", 3);
        var ticket = issued(type, 1).getFirst();
        String staff = admin();
        var previous = TimeZone.getDefault();
        try {
            TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
            var now = LocalDateTime.now(bookingClock);
            jdbc.update("update event_showings set start_time=?,end_time=? where id=?", now.minusHours(1), now.plusHours(1), type.getShowing().getId());
            assertThat(get("/api/tickets/my?upcoming=true", token).getBody().path("data").path("content")).isEmpty();
            var response = post("/api/tickets/" + ticket.getTicketCode() + "/check-in", Map.of("showingId", type.getShowing().getId()), staff);
            assertThat(response.getStatusCode().value()).isEqualTo(200);
            var checkedAt = OffsetDateTime.parse(response.getBody().path("data").path("checkInAt").asText());
            assertThat(checkedAt.getOffset()).isEqualTo(ZoneOffset.ofHours(7));
            assertThat(Duration.between(checkedAt.toInstant(), Instant.now()).abs()).isLessThan(Duration.ofSeconds(10));
            assertThat(get("/api/tickets/" + ticket.getTicketCode(), token).getBody().path("data").path("eventTime").asText()).endsWith("+07:00");
        } finally { TimeZone.setDefault(previous); }
    }

    @Test void catalogPrioritizesUpcomingEventsAndExposesPagesBeyondOneHundred() {
        ticketType("VIP", 3);
        jdbc.update("""
                insert into events(category_id,title,slug,venue,start_time,end_time,status)
                select ?, 'Old event', 'old-'||g, 'HN', timestamp '2020-01-01', timestamp '2020-01-02','ENDED'
                from generate_series(1,101) g
                """, event.getCategory().getId());
        var first = get("/api/events?page=0&size=100", null).getBody().path("data");
        assertThat(first).hasSize(100);
        assertThat(first.get(0).path("id").asLong()).isEqualTo(event.getId());
        assertThat(get("/api/events?page=1&size=100", null).getBody().path("data")).hasSize(2);
        assertThat(get("/api/events?page=-1", null).getStatusCode().value()).isEqualTo(400);
        assertThat(get("/api/events?size=101", null).getStatusCode().value()).isEqualTo(400);
    }

    @Test void confirmationMailLoadsShowingAndAttachmentsOutsideRepositoryTransactions() throws Exception {
        var ticket = issued(ticketType("VIP", 3), 1).getFirst();
        long orderId = jdbc.queryForObject("select order_id from tickets where id=?", Long.class, ticket.getId());
        mail.sendOrderConfirmation(orderId, List.of(ticket.getId()));
        var captured = org.mockito.ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender).send(captured.capture());
        assertThat(captured.getValue().getAllRecipients()[0].toString()).isEqualTo(buyer.getEmail());
        assertThat(captured.getValue().getSubject()).contains("Xác nhận đặt vé");
        verify(pdf).getPdfBytes(ticket.getId());
    }

    @Test void freeConfirmationWorksDirectlyAndRepeatedRequestsDoNotIssueTwice() {
        var type = freeType(2);
        long id = hold(type, 2);
        var response = post(freePath(id), Map.of(), token);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody().path("data").path("paymentStatus").asText()).isEqualTo("SUCCEEDED");
        var order = orders.findById(id).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(order.getPaymentMethod()).isEqualTo("FREE");
        assertThat(order.getTotalAmount()).isZero();
        assertThat(order.getPaymentRef()).isNull();
        assertThat(order.getPaymentRequestRef()).isNull();
        assertThat(order.getPaidAt()).isNotNull();
        assertThat(tickets.findByOrderId(id)).hasSize(2);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(2);
        assertThat(types.findById(type.getId()).orElseThrow().getStatus()).isEqualTo(TicketTypeStatus.SOLD_OUT);
        assertThat(redisson.getBucket(ReservationStore.key(id)).isExists()).isFalse();
        assertThat(post(freePath(id), Map.of(), token).getStatusCode().value()).isEqualTo(200);
        assertThat(tickets.findByOrderId(id)).hasSize(2);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(2);
    }

    @Test void freeConfirmationChecksOwnerAndCannotConvertPaidOrdersIntoFreeOrders() {
        long id = hold(freeType(4), 1);
        assertThat(post(freePath(id), Map.of(), null).getStatusCode().value()).isEqualTo(401);
        String other = admin();
        assertThat(post(freePath(id), Map.of(), other).getStatusCode().value()).isEqualTo(403);
        long paid = hold(ticketType("PAID", 4), 1);
        assertThat(post(freePath(paid), Map.of(), token).getBody().path("errorCode").asText()).isEqualTo("NOT_FREE_ORDER");
        assertThat(tickets.count()).isZero();
    }

    @Test void expiredFreeOrderCannotConsumeAnotherBuyersHold() {
        var type = freeType(1);
        long old = hold(type, 1);
        jdbc.update("update orders set hold_expires_at=? where id=?", LocalDateTime.now(bookingClock).minusMinutes(1), old);
        long active = hold(type, 1);
        assertThat(post(freePath(old), Map.of(), token).getStatusCode().value()).isEqualTo(409);
        assertThat(orders.findById(active).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(tickets.count()).isZero();
    }

    @Test void freeOrderRollsBackStockAndTicketsWhenQrIssuanceFails() {
        var type = freeType(2);
        long id = hold(type, 2);
        doThrow(new IllegalStateException("test signing failure")).when(qr).sign(anyString(), anyLong());
        try {
            assertThat(post(freePath(id), Map.of(), token).getStatusCode().value()).isEqualTo(500);
            assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
            assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
            assertThat(tickets.count()).isZero();
            assertThat(redisson.getBucket(ReservationStore.key(id)).isExists()).isTrue();
        } finally { doCallRealMethod().when(qr).sign(anyString(), anyLong()); }
    }

    @Test void simultaneousFreeConfirmationsOnlyIssueOneSetOfTickets() throws Exception {
        var type = freeType(1);
        long id = hold(type, 1);
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            Callable<Integer> confirm = () -> { start.await(); return post(freePath(id), Map.of(), token).getStatusCode().value(); };
            var first = pool.submit(confirm);
            var second = pool.submit(confirm);
            start.countDown();
            assertThat(List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                    .allMatch(code -> code == 200 || code == 409).contains(200);
        }
        assertThat(post(freePath(id), Map.of(), token).getStatusCode().value()).isEqualTo(200);
        assertThat(tickets.findByOrderId(id)).hasSize(1);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(1);
    }

    @Autowired
    @org.springframework.beans.factory.annotation.Qualifier("ticketTaskExecutor")
    private org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor workers;

    @Test
    void ut055_paymentReturnsWhileDocumentsAreQueued() throws Exception {
        long id = hold(freeType(4), 2);
        var ready = new CountDownLatch(workers.getCorePoolSize());
        var release = new CountDownLatch(1);
        try {
            for (int i = 0; i < workers.getCorePoolSize(); i++) {
                workers.execute(() -> {
                    ready.countDown();
                    try {
                        release.await(20, TimeUnit.SECONDS);
                    } catch (InterruptedException ex) {
                        Thread.currentThread().interrupt();
                    }
                });
            }
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            assertThat(post(freePath(id), Map.of(), token).getStatusCode().value()).isEqualTo(200);
            assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.PAID);
            assertThat(tickets.findByOrderId(id)).hasSize(2);
            assertThat(workers.getThreadPoolExecutor().getQueue()).isNotEmpty();
            verifyNoInteractions(pdf, sender);
        } finally {
            release.countDown();
        }
        awaitTicketWorkers();
        for (var ticket : tickets.findByOrderId(id)) verify(pdf).generatePdf(ticket.getId());
        verify(sender).send(any(MimeMessage.class));
    }

    @Test
    void ut056_holdingDoesNotScheduleConfirmation() {
        long id = hold(ticketType("A", 4), 2);
        awaitTicketWorkers();
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(tickets.findByOrderId(id)).isEmpty();
        verifyNoInteractions(pdf, sender);
    }

    @Test
    void ut011_adminCanReadOrders() {
        hold(ticketType("A", 4), 1);
        var response = get("/api/admin/orders", admin());
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody().path("data").toString())
                .contains(orders.findAll().getFirst().getOrderCode());
    }

    @Test
    void ut025_anonymousHoldIsUnauthorized() {
        var tier = ticketType("A", 4);
        var response = post("/api/bookings/hold", Map.of("items", List.of(Map.of(
                "ticketTypeId", tier.getId(), "quantity", 1))), null);
        assertThat(response.getStatusCode().value()).isEqualTo(401);
        assertThat(orders.count()).isZero();
    }

    @Test
    void ut075_fractionalQuantityIsNotRounded() {
        var tier = ticketType("A", 4);
        var response = post("/api/bookings/hold", Map.of("items", List.of(Map.of(
                "ticketTypeId", tier.getId(), "quantity", 1.5))), token);
        assertThat(response.getStatusCode().value()).isEqualTo(400);
        assertThat(orders.count()).isZero();
    }

    @Test
    void ut106_lockedBuyerCannotReuseToken() {
        assertThat(get("/api/users/me", token).getStatusCode().value()).isEqualTo(200);
        buyer.setStatus(huce.fit.ezticket_backend.entity.enums.UserStatus.LOCKED);
        users.saveAndFlush(buyer);
        assertThat(get("/api/users/me", token).getStatusCode().value()).isEqualTo(401);
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"ticket.checkin", "ticket.verify"})
    void ut104And105_adminPermissionsAreReloadedForEachRequest(String permission) {
        var tier = ticketType("A", 4);
        var ticket = issued(tier, 1).getFirst();
        String staff = admin();
        var data = Map.of("showingId", tier.getShowing().getId(),
                "qrContent", ticket.getQrPayload() + "." + ticket.getQrSignature());
        String verifyPath = "/api/tickets/verify";
        assertThat(post(verifyPath, data, staff).getStatusCode().value()).isEqualTo(200);
        String path = permission.equals("ticket.verify") ? verifyPath
                : "/api/tickets/" + ticket.getTicketCode() + "/check-in";
        assertThat(jdbc.update("delete from role_permissions where role_code='ADMIN' and permission_code=?", permission))
                .isEqualTo(1);
        try {
            assertThat(post(path, data, staff).getStatusCode().value()).isEqualTo(403);
            assertThat(tickets.findById(ticket.getId()).orElseThrow().getStatus().name()).isEqualTo("VALID");
        } finally {
            jdbc.update("insert into role_permissions(role_code,permission_code) values ('ADMIN',?)", permission);
        }
    }
}
