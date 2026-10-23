package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.service.TicketsService;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import static org.assertj.core.api.Assertions.assertThat;

class DevelopRegressionTest extends DatabaseTestSupport {
    @Autowired TicketsService ticketService;

    @Test
    void actualAdminEndpointRejectsRegularUser() {
        assertThat(get("/api/admin/dashboard", token).getStatusCode().value()).isEqualTo(403);
        assertThat(get("/api/admin/dashboard", jwt.generateAccessToken(buyer.getEmail(), "ADMIN")).getStatusCode().value()).isEqualTo(403);
        buyer.setRole(UserRole.ADMIN);
        users.save(buyer);
        assertThat(get("/api/admin/dashboard", jwt.generateAccessToken(buyer.getEmail(), "ADMIN")).getStatusCode().value()).isEqualTo(200);
        assertThat(get("/api/admin/dashboard", null).getStatusCode().value()).isEqualTo(401);
    }

    @Test
    void loginAndValidationReturnUsefulStatusCodes() {
        assertThat(post("/api/auth/login", Map.of("email", buyer.getEmail(), "password", "wrong"), null).getStatusCode().value()).isEqualTo(401);
        assertThat(post("/api/auth/login", Map.of("email", buyer.getEmail(), "password", "Password123!"), null).getBody().path("accessToken").asText()).isNotBlank();
        assertThat(post("/api/auth/login", Map.of("email", "bad-email"), null).getStatusCode().value()).isEqualTo(400);
    }

    @Test
    void refreshTokensCannotActAsAccessTokensAndLockedUsersCannotRefresh() {
        String refresh = jwt.generateRefreshToken(buyer.getEmail());
        assertThat(get("/api/v1/tickets/my", refresh).getStatusCode().value()).isEqualTo(401);
        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.COOKIE, "refreshToken=" + token);
        assertThat(rest.postForEntity("/api/auth/refresh", new HttpEntity<>(headers), String.class).getStatusCode().value()).isEqualTo(401);
        buyer.setStatus(UserStatus.LOCKED);
        users.save(buyer);
        headers.set(HttpHeaders.COOKIE, "refreshToken=" + refresh);
        assertThat(rest.postForEntity("/api/auth/refresh", new HttpEntity<>(headers), String.class).getStatusCode().value()).isEqualTo(403);
    }

    @Test
    void corsAllowsFrontendWithCookies() {
        HttpHeaders headers = new HttpHeaders();
        headers.setOrigin("http://localhost:3000");
        headers.setAccessControlRequestMethod(HttpMethod.POST);
        headers.setAccessControlRequestHeaders(List.of("authorization", "content-type"));
        var response = rest.exchange("/api/auth/login", HttpMethod.OPTIONS, new HttpEntity<>(headers), String.class);
        assertThat(response.getStatusCode().is2xxSuccessful()).isTrue();
        assertThat(response.getHeaders().getAccessControlAllowOrigin()).isEqualTo("http://localhost:3000");
        assertThat(response.getHeaders().getAccessControlAllowCredentials()).isTrue();
    }

    @Test
    void ticketListingAcceptsMissingDateAndMailDataIsLoadedOutsideTransaction() {
        Order order = paidOrder();
        List<Ticket> generated = ticketService.generateTickets(order.getId());
        var response = get("/api/v1/tickets/my", token);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody().path("data").path("content")).hasSize(1);
        assertThat(get("/api/v1/tickets/my?upcoming=true", token).getStatusCode().value()).isEqualTo(200);
        Order loaded = orders.findForMail(order.getId()).orElseThrow();
        assertThat(loaded.getUser().getEmail()).isEqualTo(buyer.getEmail());
        assertThat(loaded.getOrderItems().getFirst().getTicketType().getName()).isEqualTo("VIP");
        assertThat(tickets.findAllByIdIn(List.of(generated.getFirst().getId())).getFirst().getEvent().getTitle()).isEqualTo(event.getTitle());
    }

    @Test
    void concurrentIssuanceGeneratesOnlyOneSetOfTickets() throws Exception {
        Order order = paidOrder();
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> ticketService.generateTickets(order.getId()));
            var second = pool.submit(() -> ticketService.generateTickets(order.getId()));
            assertThat(first.get().getFirst().getId()).isEqualTo(second.get().getFirst().getId());
        }
        assertThat(tickets.findByOrderId(order.getId())).hasSize(1);
    }

    private Order paidOrder() {
        TicketType type = ticketType("VIP", 10);
        Order order = Order.builder().user(buyer).orderCode("TEST-PAID").status(OrderStatus.PAID)
                .totalAmount(type.getPrice()).build();
        order.getOrderItems().add(OrderItem.builder().order(order).ticketType(type).quantity(1)
                .unitPrice(type.getPrice()).subtotal(type.getPrice()).build());
        return orders.save(order);
    }
}
