package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.enums.UserRole;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.TicketStatus;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.OrderItem;
import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.service.TicketsService;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import static org.assertj.core.api.Assertions.assertThat;

class RolePermissionsIntegrationTest extends DatabaseTestSupport {
    @Autowired TicketsService issuance;

    private org.springframework.http.ResponseEntity<JsonNode> put(String path, Map<String, String> changes, String admin) {
        return rest.exchange(path, HttpMethod.PUT, new HttpEntity<>(changes, bearer(admin)), JsonNode.class);
    }

    @Test
    void publishDraft_requiresFutureScheduleAndTier() {
        String admin = adminTokenFor(newAdmin("publisher@example.test").getEmail());
        String path = "/api/admin/events/" + event.getId();
        jdbc.update("update events set status='DRAFT' where id=?", event.getId());
        var missing = put(path, Map.of("status", "OPEN", "startTime", "2099-01-10T19:00:00"), admin);
        assertThat(missing.getBody().path("errorCode").asText()).isEqualTo("TIER_REQUIRED");
        assertThat(events.findById(event.getId()).orElseThrow().getStatus().name()).isEqualTo("DRAFT");
        ticketType("VIP", 5);
        var past = put(path, Map.of("status", "OPEN", "startTime", "2020-01-10T19:00:00",
                "endTime", "2020-01-10T22:00:00"), admin);
        assertThat(past.getBody().path("errorCode").asText()).isEqualTo("INVALID_START_TIME");
        assertThat(put(path, Map.of("status", "OPEN"), admin).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void scheduleEditingRequiresThePermissionForTheActualWrite() {
        String admin = adminTokenFor(newAdmin("scheduler@example.test").getEmail());
        String endpoint = "/api/admin/events";
        var tier = ticketType("VIP", 5);
        String existing = endpoint + "/" + event.getId();
        var draft = post(endpoint, Map.of("title", "Unscheduled", "organizerName", "Organizer",
                "categoryId", event.getCategory().getId(), "status", "DRAFT"), admin);
        assertThat(draft.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long draftId = draft.getBody().path("data").path("id").asLong();
        var times = Map.of("startTime", "2099-05-01T19:00:00", "endTime", "2099-05-01T21:00:00");
        jdbc.update("delete from role_permissions where role_code='ADMIN' and permission_code='showing.create'");
        try {
            assertThat(put(existing, times, admin).getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(showings.findById(tier.getShowing().getId()).orElseThrow().getStartTime())
                    .isEqualTo(java.time.LocalDateTime.parse(times.get("startTime")));
            assertThat(put(endpoint + "/" + draftId, times, admin).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(showings.findByEventIdOrderByStartTimeAscIdAsc(draftId)).isEmpty();
        } finally {
            jdbc.update("insert into role_permissions values ('ADMIN','showing.create')");
        }
        jdbc.update("delete from role_permissions where role_code='ADMIN' and permission_code='showing.update'");
        try {
            assertThat(put(endpoint + "/" + draftId, times, admin).getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(showings.findByEventIdOrderByStartTimeAscIdAsc(draftId)).hasSize(1);
            assertThat(put(existing, Map.of("endTime", "2099-05-02T20:00:00"), admin).getStatusCode())
                    .isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(showings.findById(tier.getShowing().getId()).orElseThrow().getEndTime())
                    .isEqualTo(java.time.LocalDateTime.parse(times.get("endTime")));
        } finally {
            jdbc.update("insert into role_permissions values ('ADMIN','showing.update')");
        }
    }

    @Test
    void removingShowingReadHidesNestedDetailsAndPreservesEventEditing() {
        String admin = adminTokenFor(newAdmin("editor@example.test").getEmail());
        var tier = ticketType("VIP", 5);
        String endpoint = "/api/admin/events";
        String detail = endpoint + "/" + event.getId();
        jdbc.update("update events set status='DRAFT' where id=?", event.getId());
        var before = get(endpoint, admin).getBody().path("data").get(0);
        assertThat(before.path("showings")).hasSize(1);
        assertThat(before.path("ticketTypes").get(0).path("id").asLong()).isEqualTo(tier.getId());
        String showingPath = "/api/admin/showings/" + tier.getShowing().getId();
        var fullResponse = put(showingPath, Map.of("status", "OPEN"), admin);
        assertThat(fullResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(fullResponse.getBody().path("data").path("ticketTypes")).hasSize(1);
        assertThat(fullResponse.getBody().path("data").path("checkedInCount").isNumber()).isTrue();
        jdbc.update("delete from role_permissions where role_code='ADMIN' and permission_code='showing.read.all'");
        try {
            var restricted = put(showingPath, Map.of("status", "CANCELLED"), admin);
            assertThat(get("/api/admin/reports/dashboard", admin).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(restricted.getStatusCode()).isEqualTo(HttpStatus.OK);
            var receipt = restricted.getBody().path("data");
            assertThat(receipt.path("status").asText()).isEqualTo("CANCELLED");
            assertThat(receipt.has("checkedInCount")).isFalse();
            assertThat(receipt.has("ticketTypes")).isFalse();
            var added = post(detail + "/showings", Map.of("startTime", "2099-02-01T19:00:00"), admin);
            assertThat(added.getStatusCode()).isEqualTo(HttpStatus.CREATED);
            assertThat(added.getBody().path("data").has("checkedInCount")).isFalse();
            assertThat(added.getBody().path("data").has("ticketTypes")).isFalse();
            assertThat(get(detail + "/showings", admin).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
            var listed = get(endpoint, admin).getBody().path("data").get(0);
            assertThat(listed.path("id").asLong()).isEqualTo(event.getId());
            assertThat(listed.path("showings")).isEmpty();
            assertThat(listed.path("ticketTypes")).isEmpty();
            var update = rest.exchange(detail, HttpMethod.PUT, new HttpEntity<>(Map.of("title", "Edited"), bearer(admin)),
                    com.fasterxml.jackson.databind.JsonNode.class);
            assertThat(update.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(update.getBody().path("data").path("showings")).isEmpty();
            assertThat(update.getBody().path("data").path("ticketTypes")).isEmpty();
            var scheduled = Map.of("title", "Scheduled draft", "organizerName", "Organizer",
                    "categoryId", event.getCategory().getId(), "status", "DRAFT",
                    "startTime", "2099-05-01T19:00:00", "endTime", "2099-05-01T21:00:00");
            var created = post(endpoint, scheduled, admin);
            assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
            var data = created.getBody().path("data");
            assertThat(data.path("showings")).isEmpty();
            assertThat(data.path("ticketTypes")).isEmpty();
            assertThat(showings.findByEventIdOrderByStartTimeAscIdAsc(data.path("id").asLong())).hasSize(1);
        } finally {
            jdbc.update("insert into role_permissions values ('ADMIN','showing.read.all')");
        }
    }

    @Test
    void publicCatalogRegistrationAndAdminRestrictionsMatchTheAccessMatrix() {
        var staff = newAdmin("staff@example.test");
        String admin = adminTokenFor(staff.getEmail());
        var draft = Map.of("title", "Private draft", "organizerName", "Organizer",
                "categoryId", event.getCategory().getId(), "status", "DRAFT");
        assertThat(post("/api/admin/events", draft, null).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/admin/events", draft, token).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(post("/api/admin/events", draft, admin).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(events.count()).isEqualTo(2);
        String categoryPath = "/categories/" + event.getCategory().getId();
        assertThat(get("/api/categories", null).getBody().at("/data/0/eventCount").asInt()).isOne();
        assertThat(get("/api" + categoryPath, token).getBody().at("/data/eventCount").asInt()).isOne();
        assertThat(get("/api/admin/categories", admin).getBody().at("/data/0/eventCount").asInt()).isEqualTo(2);
        assertThat(get("/api/admin" + categoryPath, admin).getBody().at("/data/eventCount").asInt()).isEqualTo(2);
        var catalog = get("/api/events", null);
        assertThat(catalog.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(catalog.getBody().path("data")).hasSize(1);
        assertThat(catalog.getBody().path("data").get(0).path("id").asLong()).isEqualTo(event.getId());
        String email = "registered@example.test";
        var registration = Map.of("fullName", "New User", "email", email, "password", "Password123!");
        assertThat(rest.postForEntity("/api/auth/register", registration, String.class)
                .getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(users.findByEmail(email).orElseThrow().getRole()).isEqualTo(UserRole.USER);
        var change = rest.exchange("/api/admin/users/" + staff.getId() + "/status", HttpMethod.PUT,
                new HttpEntity<>(Map.of("status", "LOCKED"), bearer(admin)), String.class);
        assertThat(change.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(users.findById(staff.getId()).orElseThrow().getStatus()).isEqualTo(UserStatus.ACTIVE);
    }

    @Test
    void orderDetailsAndCancellationRespectOwnership() {
        var tier = ticketType("VIP", 10);
        var hold = post("/api/bookings/hold", Map.of("items", List.of(Map.of("ticketTypeId", tier.getId(), "quantity", 1))), token);
        assertThat(hold.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long id = hold.getBody().path("data").path("orderId").asLong();
        String path = "/api/orders/" + id;
        String other = tokenFor(newUser("other@example.test").getEmail());
        String admin = adminTokenFor(newAdmin("staff@example.test").getEmail());
        assertThat(get(path, null).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(get(path, other).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(get("/api/payments/orders/" + id, other).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        for (String allowed : List.of(token, admin)) {
            var detail = get(path, allowed);
            assertThat(detail.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(detail.getBody().path("data").path("id").asLong()).isEqualTo(id);
        }
        assertThat(post(path + "/cancel", Map.of(), other).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
    }

    @Test
    void ticketPdfAndCheckInRespectOwnershipAndStaffPermissions() {
        var tier = ticketType("VIP", 5);
        var order = Order.builder().user(buyer).orderCode("RBAC-PDF").status(OrderStatus.PAID).totalAmount(tier.getPrice()).build();
        order.getOrderItems().add(OrderItem.builder().order(order).ticketType(tier).quantity(1)
                .unitPrice(tier.getPrice()).subtotal(tier.getPrice()).build());
        var ticket = issuance.generateTickets(orders.save(order).getId()).getFirst();
        String path = "/api/tickets/" + ticket.getTicketCode();
        String other = tokenFor(newUser("other@example.test").getEmail());
        String admin = adminTokenFor(newAdmin("staff@example.test").getEmail());
        var download = rest.exchange(path + "/pdf", HttpMethod.GET, new HttpEntity<>(bearer(token)), byte[].class);
        assertThat(download.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(download.getBody()).startsWith("%PDF-".getBytes(StandardCharsets.US_ASCII));
        assertThat(get(path + "/pdf", other).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(get(path, other).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        var scan = Map.of("showingId", tier.getShowing().getId());
        assertThat(post(path + "/check-in", scan, token).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(tickets.findById(ticket.getId()).orElseThrow().getStatus()).isEqualTo(TicketStatus.VALID);
        assertThat(post(path + "/check-in", scan, admin).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(tickets.findById(ticket.getId()).orElseThrow().getStatus()).isEqualTo(TicketStatus.USED);
    }

    @Test
    void revokingEventCreateAppliesToAnExistingTokenAndKeepsAdminReadAccess() {
        buyer.setRole(UserRole.ADMIN);
        users.saveAndFlush(buyer);
        var draft = Map.of("title", "RBAC draft", "organizerName", "Test organizer",
                "categoryId", event.getCategory().getId(), "status", "DRAFT");
        String endpoint = "/api/admin/events";
        assertThat(post(endpoint, draft, token).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long count = events.count();

        int revoked = jdbc.update("""
                delete from role_permissions where role_code='ADMIN' and permission_code='event.create'
                """);
        try {
            assertThat(revoked).isEqualTo(1);
            assertThat(get(endpoint, token).getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(post(endpoint, draft, token).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(events.count()).isEqualTo(count);
            assertThat(jdbc.queryForObject("""
                    select count(*) from rbac_audit where relation_name='role_permissions'
                      and operation='DELETE' and old_assignment->>'permission_code'='event.create'
                    """, Long.class)).isPositive();
        } finally {
            jdbc.update("insert into role_permissions(role_code,permission_code) values ('ADMIN','event.create')");
        }
        assertThat(post(endpoint, draft, token).getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }
}
