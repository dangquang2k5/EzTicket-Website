package huce.fit.ezticket_backend;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Real HTTP/authorization, PostgreSQL aggregation, and an independently reopened XLSX file. */
class AdminReportsIntegrationTest extends DatabaseTestSupport {
    private static final String DASHBOARD = "/api/admin/reports/dashboard";
    private static final String ATTENDEES = "/api/admin/attendees";
    @Autowired Clock bookingClock;

    @Test
    void adminEndpointsNeverExposeRevenueOrAttendeeDataToGuestsOrRegularUsers() {
        for (String path : List.of(DASHBOARD, ATTENDEES, ATTENDEES + "/export", "/api/admin/dashboard", "/api/admin/stats")) {
            assertThat(get(path, null).getStatusCode().value()).as(path).isEqualTo(401);
            assertThat(get(path, token).getStatusCode().value()).as(path).isEqualTo(403);
        }
    }

    @Test
    void emptyDashboardHasRealZeroValuesAndEveryDayOfTheDefaultRange() {
        JsonNode data = dashboard("", adminToken());
        assertThat(data.path("dailyRevenue").size()).isEqualTo(30);
        assertThat(data.path("from").asText()).isEqualTo(today().minusDays(29).toString());
        assertThat(data.path("to").asText()).isEqualTo(today().toString());
        assertThat(java.time.OffsetDateTime.parse(data.path("generatedAt").asText()).getOffset()).isEqualTo(ZoneOffset.ofHours(7));
        for (String field : List.of("totalRevenue", "paidOrders", "issuedTickets", "checkedInTickets", "ticketsSold", "totalCapacity", "occupancyRate")) {
            assertThat(data.path("summary").path(field).decimalValue()).as(field).isZero();
        }
        assertThat(data.path("events").size()).isEqualTo(1);
        assertThat(data.path("eventOptions").get(0).path("showings").size()).isZero();
    }

    @Test
    void moneyUsesImmutableLinePricesAndDoesNotMultiplyOneOrderAcrossTiersOrTickets() {
        var first = ticketType("VIP", 10);
        var second = ticketType("Standard", 20);
        jdbc.update("update ticket_types set sold_quantity=2 where id=?", first.getId());
        jdbc.update("update ticket_types set sold_quantity=3 where id=?", second.getId());
        Order order = order(List.of(new Line(first, "100.25", 2), new Line(second, "50.10", 3)),
                OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().atTime(12, 0), true);
        jdbc.update("update tickets set status='USED',checked_in_at=? where id=(select min(id) from tickets where order_id=?)",
                LocalDateTime.now(bookingClock), order.getId());
        jdbc.update("update ticket_types set price=999999 where event_id=?", event.getId());

        JsonNode data = dashboard("?from=" + today() + "&to=" + today(), adminToken());
        JsonNode summary = data.path("summary");
        assertThat(summary.path("totalRevenue").decimalValue()).isEqualByComparingTo("350.80");
        assertThat(summary.path("paidOrders").asLong()).isEqualTo(1);
        assertThat(summary.path("issuedTickets").asLong()).isEqualTo(5);
        assertThat(summary.path("checkedInTickets").asLong()).isEqualTo(1);
        assertThat(summary.path("ticketsSold").asLong()).isEqualTo(5);
        assertThat(summary.path("totalCapacity").asLong()).isEqualTo(30);
        assertThat(summary.path("occupancyRate").decimalValue()).isEqualByComparingTo("16.67");
        assertThat(data.path("dailyRevenue").get(0).path("revenue").decimalValue()).isEqualByComparingTo("350.80");
        assertThat(data.path("dailyRevenue").get(0).path("tickets").asLong()).isEqualTo(5);
        assertThat(eventRow(data, event.getId()).path("paidOrders").asLong()).isEqualTo(1);
    }

