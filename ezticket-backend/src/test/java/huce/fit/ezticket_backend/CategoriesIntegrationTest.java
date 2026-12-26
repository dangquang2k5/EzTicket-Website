package huce.fit.ezticket_backend;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.UserRole;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;

class CategoriesIntegrationTest extends DatabaseTestSupport {

    @Test
    void visibilityRequiresUpdatePermissionAndPreservesStateOnDenial() {
        String admin = adminTokenFor(newAdmin("catalog@example.test").getEmail());
        String path = "/api/admin/categories/" + event.getCategory().getId() + "/visibility";
        assertThat(jdbc.update("delete from role_permissions where role_code='ADMIN' and permission_code='category.update'")).isOne();
        try {
            var response = rest.exchange(path, HttpMethod.PUT,
                    new HttpEntity<>(Map.of("active", false), bearer(admin)), JsonNode.class);
            assertThat(response.getStatusCode().value()).isEqualTo(403);
            assertThat(get("/api/categories", null).getBody().at("/data/0/active").asBoolean()).isTrue();
        } finally {
            jdbc.update("insert into role_permissions(role_code,permission_code) values ('ADMIN','category.update')");
        }
    }

    @Test
    void listAdminCategories_returnsNewestFirstEvenAfterReloadAndUpdate() {
        User admin = users.save(User.builder()
                .email("admin-categories@example.test")
                .fullName("Admin Categories")
                .passwordHash("unused")
                .role(UserRole.ADMIN)
                .status(UserStatus.ACTIVE)
                .build());
        String adminToken = jwt.generateAccessToken(admin.getEmail(), "ADMIN");

        var createdWorkshop = post("/api/admin/categories", Map.of(
                "name", "Workshop",
                "slug", "workshop",
                "description", "Hands-on"
        ), adminToken);
        assertThat(createdWorkshop.getStatusCode().value()).isEqualTo(201);

        var createdSports = post("/api/admin/categories", Map.of(
                "name", "Sports",
                "slug", "sports",
                "description", "Outdoor"
        ), adminToken);
        assertThat(createdSports.getStatusCode().value()).isEqualTo(201);

        // Update oldest seeded category ("Music", id = 1) to verify PostgreSQL physical tuple movement doesn't alter order.
        Long musicId = categories.findAll().stream()
                .filter(c -> "music".equals(c.getSlug()))
                .findFirst()
                .orElseThrow()
                .getId();
        var updatedMusic = rest.exchange(
                "/api/admin/categories/" + musicId,
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("name", "Music Updated", "slug", "music", "description", "Live"), bearer(adminToken)),
                JsonNode.class
        );
        assertThat(updatedMusic.getStatusCode().value()).isEqualTo(200);

        var response = get("/api/admin/categories", adminToken);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        JsonNode data = response.getBody().path("data");
        List<String> slugs = new ArrayList<>();
        data.forEach(node -> slugs.add(node.path("slug").asText()));

        assertThat(slugs).containsExactly("sports", "workshop", "music");
    }

    @Test
    void ut021_disabledCategoryHidesCatalogAndBlocksOnlyNewHolds() {
        var tier = ticketType("A", 10);
        tier.setPrice(java.math.BigDecimal.ZERO);
        types.saveAndFlush(tier);
        var closed = events.save(huce.fit.ezticket_backend.entity.Event.builder()
                .category(event.getCategory()).title("Closed show").slug("closed-show").venue("HN")
                .status(huce.fit.ezticket_backend.entity.enums.EventStatus.CLOSED)
                .startTime(event.getStartTime()).endTime(event.getEndTime()).build());
        var body = Map.of("items", List.of(Map.of("ticketTypeId", tier.getId(), "quantity", 1)));
        long id = post("/api/bookings/hold", body, token).getBody().path("data").path("orderId").asLong();
        assertThat(post("/api/payments/orders/" + id + "/confirm-free", Map.of(), token).getStatusCode().value()).isEqualTo(200);
        var ticket = tickets.findByOrderId(id).getFirst();
        String admin = adminTokenFor(newAdmin("category-admin@example.test").getEmail());
        String path = "/api/admin/categories/" + event.getCategory().getId() + "/visibility";
        assertThat(rest.exchange(path, HttpMethod.PUT, new HttpEntity<>(Map.of("active", false), bearer(token)),
                JsonNode.class).getStatusCode().value()).isEqualTo(403);
        var disabled = rest.exchange(path, HttpMethod.PUT, new HttpEntity<>(Map.of("active", false), bearer(admin)), JsonNode.class);
        assertThat(disabled.getStatusCode().value()).isEqualTo(200);
        assertThat(disabled.getBody().at("/data/active").booleanValue()).isFalse();
        assertThat(get("/api/categories", null).getBody().path("data").size()).isZero();
        assertThat(get("/api/admin/categories", admin).getBody().at("/data/0/active").asBoolean(true)).isFalse();
        assertThat(get("/api/events", null).getBody().path("data").size()).isZero();
        for (String url : List.of("/api/categories/" + event.getCategory().getId(), "/api/events/by-slug/test-event",
                "/api/events/by-slug/closed-show", "/api/events/" + event.getId() + "/inventory",
                "/api/events/" + event.getId() + "/showings")) {
            assertThat(get(url, null).getStatusCode().value()).as(url).isEqualTo(404);
        }
        assertThat(post("/api/bookings/hold", body, token).getBody().path("errorCode").asText()).isEqualTo("CATEGORY_DISABLED");
        assertThat(orders.count()).isOne();
        assertThat(orders.findById(id).orElseThrow().getStatus().name()).isEqualTo("PAID");
        assertThat(post("/api/tickets/" + ticket.getTicketCode() + "/check-in",
                Map.of("showingId", tier.getShowing().getId()), admin).getStatusCode().value()).isEqualTo(200);
        assertThat(rest.exchange(path, HttpMethod.PUT, new HttpEntity<>(Map.of("active", true), bearer(admin)),
                JsonNode.class).getStatusCode().value()).isEqualTo(200);
        assertThat(get("/api/categories", null).getBody().path("data").size()).isOne();
        assertThat(get("/api/events", null).getBody().path("data").size()).isEqualTo(2);
        assertThat(events.findById(closed.getId()).orElseThrow().getStatus().name()).isEqualTo("CLOSED");
        assertThat(post("/api/bookings/hold", body, token).getStatusCode().value()).isEqualTo(201);
    }
}
