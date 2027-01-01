package huce.fit.ezticket_backend;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import huce.fit.ezticket_backend.support.IntegrationTestSupport;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

class OpenApiIntegrationTest extends IntegrationTestSupport {

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping mappings;

    private JsonNode document() {
        var response = rest.getForEntity("/v3/api-docs", String.class);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        return readBody(response);
    }

    @Test
    void swaggerUi_anonymousVisitorInTestProfile_loadsEzTicketDocumentation() {
        var ui = rest.getForEntity("/swagger-ui/index.html", String.class);
        assertThat(ui.getStatusCode().value()).isEqualTo(200);
        assertThat(ui.getBody()).contains("swagger-ui-bundle.js");
        var config = rest.getForObject("/v3/api-docs/swagger-config", JsonNode.class);
        assertThat(config.path("url").asText()).isEqualTo("/v3/api-docs");
    }

    @Test
    void openApi_changingBrowserLanguage_preservesCreatedResponseAndCallbackParameters() {
        for (String language : List.of("en-US", "vi-VN", "en-GB")) {
            HttpHeaders headers = new HttpHeaders();
            headers.set(HttpHeaders.ACCEPT_LANGUAGE, language);
            var response = rest.exchange("/v3/api-docs", HttpMethod.GET, new HttpEntity<>(headers), String.class);
            assertThat(response.getStatusCode().value()).as(language).isEqualTo(200);
            var paths = readBody(response).path("paths");
            assertThat(paths.path("/api/bookings/hold").at("/post/responses/201/content/application~1json/schema/$ref")
                    .asText()).isEqualTo("#/components/schemas/ApiResponseHoldTicketResponse");
            assertThat(paths.path("/api/payments/vnpay/ipn").at("/get/parameters")).hasSize(8);
        }
    }

    @Test
    void openApi_holdTicketRequest_documentsNonEmptyBasketAndMaximumSize() {
        var items = document().at("/components/schemas/HoldTicketRequest/properties/items");
        assertThat(items.path("minItems").asInt()).isEqualTo(1);
        assertThat(items.path("maxItems").asInt()).isEqualTo(10);
    }

    @Test
    void register_existingEmailWithPlainTextAccept_returnsConflictAsJson() {
        var user = newUser("existing@example.test");
        var headers = new HttpHeaders();
        headers.setAccept(List.of(MediaType.TEXT_PLAIN));
        headers.setContentType(MediaType.APPLICATION_JSON);
        var body = Map.of("email", user.getEmail(), "fullName", "Swagger Test", "password", "MatKhauThu-123");
        var response = rest.postForEntity("/api/auth/register", new HttpEntity<>(body, headers), String.class);
        assertThat(response.getStatusCode().value()).isEqualTo(409);
        assertThat(response.getHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_JSON);
        assertThat(errorCode(response)).isEqualTo("EMAIL_EXISTS");
    }

    @Test
    void downloadPdf_unknownTicketWithPdfAccept_returnsNotFoundAsJson() {
        var user = newUser("download@example.test");
        var headers = jsonBearer(tokenFor(user.getEmail()));
        headers.setAccept(List.of(MediaType.APPLICATION_PDF));
        var response = rest.exchange("/api/tickets/unknown/pdf", HttpMethod.GET, new HttpEntity<>(headers), String.class);
        assertThat(response.getStatusCode().value()).isEqualTo(404);
        assertThat(response.getHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_JSON);
        assertThat(errorCode(response)).isEqualTo("TICKET_NOT_FOUND");
    }

    @Test
    void openApi_paginatedResponses_describesSortAsAnObject() {
        var schemas = document().at("/components/schemas");
        for (String name : List.of("PageOrderResponse", "PageTicketItemResponse", "PageableObject")) {
            assertThat(schemas.path(name).at("/properties/sort/$ref").asText()).as(name)
                    .isEqualTo("#/components/schemas/SortObject");
        }
        var fields = schemas.at("/SortObject/properties");
        assertThat(fields.has("sorted") && fields.has("unsorted") && fields.has("empty")).isTrue();
    }