    @Test
    void ut061_adminOrdersAreNewestFirstEvenWhenIdOrderDiffers() {
        var type = ticketType("A", 10);
        var later = order(type, "10", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().atTime(10, 0), true);
        var earlier = order(type, "10", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().atTime(9, 0), true);
        jdbc.update("update orders set created_at=? where id=?", today().atTime(10, 0), later.getId());
        jdbc.update("update orders set created_at=? where id=?", today().atTime(9, 0), earlier.getId());
        JsonNode data = get("/api/admin/orders", adminToken()).getBody().path("data");
        assertThat(data.get(0).path("id").asLong()).isEqualTo(later.getId());
        assertThat(data.get(1).path("id").asLong()).isEqualTo(earlier.getId());
    }

    @Test
    void onlyConfirmedPaidOrdersIncludingFreeCount() {
        var type = ticketType("VIP", 20);
        LocalDateTime paid = today().atTime(12, 0);
        order(type, "100.25", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, paid, true);
        order(type, "0", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, paid, true);
        var unconfirmed = order(type, "10.05", 1, OrderStatus.PAID, null, paid, true);
        order(type, "500", 1, OrderStatus.HOLDING, PaymentStatus.PENDING, paid, true);
        order(type, "500", 1, OrderStatus.CANCELLED, PaymentStatus.FAILED, paid, true);
        order(type, "500", 1, OrderStatus.EXPIRED, PaymentStatus.REVIEW_REQUIRED, paid, true);
        order(type, "500", 1, OrderStatus.PAID, PaymentStatus.FAILED, paid, true);
        JsonNode summary = dashboard("?from=" + today() + "&to=" + today(), adminToken()).path("summary");
        assertThat(summary.path("totalRevenue").decimalValue()).isEqualByComparingTo("100.25");
        JsonNode adminOrders = get("/api/admin/orders", adminToken()).getBody().path("data");
        assertThat(adminOrders).anySatisfy(row -> {
            assertThat(row.path("id").asLong()).isEqualTo(unconfirmed.getId());
            assertThat(row.path("paymentStatus").asText("")).isEmpty();
        });
        assertThat(adminOrders).filteredOn(row -> "PAID".equals(row.path("status").asText())
                && "SUCCEEDED".equals(row.path("paymentStatus").asText())).hasSize(2);
        assertThat(summary.path("paidOrders").asLong()).isEqualTo(2);
        assertThat(summary.path("issuedTickets").asLong()).isEqualTo(2);
        assertThat(summary.path("reviewRequiredOrders").asLong()).isEqualTo(1);
        assertThat(get(ATTENDEES, adminToken()).getBody().path("data").path("totalElements").asLong()).isEqualTo(2);
    }

    @Test
    void inclusiveVietnamDatesHaveExclusiveNextMidnightAndFillMissingDays() {
        var type = ticketType("VIP", 20);
        order(type, "10", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().atStartOfDay(), false);
        order(type, "20", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().atTime(23, 59, 59), false);
        order(type, "100", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().plusDays(1).atStartOfDay(), false);
        JsonNode data = dashboard("?from=" + today().minusDays(1) + "&to=" + today(), adminToken());
        assertThat(data.path("summary").path("totalRevenue").decimalValue()).isEqualByComparingTo("30");
        assertThat(data.path("dailyRevenue").size()).isEqualTo(2);
        assertThat(data.path("dailyRevenue").get(0).path("revenue").decimalValue()).isZero();
        assertThat(data.path("dailyRevenue").get(1).path("revenue").decimalValue()).isEqualByComparingTo("30");
        JsonNode untilYesterday = dashboard("?to=" + today().minusDays(1), adminToken());
        assertThat(untilYesterday.path("from").asText()).isEqualTo(today().minusDays(30).toString());
        assertThat(untilYesterday.path("dailyRevenue").size()).isEqualTo(30);
    }

