package huce.fit.ezticket_backend.booking;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.support.IntegrationTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.TestPropertySource;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * SCRUM-35 - TC nhóm A: chống overbooking khi nhiều người mua cùng lúc.
 *
 * <p>Mỗi test dùng HTTP thật (JWT + Security + Controller + Service + Postgres + Redis)
 * để bảo đảm kiểm chứng đúng luồng người dùng, không chỉ gọi service.
 */
@DisplayName("SCRUM-35 - Tranh mua dong thoi (chong overbooking)")
// Let requests take turns acquiring the inventory lock so the tests reach the stock checks.
@TestPropertySource(properties = "app.booking.lock-wait-seconds=10")
class ConcurrentBookingTest extends IntegrationTestSupport {

    private Map<String, Object> holdBody(Long ticketTypeId, int quantity) {
        return Map.of("items", List.of(Map.of(
                "ticketTypeId", ticketTypeId,
                "quantity", quantity)));
    }

    @Test
    @DisplayName("TC-A01: 30 nguoi cung mua ve cuoi cung -> dung 1 nguoi giu duoc cho")
    void chiMotNguoiGiuDuocVeCuoiCung() {
        Event event = newEvent("last-ticket-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 1, 4);

        int buyers = 30;
        List<String> tokens = new ArrayList<>();
        for (int i = 0; i < buyers; i++) {
            User user = newUser("buyer" + i + "-" + uniqueSuffix() + "@ezticket.test");
            tokens.add(tokenFor(user.getEmail()));
        }

        List<Callable<ResponseEntity<String>>> tasks = tokens.stream()
                .map(token -> (Callable<ResponseEntity<String>>) () ->
                        postJson("/api/bookings/hold", holdBody(type.getId(), 1), token))
                .toList();

        List<ResponseEntity<String>> responses = runConcurrently(tasks);

        long created = responses.stream().filter(r -> r.getStatusCode().value() == 201).count();
        long conflict = responses.stream().filter(r -> r.getStatusCode().value() == 409).count();

        assertEquals(1, created, "Chi dung 1 nguoi duoc giu ve cuoi cung");
        assertEquals(buyers - 1, conflict, "Nhung nguoi con lai phai bi tu choi 409");
        responses.stream()
                .filter(r -> r.getStatusCode().value() == 409)
                .forEach(r -> assertEquals("TICKET_SOLD_OUT", errorCode(r),
                        "Ma loi phai la TICKET_SOLD_OUT theo API Spec 8.1 (409)"));

        assertEquals(0L, availableQuantity(type.getId()), "Ton kha dung phai ve 0");
        assertEquals(0L, soldQuantity(type.getId()), "Giu cho KHONG duoc tru sold_quantity");
        Long orders = jdbc.queryForObject("SELECT count(*) FROM orders", Long.class);
        assertEquals(1L, orders, "Chi duoc tao dung 1 don HOLDING");
    }

    @Test
    @DisplayName("TC-A02: 30 nguoi mua 5 ve -> dung 5 nguoi thanh cong, khong am kho")
    void soNguoiMuaLonHonSoVe() {
        Event event = newEvent("n-greater-k-" + uniqueSuffix());
        TicketType type = newTicketType(event, "Standard", 5, 4);

        int buyers = 30;
        List<String> tokens = new ArrayList<>();
        for (int i = 0; i < buyers; i++) {
            User user = newUser("bulk" + i + "-" + uniqueSuffix() + "@ezticket.test");
            tokens.add(tokenFor(user.getEmail()));
        }

        List<Callable<ResponseEntity<String>>> tasks = tokens.stream()
                .map(token -> (Callable<ResponseEntity<String>>) () ->
                        postJson("/api/bookings/hold", holdBody(type.getId(), 1), token))
                .toList();

        List<ResponseEntity<String>> responses = runConcurrently(tasks);

        long created = responses.stream().filter(r -> r.getStatusCode().value() == 201).count();
        assertEquals(5, created, "Dung bang so ve con lai duoc giu");
        assertEquals(0L, availableQuantity(type.getId()), "Kho kha dung phai bang 0");
        assertEquals(0L, soldQuantity(type.getId()), "sold_quantity khong duoc am va chua tang khi chua tra tien");

        // Bat bien DB: sold_quantity luon trong [0, total_quantity]
        Integer violating = jdbc.queryForObject(
                "SELECT count(*) FROM ticket_types WHERE sold_quantity < 0 OR sold_quantity > total_quantity",
                Integer.class);
        assertEquals(0, violating, "Khong duoc co hang ve vi pham rang buoc ton kho");
    }

    @Test
    @DisplayName("TC-A03: mot nguoi bam dat 2 lan dong thoi -> chi 1 don duoc tao")
    void doubleSubmitCuaCungNguoiDung() {
        Event event = newEvent("double-submit-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 1, 4);
        User user = newUser("double-" + uniqueSuffix() + "@ezticket.test");
        String token = tokenFor(user.getEmail());

        List<Callable<ResponseEntity<String>>> tasks = List.of(
                () -> postJson("/api/bookings/hold", holdBody(type.getId(), 1), token),
                () -> postJson("/api/bookings/hold", holdBody(type.getId(), 1), token));

        List<ResponseEntity<String>> responses = runConcurrently(tasks);

        long created = responses.stream().filter(r -> r.getStatusCode().value() == 201).count();
        assertEquals(1, created, "Chi 1 trong 2 request duoc tao don");
        assertEquals(0L, availableQuantity(type.getId()), "Khong duoc giu qua 1 ve");

        Long orders = jdbc.queryForObject(
                "SELECT count(*) FROM orders WHERE user_id = ?", Long.class, user.getId());
        assertEquals(1L, orders, "Khong duoc sinh 2 don cho cung 1 lan bam");
    }

    @Test
    @DisplayName("TC-A04: 5 don cung thanh toan dong thoi -> du 5 ve, sold = 5, khong vuot kho")
    void thanhToanDongThoiKhongVuotKho() {
        Event event = newEvent("parallel-pay-" + uniqueSuffix());
        TicketType type = newTicketType(event, "Standard", 5, 4);

        List<String> tokens = new ArrayList<>();
        List<Long> orderIds = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            User user = newUser("payer" + i + "-" + uniqueSuffix() + "@ezticket.test");
            String token = tokenFor(user.getEmail());
            ResponseEntity<String> hold = postJson(
                    "/api/bookings/hold", holdBody(type.getId(), 1), token);
            assertEquals(201, hold.getStatusCode().value(), "Giu cho phai thanh cong");
            tokens.add(token);
            orderIds.add(readBody(hold).get("data").get("orderId").asLong());
        }

        List<Callable<ResponseEntity<String>>> tasks = new ArrayList<>();
        for (int i = 0; i < orderIds.size(); i++) {
            String token = tokens.get(i);
            Long orderId = orderIds.get(i);
            tasks.add(() -> postJson("/api/orders/" + orderId + "/payment",
                    Map.of("paymentMethod", "VN_PAY_SANDBOX"), token));
        }

        List<ResponseEntity<String>> responses = runConcurrently(tasks);
        long paid = responses.stream().filter(r -> r.getStatusCode().value() == 200).count();

        assertEquals(5, paid, "Ca 5 don du 5 ve phai thanh toan duoc");
        assertEquals(5L, soldQuantity(type.getId()), "sold_quantity phai bang 5");
        assertEquals(0L, availableQuantity(type.getId()), "Kho kha dung phai bang 0");
    }

    @Test
    @DisplayName("TC-A05: bam thanh toan 1 don 10 lan dong thoi -> chi 1 lan tru kho")
    void doublePaymentCungMotDon() {
        Event event = newEvent("double-pay-" + uniqueSuffix());
        TicketType type = newTicketType(event, "VIP", 1, 4);
        User user = newUser("payonce-" + uniqueSuffix() + "@ezticket.test");
        String token = tokenFor(user.getEmail());

        ResponseEntity<String> hold = postJson(
                "/api/bookings/hold", holdBody(type.getId(), 1), token);
        assertEquals(201, hold.getStatusCode().value());
        long orderId = readBody(hold).get("data").get("orderId").asLong();

        List<Callable<ResponseEntity<String>>> tasks = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            tasks.add(() -> postJson("/api/orders/" + orderId + "/payment",
                    Map.of("paymentMethod", "VN_PAY_SANDBOX"), token));
        }
        List<ResponseEntity<String>> responses = runConcurrently(tasks);

        long ok = responses.stream().filter(r -> r.getStatusCode().value() == 200).count();
        assertEquals(1, ok, "Chi 1 request thanh toan duoc chap nhan");

        responses.stream()
                .filter(r -> r.getStatusCode().value() != 200)
                .forEach(r -> {
                    int status = r.getStatusCode().value();
                    assertTrue(status == 400 || status == 409,
                            "Request trung lap phai bi tu choi 400/409, thuc te=" + status);
                    JsonNode body = readBody(r);
                    assertNotNull(body.get("errorCode"), "Phai co errorCode");
                });

        assertEquals(1L, soldQuantity(type.getId()), "Khong duoc tru kho qua 1 ve");
        Long paidOrders = jdbc.queryForObject(
                "SELECT count(*) FROM orders WHERE status = 'PAID'", Long.class);
        assertEquals(1L, paidOrders);
    }
}