    @Test
    void openApi_registeredMvcEndpoints_exportsAllApiMethodsAndAliases() throws IOException {
        Set<String> expected = new HashSet<>();
        mappings.getHandlerMethods().keySet().forEach(mapping -> {
            for (String path : mapping.getPatternValues()) {
                if (path.startsWith("/api/")) {
                    mapping.getMethodsCondition().getMethods().forEach(method -> expected.add(method + " " + path));
                }
            }
        });
        JsonNode api = document();
        Set<String> actual = new HashSet<>();
        api.path("paths").fields().forEachRemaining(path -> path.getValue().fieldNames().forEachRemaining(
                verb -> actual.add(verb.toUpperCase(Locale.ROOT) + " " + path.getKey())));
        assertThat(actual).isNotEmpty().isEqualTo(expected);
        Path directory = Files.createDirectories(Path.of("target", "openapi"));
        objectMapper.writerWithDefaultPrettyPrinter().writeValue(directory.resolve("ezticket.openapi.json").toFile(), api);
    }

    @Test
    void openApi_responsesWithContent_includeSchemasEvenWhenExamplesAreProvided() {
        var api = document();
        api.path("paths").fields().forEachRemaining(path -> path.getValue().fields().forEachRemaining(verb -> {
            var responses = verb.getValue().path("responses");
            responses.fields().forEachRemaining(response -> {
                var formats = response.getValue().path("content");
                formats.fields().forEachRemaining(format -> {
                    var schema = format.getValue().path("schema");
                    assertThat(schema.isObject() && !schema.isEmpty())
                            .as("%s %s, HTTP %s, %s", verb.getKey(), path.getKey(), response.getKey(), format.getKey())
                            .isTrue();
                    if (schema.has("$ref")) {
                        assertThat(api.at(schema.get("$ref").asText().substring(1)).isObject())
                                .as(schema.get("$ref").asText()).isTrue();
                    }
                });
            });
        }));
    }

    @Test
    void openApi_securityMetadata_requiresBearerOnlyOnProtectedOperations() {
        JsonNode api = document();
        var scheme = api.at("/components/securitySchemes/bearerAuth");
        assertThat(scheme.path("type").asText()).isEqualTo("http");
        assertThat(scheme.path("scheme").asText()).isEqualTo("bearer");
        assertThat(scheme.path("bearerFormat").asText()).isEqualTo("JWT");
        var withoutBearer = Set.of(
                "post /api/auth/register", "post /api/auth/login", "post /api/auth/refresh",
                "post /api/auth/logout", "post /api/auth/forgot-password", "post /api/auth/reset-password",
                "get /api/categories", "get /api/categories/{id}", "get /api/events", "get /api/events/cards",
                "get /api/events/by-slug/{slug}", "get /api/events/{id}/inventory", "get /api/events/{eventId}/showings",
                "get /api/payments/config", "get /api/payments/payos/return", "post /api/payments/payos/webhook",
                "get /api/payments/vnpay/ipn", "get /api/payments/vnpay/return");
        api.path("paths").fields().forEachRemaining(path -> path.getValue().fields().forEachRemaining(entry -> {
            String route = entry.getKey() + " " + path.getKey();
            JsonNode operation = entry.getValue();
            boolean protectedRoute = !withoutBearer.contains(route);
            assertThat(operation.at("/security/0/bearerAuth").isArray()).as(route).isEqualTo(protectedRoute);
            if (protectedRoute) {
                assertThat(operation.path("responses").has("401")).as(route).isTrue();
                assertThat(operation.path("responses").has("403")).as(route).isTrue();
            }
        }));
    }

    @ParameterizedTest
    @CsvSource({
            "post, /api/auth/register, 201, text/plain",
            "post, /api/auth/login, 200, application/json",
            "post, /api/auth/login, 415, application/json",
            "post, /api/admin/events/banner, 415, application/json",
            "put, /api/users/change-password, 200, text/plain",
            "post, /api/bookings/hold, 201, application/json",
            "post, /api/bookings/hold, 409, application/json",
            "get, /api/tickets/{code}/pdf, 200, application/pdf",
            "get, /api/payments/vnpay/return, 200, application/json"
    })
    void openApi_typedResponse_documentsHttpStatusAndMediaType(String verb, String path, String status, String media) {
        JsonNode responses = document().path("paths").path(path).path(verb).path("responses");
        assertThat(responses.path(status).path("content").path(media).has("schema")).isTrue();
    }

    @Test
    void openApi_unsupportedHoldResponseFormat_documentsEmpty406() {
        var responses = document().path("paths").path("/api/bookings/hold").at("/post/responses");
        assertThat(responses.has("406")).isTrue();
        assertThat(responses.path("406").has("content")).isFalse();
    }

    @Test
    void openApi_sameNestedClassNames_keepsHoldInputDistinctFromOrderLines() {
        var schemas = document().at("/components/schemas");
        assertThat(schemas.at("/HoldTicketRequest/properties/items/items/$ref").asText())
                .isEqualTo("#/components/schemas/HoldTicketItem");
        assertThat(schemas.at("/HoldTicketItem/properties").has("unitPrice")).isFalse();
        assertThat(schemas.at("/OrderItem/properties").has("unitPrice")).isTrue();
    }

