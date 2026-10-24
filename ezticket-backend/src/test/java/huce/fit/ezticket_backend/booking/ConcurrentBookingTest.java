package huce.fit.ezticket_backend.booking;

import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import huce.fit.ezticket_backend.support.Scrum35TestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;

import static org.junit.jupiter.api.Assertions.*;

/** Real HTTP, JWT, PostgreSQL and Redis; payment callbacks are independently signed. */
@DisplayName("SCRUM-35 - Tranh mua dong thoi (chong overbooking)")
class ConcurrentBookingTest extends Scrum35TestSupport {
    private Map<String, Object> holdBody(Long ticketTypeId, int quantity) {
        return Map.of("items", List.of(Map.of("ticketTypeId", ticketTypeId, "quantity", quantity)));
    }

    private void assertConflict(ResponseEntity<String> response) {
        assertEquals(409, response.getStatusCode().value(), response.getBody());
        assertTrue(List.of("TICKET_BUSY", "TICKET_SOLD_OUT").contains(errorCode(response)),
                "Fail-fast lock contention and exhausted stock are distinct valid conflicts");
    }

    @Test
    @DisplayName("TC-A01: 30 nguoi cung mua ve cuoi cung -> dung 1 nguoi giu duoc cho")
    void chiMotNguoiGiuDuocVeCuoiCung() {
        Event event = newEvent("last-ticket-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 1, 4);
        List<Callable<ResponseEntity<String>>> tasks = new ArrayList<>();
        for (int i = 0; i < 30; i++) {
            User user = newUser("buyer" + i + "-" + uniqueSuffix() + "@ezticket.test");
            String token = tokenFor(user.getEmail());
            tasks.add(() -> postJson("/api/v1/bookings/hold", holdBody(type.getId(), 1), token));
        }

        var responses = runConcurrently(tasks);
        assertEquals(1, responses.stream().filter(r -> r.getStatusCode().value() == 201).count());
        responses.stream().filter(r -> r.getStatusCode().value() != 201).forEach(this::assertConflict);
        assertEquals(0L, availableQuantity(type.getId()));
        assertEquals(0L, soldQuantity(type.getId()));
        assertEquals(1L, jdbc.queryForObject("SELECT count(*) FROM orders", Long.class));
    }

    @Test
    @DisplayName("TC-A02: 30 nguoi mua 5 ve, retry chi khi busy -> dung 5 don, khong vuot kho")
    void soNguoiMuaLonHonSoVe() {
        Event event = newEvent("n-greater-k-" + uniqueSuffix());
        TicketType type = newTicketType(event, "Standard", 5, 4);
        List<Callable<ResponseEntity<String>>> tasks = new ArrayList<>();
        for (int i = 0; i < 30; i++) {
            User user = newUser("bulk" + i + "-" + uniqueSuffix() + "@ezticket.test");
            String token = tokenFor(user.getEmail());
            tasks.add(() -> holdUntilSettled(type.getId(), token));
        }

        var responses = runConcurrently(tasks);
        assertEquals(5, responses.stream().filter(r -> r.getStatusCode().value() == 201).count());
        responses.stream().filter(r -> r.getStatusCode().value() != 201).forEach(response -> {
            assertEquals(409, response.getStatusCode().value(), response.getBody());
            assertEquals("TICKET_SOLD_OUT", errorCode(response));
        });
        assertEquals(0L, availableQuantity(type.getId()));
        assertEquals(0L, soldQuantity(type.getId()));
        assertEquals(5L, jdbc.queryForObject("SELECT sum(quantity) FROM order_items", Long.class));
        assertEquals(0, jdbc.queryForObject("""
                SELECT count(*) FROM ticket_types
                WHERE sold_quantity < 0 OR sold_quantity > total_quantity
                """, Integer.class));
    }

    @Test
    @DisplayName("TC-A03: mot nguoi bam dat 2 lan dong thoi -> chi 1 don cho ve cuoi")
    void doubleSubmitCuaCungNguoiDung() {
        Event event = newEvent("double-submit-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 1, 4);
        User user = newUser("double-" + uniqueSuffix() + "@ezticket.test");
        String token = tokenFor(user.getEmail());
        List<Callable<ResponseEntity<String>>> tasks = List.of(
                () -> postJson("/api/v1/bookings/hold", holdBody(type.getId(), 1), token),
                () -> postJson("/api/v1/bookings/hold", holdBody(type.getId(), 1), token));

        var responses = runConcurrently(tasks);
        assertEquals(1, responses.stream().filter(r -> r.getStatusCode().value() == 201).count());
        responses.stream().filter(r -> r.getStatusCode().value() != 201).forEach(this::assertConflict);
        assertEquals(0L, availableQuantity(type.getId()));
        assertEquals(1L, jdbc.queryForObject(
                "SELECT count(*) FROM orders WHERE user_id = ?", Long.class, user.getId()));
    }

    @Test
    @DisplayName("TC-A04: 5 IPN thanh toan dong thoi -> sold = 5 va sinh du 5 ve")
    void thanhToanDongThoiKhongVuotKho() {
        Event event = newEvent("parallel-pay-" + uniqueSuffix());
        TicketType type = newTicketType(event, "Standard", 5, 4);
        List<Long> orderIds = new ArrayList<>();
        List<Callable<String>> tasks = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            User user = newUser("payer" + i + "-" + uniqueSuffix() + "@ezticket.test");
            String token = tokenFor(user.getEmail());
            var held = postJson("/api/v1/bookings/hold", holdBody(type.getId(), 1), token);
            assertEquals(201, held.getStatusCode().value(), held.getBody());
            Long orderId = readBody(held).path("data").path("orderId").asLong();
            checkoutAs(orderId, token);
            orderIds.add(orderId);
            var callback = success(orderId);
            tasks.add(() -> deliverNotification(callback));
        }

        var codes = runConcurrently(tasks);
        assertEquals(5, codes.stream().filter("00"::equals).count(), "Each distinct payment must be applied");
        assertEquals(5L, soldQuantity(type.getId()));
        assertEquals(0L, availableQuantity(type.getId()));
        for (Long orderId : orderIds) {
            assertEquals(PaymentStatus.SUCCEEDED, orders.findById(orderId).orElseThrow().getPaymentStatus());
            assertEquals(1, tickets.findByOrderId(orderId).size(), "Tickets must exist when the IPN commits");
        }
    }

    @Test
    @DisplayName("TC-A05: gui lai 1 IPN 10 lan dong thoi -> chi tru kho va phat hanh 1 lan")
    void doublePaymentCungMotDon() {
        Event event = newEvent("double-pay-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 1, 4);
        User user = newUser("payonce-" + uniqueSuffix() + "@ezticket.test");
        String token = tokenFor(user.getEmail());
        var held = postJson("/api/v1/bookings/hold", holdBody(type.getId(), 1), token);
        assertEquals(201, held.getStatusCode().value(), held.getBody());
        Long orderId = readBody(held).path("data").path("orderId").asLong();
        checkoutAs(orderId, token);
        var callback = success(orderId);
        List<Callable<String>> tasks = new ArrayList<>();
        for (int i = 0; i < 10; i++) tasks.add(() -> deliverNotification(callback));

        var codes = runConcurrently(tasks);
        assertEquals(1, codes.stream().filter("00"::equals).count(), "Only one callback applies the sale");
        assertEquals(9, codes.stream().filter("02"::equals).count(), "Replays must be acknowledged as duplicates");
        assertEquals(1L, soldQuantity(type.getId()));
        assertEquals(1, tickets.findByOrderId(orderId).size());
        assertEquals(1L, jdbc.queryForObject("SELECT count(*) FROM orders WHERE status = 'PAID'", Long.class));
        assertEquals("02", responseCode(notify(callback)));
    }
}