    @Test
    void missingPaidDateDoesNotUseCreationDateForPeriodReports() {
        var type = ticketType("VIP", 2);
        var order = order(type, "15.25", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, null, true);
        jdbc.update("update orders set created_at=? where id=?", today().minusDays(1).atTime(10, 0), order.getId());
        JsonNode data = dashboard("?from=" + today().minusDays(1) + "&to=" + today().minusDays(1), adminToken());
        assertThat(data.path("summary").path("totalRevenue").decimalValue()).isZero();
        assertThat(data.path("summary").path("issuedTickets").asLong()).isZero();
    }

    @Test
    void eventAndShowingFiltersStayIsolatedAndCancelledShowingCapacityIsExcluded() {
        var first = ticketType("First", 10);
        var secondShowing = showings.save(EventShowing.builder().event(event).startTime(event.getStartTime().plusDays(2))
                .endTime(event.getEndTime().plusDays(2)).build());
        var second = types.save(TicketType.builder().event(event).showing(secondShowing).name("Other")
                .price(new BigDecimal("100")).totalQuantity(20).soldQuantity(4).build());
        var cancelledShowing = showings.save(EventShowing.builder().event(event).startTime(event.getStartTime().plusDays(3))
                .status(ShowingStatus.CANCELLED).build());
        types.save(TicketType.builder().event(event).showing(cancelledShowing).name("Cancelled")
                .price(BigDecimal.TEN).totalQuantity(100).soldQuantity(50).build());
        Event otherEvent = events.save(Event.builder().category(event.getCategory()).title("Another event").slug("other-event")
                .venue("Other venue").status(EventStatus.DRAFT).build());
        order(first, "10", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().atTime(12, 0), true);
        order(second, "20", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().atTime(12, 0), true);
        String admin = adminToken();
        JsonNode all = dashboard("?eventId=" + event.getId(), admin);
        assertThat(all.path("summary").path("totalCapacity").asLong()).isEqualTo(30);
        assertThat(all.path("summary").path("ticketsSold").asLong()).isEqualTo(4);
        assertThat(all.path("summary").path("totalRevenue").decimalValue()).isEqualByComparingTo("30");
        assertThat(all.path("eventOptions").size()).isEqualTo(2);
        JsonNode scoped = dashboard("?showingId=" + secondShowing.getId(), admin);
        assertThat(scoped.path("events").size()).isEqualTo(1);
        assertThat(scoped.path("summary").path("totalRevenue").decimalValue()).isEqualByComparingTo("20");
        assertThat(scoped.path("summary").path("totalCapacity").asLong()).isEqualTo(20);
        assertThat(scoped.path("summary").path("issuedTickets").asLong()).isEqualTo(1);
        assertThat(dashboard("?eventId=" + otherEvent.getId(), admin).path("summary").path("occupancyRate").decimalValue()).isZero();
    }

    @Test
    void catalogReadsDurableUnexpiredHoldsWithoutRedisCounters() {
        var type = ticketType("VIP", 10);
        var held = order(type, "100", 3, OrderStatus.HOLDING, null, null, false);
        jdbc.update("update orders set hold_expires_at=? where id=?", LocalDateTime.now(bookingClock).plusMinutes(5), held.getId());
        var expired = order(type, "100", 4, OrderStatus.HOLDING, null, null, false);
        jdbc.update("update orders set hold_expires_at=? where id=?", LocalDateTime.now(bookingClock).minusMinutes(1), expired.getId());
        JsonNode tier = dashboard("", adminToken()).path("eventOptions").get(0).path("showings").get(0).path("ticketTypes").get(0);
        assertThat(tier.path("heldQuantity").asLong()).isEqualTo(3);
        assertThat(tier.path("availableQuantity").asLong()).isEqualTo(7);
    }

