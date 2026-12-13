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
}