    @ParameterizedTest
    @CsvSource({
            "put, /api/admin/users/{id}/status, status",
            "post, /api/admin/orders/{id}/cancel, reason",
            "post, /api/admin/orders/{id}/resend-email, email"
    })
    void openApi_mapRequestBody_documentsAcceptedJsonField(String verb, String path, String field) {
        var operation = document().path("paths").path(path).path(verb);
        assertThat(operation.at("/requestBody/content/application~1json/schema/properties").has(field)).isTrue();
    }

    @Test
    void createEvent_openApiDraftExample_createsDraftWithExistingCategory() {
        var example = (ObjectNode) document().at("/components/schemas/EventReq/example");
        assertThat(example.path("categoryId").asLong()).isPositive();
        example.put("categoryId", newEvent("category-fixture").getCategory().getId());
        String token = adminTokenFor(newAdmin("admin@example.test").getEmail());

        var result = postJson("/api/admin/events", example, token);

        assertThat(result.getStatusCode().value()).isEqualTo(201);
        assertThat(readBody(result).at("/data/status").asText()).isEqualTo("DRAFT");
    }

    @Test
    void createShowing_openApiExample_createsOpenShowing() {
        var example = document().at("/components/schemas/ShowingReq/example");
        assertThat(example.isObject()).isTrue();
        var event = newEvent("example-showing");
        String token = adminTokenFor(newAdmin("admin@example.test").getEmail());

        var result = postJson("/api/admin/events/" + event.getId() + "/showings", example, token);

        assertThat(result.getStatusCode().value()).isEqualTo(201);
        assertThat(readBody(result).at("/data/status").asText()).isEqualTo("OPEN");
    }

    @Test
    void createTier_openApiExample_addsTierToExistingShowing() {
        var example = document().at("/components/schemas/TierReq/example");
        var existing = newTicketType(newEvent("tier-event"), "VIP", 10, 2);
        String token = adminTokenFor(newAdmin("admin@example.test").getEmail());

        var result = postJson("/api/admin/showings/" + existing.getShowing().getId() + "/ticket-types", example, token);

        assertThat(result.getStatusCode().value()).isEqualTo(201);
        assertThat(readBody(result).at("/data/status").asText()).isEqualTo("OPEN");
    }

    @ParameterizedTest
    @CsvSource({"page, 0, 0", "size, 1, 100"})
    void openApi_eventPagination_declaresIntegerWithDefault(String name, int minimum, int defaultValue) {
        var parameters = document().path("paths").path("/api/events").at("/get/parameters");
        var field = StreamSupport.stream(parameters.spliterator(), false)
                .filter(parameter -> name.equals(parameter.path("name").asText()))
                .findFirst().orElseThrow().path("schema");
        assertThat(field.path("type").asText()).isEqualTo("integer");
        assertThat(field.path("minimum").asInt(-1)).isEqualTo(minimum);
        assertThat(field.path("default").asInt(-1)).isEqualTo(defaultValue);
    }

    @ParameterizedTest
    @CsvSource({"EventDto, organizerId", "EventDto, startTime", "EventDto, organizerContactEmail",
            "OrderResponse, paymentRef", "OrderResponse, paidAt", "TicketItemResponse, qrUrl",
            "TicketDetailResponse, checkedInAt", "ShowingDto, endTime"})
    void openApi_optionalResponseValue_acceptsNull(String dto, String name) {
        var field = document().at("/components/schemas").path(dto).path("properties").path(name);
        assertThat(field.path("nullable").asBoolean()).isTrue();
    }

    @ParameterizedTest
    @CsvSource({"ApiResponseListPublicEventResponse, timestamp", "CategoryDto, createdAt",
            "UserDto, updatedAt", "OrderResponse, paidAt", "PaymentResponse, paidAt"})
    void openApi_localTime_describesStringWithoutOffset(String dto, String field) {
        var schema = document().at("/components/schemas").path(dto).path("properties").path(field);
        assertThat(schema.path("type").asText()).isEqualTo("string");
        assertThat(schema.has("format")).isFalse();
        assertThat(schema.path("description").asText()).contains("Việt Nam");
    }

    @Test
    void openApi_offsetTime_retainsDateTimeFormat() {
        assertThat(document().at("/components/schemas/PublicEventResponse/properties/startTime/format").asText())
                .isEqualTo("date-time");
    }
}