    @Test
    void invalidFiltersReturnUsefulErrorsInsteadOfGeneratingLargeOrMisScopedReports() {
        var type = ticketType("VIP", 1);
        Event other = events.save(Event.builder().category(event.getCategory()).title("Other").slug("other")
                .venue("Venue").status(EventStatus.DRAFT).build());
        String admin = adminToken();
        for (String query : List.of("?eventId=-1", "?showingId=0", "?from=2026-10-10&to=2026-10-01",
                "?from=2024-01-01&to=2026-01-01", "?from=not-a-date", "?eventId=" + other.getId() + "&showingId=" + type.getShowing().getId())) {
            assertThat(get(DASHBOARD + query, admin).getStatusCode().value()).as(query).isEqualTo(400);
        }
        assertThat(get(DASHBOARD + "?eventId=999999", admin).getStatusCode().value()).isEqualTo(404);
        assertThat(get(DASHBOARD + "?showingId=999999", admin).getStatusCode().value()).isEqualTo(404);
        for (String query : List.of("?page=-1", "?size=0", "?size=101")) {
            assertThat(get(ATTENDEES + query, admin).getStatusCode().value()).isEqualTo(400);
        }
        assertThat(get(ATTENDEES + "/export?eventId=-1", admin).getStatusCode().value()).isEqualTo(400);
    }

