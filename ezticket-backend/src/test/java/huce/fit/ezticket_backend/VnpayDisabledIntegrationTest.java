package huce.fit.ezticket_backend;

import static org.assertj.core.api.Assertions.assertThat;

import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class VnpayDisabledIntegrationTest extends DatabaseTestSupport {
    @Test
    void unconfiguredSandboxExposesDisabledConfigAndRejectsCheckoutOrIpn() {
        var cfg = get("/api/payments/config", null);
        assertThat(cfg.getStatusCode().value()).isEqualTo(200);
        assertThat(cfg.getBody().path("data").path("vnpayEnabled").asBoolean()).isFalse();

        var type = ticketType("VIP", 3);
        var hold = post("/api/bookings/hold",
                Map.of("items", List.of(Map.of("ticketTypeId", type.getId(), "quantity", 1))),
                token);
        Long id = hold.getBody().path("data").path("orderId").asLong();

        var response = post("/api/payments/vnpay/orders/" + id + "/checkout", Map.of(), token);
        assertThat(response.getStatusCode().value()).isEqualTo(503);
        assertThat(response.getBody().path("errorCode").asText()).isEqualTo("PAYMENT_UNAVAILABLE");
        assertThat(get("/api/payments/vnpay/ipn", null).getBody().path("RspCode").asText()).isEqualTo("99");
        assertThat(tickets.count()).isZero();
    }
}
