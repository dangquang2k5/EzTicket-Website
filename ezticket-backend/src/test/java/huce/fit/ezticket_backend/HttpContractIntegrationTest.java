package huce.fit.ezticket_backend;

import static org.assertj.core.api.Assertions.assertThat;

import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;

class HttpContractIntegrationTest extends DatabaseTestSupport {

    @ParameterizedTest
    @ValueSource(strings = {"/api/bookings/hold", "/api/orders/hold"})
    void hold_unsupportedResponseFormat_rejectsBeforeReservingInventory(String path) {
        var tier = ticketType("VIP", 10);
        var headers = bearer(token);
        headers.setAccept(List.of(MediaType.APPLICATION_XML));
        var body = Map.of("items", List.of(Map.of("ticketTypeId", tier.getId(), "quantity", 1)));

        var result = rest.postForEntity(path, new HttpEntity<>(body, headers), String.class);

        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.NOT_ACCEPTABLE);
        assertThat(result.getBody()).isNullOrEmpty();
        assertThat(orders.count()).isZero();
        assertThat(jdbc.queryForObject("select count(*) from order_items", Long.class)).isZero();
        assertThat(redisson.getKeys().getKeysByPattern("holding:order:*")).isEmpty();
        var inventory = get("/api/events/" + event.getId() + "/inventory", null);
        assertThat(inventory.getBody().at("/data/ticketTypes/0/availableQuantity").asInt()).isEqualTo(10);
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/bookings/hold", "/api/orders/hold"})
    void hold_jsonAccepted_createsOneOrder(String path) {
        var tier = ticketType("VIP", 10);
        var headers = bearer(token);
        headers.setAccept(List.of(MediaType.APPLICATION_JSON));
        var body = Map.of("items", List.of(Map.of("ticketTypeId", tier.getId(), "quantity", 1)));

        var result = rest.postForEntity(path, new HttpEntity<>(body, headers), String.class);

        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(orders.count()).isOne();
    }

    @ParameterizedTest
    @ValueSource(strings = {"text/plain", "application/xml"})
    void listCategories_unsupportedResponseFormat_returns406(String format) {
        var headers = new HttpHeaders();
        headers.setAccept(List.of(MediaType.parseMediaType(format)));
        var result = rest.exchange("/api/categories", HttpMethod.GET, new HttpEntity<>(headers), String.class);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.NOT_ACCEPTABLE);
    }

    @Test
    void register_plainTextAccepted_returnsTextMessage() {
        var headers = bearer(null);
        headers.setAccept(List.of(MediaType.TEXT_PLAIN));
        var body = Map.of("email", "new@example.test", "password", "PassWord1!", "fullName", "New Buyer");
        var result = rest.postForEntity("/api/auth/register", new HttpEntity<>(body, headers), String.class);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(result.getHeaders().getContentType().isCompatibleWith(MediaType.TEXT_PLAIN)).isTrue();
    }

    @Test
    void register_onlyJsonAccepted_rejectsBeforeCreatingAccount() {
        var headers = bearer(null);
        headers.setAccept(List.of(MediaType.APPLICATION_JSON));
        var body = Map.of("email", "new@example.test", "password", "PassWord1!", "fullName", "New Buyer");
        var result = rest.postForEntity("/api/auth/register", new HttpEntity<>(body, headers), String.class);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.NOT_ACCEPTABLE);
        assertThat(users.findByEmail("new@example.test")).isEmpty();
    }

    @Test
    void login_plainTextBody_returnsUnsupportedMediaType() {
        var headers = new HttpHeaders();
        headers.setContentType(MediaType.TEXT_PLAIN);
        var result = rest.postForEntity("/api/auth/login", new HttpEntity<>("{}", headers), String.class);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        assertThat(errorCode(result)).isEqualTo("UNSUPPORTED_MEDIA_TYPE");
    }

    @Test
    void uploadBanner_missingFilePart_returnsValidationErrorForFile() {
        var headers = bearer(adminTokenFor(newAdmin("admin@example.test").getEmail()));
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        var parts = new LinkedMultiValueMap<String, Object>();
        parts.add("folder", "test");
        var result = rest.postForEntity("/api/admin/events/banner", new HttpEntity<>(parts, headers), String.class);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(readBody(result).at("/errors/file").asText()).isNotBlank();
    }

    @Test
    void uploadBanner_jsonInsteadOfMultipart_returnsUnsupportedMediaType() {
        String admin = adminTokenFor(newAdmin("admin@example.test").getEmail());
        var result = postJson("/api/admin/events/banner", Map.of(), admin);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
        assertThat(errorCode(result)).isEqualTo("UNSUPPORTED_MEDIA_TYPE");
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "/api/orders/my | unknownField,asc", "/api/tickets/my | unknownField,asc",
            "/api/orders/my | id,invalid", "/api/tickets/my | id,invalid",
            "/api/orders/my | ticketCode,desc", "/api/tickets/my | orderCode,desc",
            "/api/orders/my | id,ignorecase", "/api/tickets/my | id,ignorecase"
    })
    void listMine_invalidSort_returns400(String path, String sort) {
        var result = get(path + "?sort=" + sort, token);
        assertThat(result.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(result.getBody().path("errorCode").asText()).isEqualTo("INVALID_SORT");
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/orders/my?sort=createdAt,desc&sort=id,desc", "/api/tickets/my?sort=id,desc"})
    void listMine_frontendSort_returnsPage(String path) {
        assertThat(get(path, token).getStatusCode()).isEqualTo(HttpStatus.OK);
    }
}