    @Test
    void attendeePaginationAndExcelExportReturnEveryTicketBeyondBothPageAndBatchSizes() throws Exception {
        var type = ticketType("VIP", 1000);
        buyer.setFullName("Nguyễn Thị Ánh"); buyer.setPhone("0123456789"); users.save(buyer);
        event.setTitle("Đêm nhạc Việt Nam"); events.save(event);
        order(type, "123.45", 507, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().atTime(12, 0), true);
        jdbc.update("update tickets set holder_name=? where id=(select min(id) from tickets)", "=HYPERLINK(\"https://example.invalid\",\"text\")");
        String admin = adminToken();
        JsonNode first = get(ATTENDEES + "?size=100", admin).getBody().path("data");
        assertThat(first.path("content").size()).isEqualTo(100);
        assertThat(first.path("totalElements").asLong()).isEqualTo(507);
        assertThat(first.path("totalPages").asInt()).isEqualTo(6);
        assertThat(get(ATTENDEES + "?page=5&size=100", admin).getBody().path("data").path("content").size()).isEqualTo(7);
        assertThat(first.toString()).doesNotContain("qrPayload", "qrSignature", "DO-NOT-EXPORT");

        var response = export("", admin);
        assertThat(response.getHeaders().getContentType().toString()).isEqualTo("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        assertThat(response.getHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION)).contains("attachment", ".xlsx");
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(response.getBody()))) {
            var sheet = book.getSheetAt(0);
            assertThat(sheet.getRow(0).getCell(2).getStringCellValue()).isEqualTo("Người giữ vé");
            assertThat(sheet.getLastRowNum()).isEqualTo(507);
            assertThat(sheet.getRow(1).getCell(2).getCellType()).isEqualTo(CellType.STRING);
            assertThat(sheet.getRow(1).getCell(2).getStringCellValue()).startsWith("=HYPERLINK");
            assertThat(sheet.getRow(1).getCell(3).getStringCellValue()).isEqualTo("Nguyễn Thị Ánh");
            assertThat(sheet.getRow(1).getCell(5).getCellType()).isEqualTo(CellType.STRING);
            assertThat(sheet.getRow(1).getCell(5).getStringCellValue()).isEqualTo("0123456789");
            assertThat(sheet.getRow(1).getCell(6).getStringCellValue()).isEqualTo("Đêm nhạc Việt Nam");
            assertThat(sheet.getRow(1).getCell(10).getNumericCellValue()).isEqualTo(123.45);
            assertThat(DateUtil.isCellDateFormatted(sheet.getRow(1).getCell(7))).isTrue();
            assertThat(sheet.getPaneInformation().isFreezePane()).isTrue();
            assertThat(sheet.getCTWorksheet().getAutoFilter()).isNotNull();
            for (var row : sheet) for (var cell : row) {
                assertThat(cell.getCellType()).isNotEqualTo(CellType.FORMULA);
                if (cell.getCellType() == CellType.STRING) assertThat(cell.getStringCellValue()).doesNotContain("DO-NOT-EXPORT");
            }
        }
    }

    @Test
    void attendeeExportWithoutDatesIncludesOldPaymentsAndShowingFilterIsRespected() throws Exception {
        var first = ticketType("VIP", 10);
        var showing = showings.save(EventShowing.builder().event(event).startTime(event.getStartTime().plusDays(1)).build());
        var second = types.save(TicketType.builder().event(event).showing(showing).name("VIP").price(BigDecimal.TEN).totalQuantity(10).build());
        order(first, "10", 2, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().minusYears(1).atTime(12, 0), true);
        order(second, "20", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().atTime(12, 0), true);
        String admin = adminToken();
        assertThat(dashboard("", admin).path("summary").path("issuedTickets").asLong()).isEqualTo(1);
        try (var all = new XSSFWorkbook(new ByteArrayInputStream(export("", admin).getBody()));
             var filtered = new XSSFWorkbook(new ByteArrayInputStream(export("?showingId=" + showing.getId(), admin).getBody()))) {
            assertThat(all.getSheetAt(0).getLastRowNum()).isEqualTo(3);
            assertThat(filtered.getSheetAt(0).getLastRowNum()).isEqualTo(1);
            assertThat(filtered.getSheetAt(0).getRow(1).getCell(10).getNumericCellValue()).isEqualTo(20);
        }
    }

    @Test
    void emptyExportIsARealWorkbookWithHeadersAndLegacyStatsUseRealValues() throws Exception {
        String admin = adminToken();
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(export("", admin).getBody()))) {
            assertThat(book.getSheetAt(0).getLastRowNum()).isZero();
            assertThat(book.getSheetAt(0).getRow(0).getCell(1).getStringCellValue()).isEqualTo("Mã vé");
        }
        assertThat(get("/api/admin/dashboard", admin).getBody().path("status").asText()).isEqualTo("SUCCESS");
        assertThat(get("/api/admin/stats", admin).getBody().path("totalEvents").asInt()).isEqualTo(1);
    }

    private String adminToken() {
        buyer.setRole(UserRole.ADMIN); users.save(buyer);
        return jwt.generateAccessToken(buyer.getEmail(), "ADMIN");
    }
    private LocalDate today() { return LocalDate.now(bookingClock); }
    private JsonNode dashboard(String query, String admin) {
        var response = get(DASHBOARD + query, admin);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        return response.getBody().path("data");
    }
    private ResponseEntity<byte[]> export(String query, String admin) {
        var response = rest.exchange(ATTENDEES + "/export" + query, HttpMethod.GET, new HttpEntity<>(bearer(admin)), byte[].class);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody()).isNotEmpty();
        return response;
    }
    private JsonNode eventRow(JsonNode data, Long eventId) {
        for (JsonNode row : data.path("events")) if (row.path("eventId").asLong() == eventId) return row;
        throw new AssertionError("Event missing from report");
    }
    private record Line(TicketType type, String unitPrice, int quantity) { }
    private Order order(TicketType type, String price, int quantity, OrderStatus status, PaymentStatus payment,
                        LocalDateTime paidAt, boolean issue) {
        return order(List.of(new Line(type, price, quantity)), status, payment, paidAt, issue);
    }
    private Order order(List<Line> lines, OrderStatus status, PaymentStatus payment, LocalDateTime paidAt, boolean issue) {
        Order order = Order.builder().user(buyer).orderCode("REPORT-" + UUID.randomUUID()).status(status)
                .paymentStatus(payment).paidAt(paidAt).build();
        BigDecimal total = BigDecimal.ZERO;
        for (Line line : lines) {
            BigDecimal price = new BigDecimal(line.unitPrice()), subtotal = price.multiply(BigDecimal.valueOf(line.quantity()));
            order.getOrderItems().add(OrderItem.builder().order(order).ticketType(line.type()).quantity(line.quantity())
                    .unitPrice(price).subtotal(subtotal).build());
            total = total.add(subtotal);
        }
        order.setTotalAmount(total); orders.save(order);
        if (issue) {
            List<Object[]> rows = new ArrayList<>();
            for (OrderItem item : order.getOrderItems()) for (int i = 0; i < item.getQuantity(); i++) {
                rows.add(new Object[] {UUID.randomUUID().toString(), order.getId(), item.getId(), item.getTicketType().getId(),
                        buyer.getId(), item.getTicketType().getEvent().getId(), buyer.getFullName(), "DO-NOT-EXPORT-PAYLOAD", "DO-NOT-EXPORT-SIGNATURE"});
            }
            jdbc.batchUpdate("""
                    INSERT INTO tickets(ticket_code,order_id,order_item_id,ticket_type_id,user_id,event_id,holder_name,qr_payload,qr_signature,status)
                    VALUES(?,?,?,?,?,?,?,?,?,'VALID')
                    """, rows);
        }
        return order;
    }
    @Test
    void ut072_exportAllTicketsOnlyForSelectedShowing() throws Exception {
        var first = ticketType("VIP", 30);
        var showing = showings.save(EventShowing.builder().event(event).startTime(event.getStartTime().plusDays(1)).build());
        var second = types.save(TicketType.builder().event(event).showing(showing).name("VIP").price(BigDecimal.TEN).totalQuantity(10).build());
        var selected = order(first, "10", 21, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().atTime(12, 0), true);
        order(second, "20", 1, OrderStatus.PAID, PaymentStatus.SUCCEEDED, today().atTime(12, 0), true);
        var expected = jdbc.queryForList("select ticket_code from tickets where order_id=?", String.class, selected.getId());
        String admin = adminToken();
        String query = "?showingId=" + first.getShowing().getId();
        var page = get(ATTENDEES + query + "&page=0&size=20", admin).getBody().path("data");
        assertThat(page.path("content").size()).isEqualTo(20);
        assertThat(page.path("totalElements").asInt()).isEqualTo(21);
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(export(query, admin).getBody()))) {
            var sheet = book.getSheetAt(0);
            assertThat(sheet.getLastRowNum()).isEqualTo(21);
            List<String> codes = new ArrayList<>();
            for (var row : sheet) {
                if (row.getRowNum() > 0) codes.add(row.getCell(1).getStringCellValue());
                for (var cell : row) assertThat(cell.toString()).doesNotContain("DO-NOT-EXPORT", "qrSignature");
            }
            assertThat(codes).doesNotHaveDuplicates().containsExactlyInAnyOrderElementsOf(expected);
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"ticket.read.all", "order.read.all"})
    void attendeeExportRequiresBothPermissionsEvenForAdmin(String permission) {
        String admin = adminToken();
        assertThat(get(ATTENDEES, admin).getStatusCode().value()).isEqualTo(200);
        assertThat(jdbc.update("delete from role_permissions where role_code='ADMIN' and permission_code=?", permission)).isOne();
        try {
            assertThat(get(ATTENDEES, admin).getStatusCode().value()).isEqualTo(403);
            assertThat(get(ATTENDEES + "/export", admin).getStatusCode().value()).isEqualTo(403);
        } finally {
            jdbc.update("insert into role_permissions(role_code,permission_code) values ('ADMIN',?)", permission);
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"dashboard.read", "event.read.all", "showing.read.all"})
    void dashboardChecksEveryPermissionOnTheSameSession(String permission) {
        String admin = adminToken();
        assertThat(get(DASHBOARD, admin).getStatusCode().value()).isEqualTo(200);
        assertThat(jdbc.update("delete from role_permissions where role_code='ADMIN' and permission_code=?", permission)).isOne();
        try {
            assertThat(get(DASHBOARD, admin).getStatusCode().value()).isEqualTo(403);
        } finally {
            jdbc.update("insert into role_permissions(role_code,permission_code) values ('ADMIN',?)", permission);
        }
        assertThat(get(DASHBOARD, admin).getStatusCode().value()).isEqualTo(200);
    }
}
