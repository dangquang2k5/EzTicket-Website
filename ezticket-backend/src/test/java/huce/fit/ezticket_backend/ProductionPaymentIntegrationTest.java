package huce.fit.ezticket_backend;

import static org.assertj.core.api.Assertions.assertThat;

import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

@ActiveProfiles(profiles = {"prod", "test"}, inheritProfiles = false)
@TestPropertySource(properties = "app.payment.demo-enabled=true")
class ProductionPaymentIntegrationTest extends DatabaseTestSupport {

    @Test
    void getConfig_productionWithDemoFlag_hidesDemoMethods() {
        var config = get("/api/payments/config", null);
        assertThat(config.getBody().at("/data/demoEnabled").booleanValue()).isFalse();
        assertThat(config.getBody().at("/data/demoEnabled").isBoolean()).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "/api/payments/orders/%d/checkout",
            "/api/payments/mock/orders/%d/checkout",
            "/api/orders/%d/payment"
    })
    void checkout_productionWithDemoFlag_keepsPaidTierOnHoldWithoutIssuingTickets(String path) {
        long id = holdTicket(false);
        var response = post(path.formatted(id), path.endsWith("/payment")
                ? Map.of("paymentMethod", "VN_PAY_SANDBOX") : Map.of(), token);

        assertThat(response.getStatusCode().value()).isEqualTo(403);
        assertThat(response.getBody().path("errorCode").asText()).isEqualTo("DEMO_PAYMENT_DISABLED");
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(tickets.count()).isZero();
    }

    @Test
    void confirmFree_productionWithFreeTier_issuesTicket() {
        long id = holdTicket(true);
        var response = post("/api/payments/orders/" + id + "/confirm-free", Map.of(), token);

        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(tickets.count()).isOne();
    }

    private long holdTicket(boolean free) {
        var type = ticketType("Standard", 3);
        if (free) {
            type.setPrice(BigDecimal.ZERO);
            types.save(type);
        }
        var hold = post("/api/bookings/hold",
                Map.of("items", List.of(Map.of("ticketTypeId", type.getId(), "quantity", 1))), token);
        assertThat(hold.getStatusCode().value()).isEqualTo(201);
        return hold.getBody().at("/data/orderId").asLong();
    }
}
