package huce.fit.ezticket_backend.booking;

import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.service.booking.OrderExpiryService;
import huce.fit.ezticket_backend.support.IntegrationTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * SCRUM-35 - TC nhóm B: hoan kho khi huy don va khi het han giu cho.
 */
@DisplayName("SCRUM-35 - Huy don / het han giai phong ton kho")
class OrderLifecycleTest extends IntegrationTestSupport {

    @Autowired
    private OrderExpiryService orderExpiryService;

    private Map<String, Object> holdBody(Long ticketTypeId, int quantity) {
        return Map.of("items", List.of(Map.of(
                "ticketTypeId", ticketTypeId,
                "quantity", quantity)));
    }

    private ResponseEntity<String> hold(String token, Long ticketTypeId, int quantity) {
        return postJson("/api/bookings/hold", holdBody(ticketTypeId, quantity), token);
    }

    @Test
    @DisplayName("TC-B01: huy don HOLDING phai hoan kho cho nguoi khac mua")
    void huyDonHoanKho() {
        Event event = newEvent("cancel-release-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 1, 4);

        User first = newUser("cancel1-" + uniqueSuffix() + "@ezticket.test");
        User second = newUser("cancel2-" + uniqueSuffix() + "@ezticket.test");

        ResponseEntity<String> hold = hold(tokenFor(first.getEmail()), type.getId(), 1);
        assertEquals(201, hold.getStatusCode().value());
        long orderId = readBody(hold).get("data").get("orderId").asLong();
        assertEquals(0L, availableQuantity(type.getId()), "Ve cuoi cung da bi giu");

        ResponseEntity<String> cancel = postJson(
                "/api/orders/" + orderId + "/cancel",
                Map.of("reason", "Doi y"), tokenFor(first.getEmail()));
        assertEquals(200, cancel.getStatusCode().value());
        assertEquals("CANCELLED",
                readBody(cancel).get("data").get("status").asText());

        assertEquals(1L, availableQuantity(type.getId()), "Kho phai duoc hoan sau khi huy");
        assertEquals(0L, soldQuantity(type.getId()), "Huy don giu cho khong duoc tru sold_quantity");

        ResponseEntity<String> otherBuyer = hold(tokenFor(second.getEmail()), type.getId(), 1);
        assertEquals(201, otherBuyer.getStatusCode().value(),
                "Nguoi khac phai mua duoc ve vua duoc hoan");
    }

    @Test
    @DisplayName("TC-B02: don HOLDING qua han phai chuyen EXPIRED va hoan kho")
    void donQuaHanHoanKho() {
        Event event = newEvent("expire-release-" + uniqueSuffix());
        TicketType type = newTicketType(event, "Standard", 1, 4);
        User user = newUser("expire-" + uniqueSuffix() + "@ezticket.test");
        User other = newUser("expire-other-" + uniqueSuffix() + "@ezticket.test");

        ResponseEntity<String> hold = hold(tokenFor(user.getEmail()), type.getId(), 1);
        assertEquals(201, hold.getStatusCode().value());
        long orderId = readBody(hold).get("data").get("orderId").asLong();
        assertEquals(0L, availableQuantity(type.getId()));

        // Mo phong dong ho troi qua han giu cho (BR-02).
        jdbc.update("UPDATE orders SET hold_expires_at = ? WHERE id = ?",
                LocalDateTime.now(bookingClock).minusMinutes(1), orderId);

        int expired = orderExpiryService.expireOverdue(LocalDateTime.now(bookingClock));
        assertEquals(1, expired, "Job phai het han dung 1 don");

        String status = jdbc.queryForObject(
                "SELECT status FROM orders WHERE id = ?", String.class, orderId);
        assertEquals("EXPIRED", status);
        assertEquals(1L, availableQuantity(type.getId()), "Kho phai duoc hoan khi don het han");

        ResponseEntity<String> otherBuyer = hold(tokenFor(other.getEmail()), type.getId(), 1);
        assertEquals(201, otherBuyer.getStatusCode().value(),
                "Nguoi khac phai mua duoc ve vua het han");
    }

    @Test
    @DisplayName("TC-B03: thanh toan don da qua han -> 400 HOLD_EXPIRED")
    void thanhToanDonQuaHan() {
        Event event = newEvent("pay-expired-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 2, 4);
        User user = newUser("payexp-" + uniqueSuffix() + "@ezticket.test");
        String token = tokenFor(user.getEmail());

        ResponseEntity<String> hold = hold(token, type.getId(), 1);
        assertEquals(201, hold.getStatusCode().value());
        long orderId = readBody(hold).get("data").get("orderId").asLong();

        jdbc.update("UPDATE orders SET hold_expires_at = ? WHERE id = ?",
                LocalDateTime.now(bookingClock).minusSeconds(1), orderId);

        ResponseEntity<String> pay = postJson("/api/orders/" + orderId + "/payment",
                Map.of("paymentMethod", "VN_PAY_SANDBOX"), token);

        assertEquals(400, pay.getStatusCode().value());
        assertEquals("HOLD_EXPIRED", errorCode(pay));
        assertEquals(0L, soldQuantity(type.getId()), "Don het han khong duoc tru kho");

        // Giu cho chi duoc giai phong boi job het han (BR-02), khong phai boi request thanh toan.
        // Don qua han hold_expires_at <= now khong con chiem kho kha dung trong PostgreSQL,
        // nhung trang thai van la HOLDING cho den khi job OrderExpiryService quet sang EXPIRED.
        assertEquals("HOLDING", jdbc.queryForObject("SELECT status FROM orders WHERE id = ?", String.class, orderId));
        orderExpiryService.expireOverdue(LocalDateTime.now(bookingClock));
        assertEquals("EXPIRED", jdbc.queryForObject("SELECT status FROM orders WHERE id = ?", String.class, orderId));
        assertEquals(2L, availableQuantity(type.getId()),
                "Sau khi job quet, ca ve dang giu phai duoc tra lai");
    }

    @Test
    @DisplayName("TC-B04: huy don da PAID bi tu choi 400 INVALID_ORDER_STATUS")
    void khongHuyDuocDonDaThanhToan() {
        Event event = newEvent("cancel-paid-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 2, 4);
        User user = newUser("cancelpaid-" + uniqueSuffix() + "@ezticket.test");
        String token = tokenFor(user.getEmail());

        ResponseEntity<String> hold = hold(token, type.getId(), 1);
        long orderId = readBody(hold).get("data").get("orderId").asLong();

        ResponseEntity<String> pay = postJson("/api/orders/" + orderId + "/payment",
                Map.of("paymentMethod", "VN_PAY_SANDBOX"), token);
        assertEquals(200, pay.getStatusCode().value());

        ResponseEntity<String> cancel = postJson(
                "/api/orders/" + orderId + "/cancel", Map.of("reason", "thu huy"), token);

        assertEquals(400, cancel.getStatusCode().value());
        assertEquals("INVALID_ORDER_STATUS", errorCode(cancel));

        String status = jdbc.queryForObject(
                "SELECT status FROM orders WHERE id = ?", String.class, orderId);
        assertEquals("PAID", status, "Don PAID khong duoc doi trang thai");
    }

    @Test
    @DisplayName("TC-B05: nguoi dung khac khong duoc xem / huy don khong phai cua minh")
    void chanTruyCapDonNguoiKhac() {
        Event event = newEvent("owner-only-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 5, 4);
        User owner = newUser("owner-" + uniqueSuffix() + "@ezticket.test");
        User stranger = newUser("stranger-" + uniqueSuffix() + "@ezticket.test");

        ResponseEntity<String> hold = hold(tokenFor(owner.getEmail()), type.getId(), 1);
        long orderId = readBody(hold).get("data").get("orderId").asLong();

        ResponseEntity<String> detail = getForString("/api/orders/" + orderId,
                tokenFor(stranger.getEmail()));
        assertEquals(403, detail.getStatusCode().value());
        assertEquals("FORBIDDEN", errorCode(detail));

        ResponseEntity<String> cancel = postJson("/api/orders/" + orderId + "/cancel",
                Map.of("reason", "khong phai cua toi"), tokenFor(stranger.getEmail()));
        assertEquals(403, cancel.getStatusCode().value());

        String status = jdbc.queryForObject(
                "SELECT status FROM orders WHERE id = ?", String.class, orderId);
        assertEquals("HOLDING", status, "Don cua nguoi khac khong duoc bi huy");
        assertTrue(availableQuantity(type.getId()) < 5);
    }

    @Test
    @DisplayName("TC-B06: ADMIN xem duoc don cua nguoi dung khac")
    void adminXemDuocMoiDon() {
        Event event = newEvent("admin-view-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 5, 4);
        User owner = newUser("adowner-" + uniqueSuffix() + "@ezticket.test");
        User admin = newAdmin("admin-" + uniqueSuffix() + "@ezticket.test");

        ResponseEntity<String> hold = hold(tokenFor(owner.getEmail()), type.getId(), 1);
        long orderId = readBody(hold).get("data").get("orderId").asLong();

        ResponseEntity<String> detail = getForString("/api/orders/" + orderId,
                adminTokenFor(admin.getEmail()));
        assertEquals(200, detail.getStatusCode().value());
        assertEquals(orderId, readBody(detail).get("data").get("id").asLong());
    }
}
