package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import org.junit.jupiter.api.Test;
import java.util.Map;
import java.util.List;
import static org.assertj.core.api.Assertions.assertThat;

class PaymentDisabledIntegrationTest extends DatabaseTestSupport {
    @Test
    void unconfiguredSandboxCannotCreateUrlsOrAcceptPaymentCallbacks() {
        var type = ticketType("VIP", 3);
        var hold = post("/api/v1/bookings/hold", Map.of("items", List.of(Map.of("ticketTypeId", type.getId(), "quantity", 1))), token);
        Long id = hold.getBody().path("data").path("orderId").asLong();
        var response = post("/api/v1/payments/vnpay/orders/" + id + "/checkout", Map.of(), token);
        assertThat(response.getStatusCode().value()).isEqualTo(503);
        assertThat(response.getBody().path("errorCode").asText()).isEqualTo("PAYMENT_UNAVAILABLE");
        assertThat(get("/api/v1/payments/vnpay/ipn", null).getBody().path("RspCode").asText()).isEqualTo("99");
        assertThat(tickets.count()).isZero();
    }
}
