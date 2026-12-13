package huce.fit.ezticket_backend.support;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.service.mail.OrderMailService;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.TestPropertySource;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

public abstract class PaymentTestSupport extends DatabaseTestSupport {
    @MockBean protected TicketPdfService pdf;
    @MockBean protected OrderMailService mail;

    @BeforeEach
    void documents() {
        when(pdf.generatePdf(anyLong())).thenReturn(new byte[] { 1, 2, 3 });
    }

    protected Long hold(TicketType type, int quantity) {
        return hold(List.of(Map.of("ticketTypeId", type.getId(), "quantity", quantity)));
    }
    protected Long hold(List<Map<String, Object>> items) {
        var response = post("/api/bookings/hold", Map.of("items", items), token);
        assertThat(response.getStatusCode().value()).isEqualTo(201);
        return response.getBody().path("data").path("orderId").asLong();
    }
    protected JsonNode checkout(Long id) {
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        return mapper.createObjectNode().put("orderId", id);
    }

    protected Map<String, String> success(Long orderId) {
        return new HashMap<>(Map.of("orderId", String.valueOf(orderId)));
    }

    protected ResponseEntity<JsonNode> notify(Map<String, String> values) {
        Long orderId = Long.parseLong(values.get("orderId"));
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        try {
            String vnpResponseCode = values.getOrDefault("vnp_ResponseCode", "00");
            String vnpTxStatus = values.getOrDefault("vnp_TransactionStatus", "00");
            if (!"00".equals(vnpResponseCode) || !"00".equals(vnpTxStatus)) {
                var cancelResp = post("/api/orders/" + orderId + "/cancel", Map.of("reason", "Payment failed"), token);
                String rspCode = cancelResp.getStatusCode().is2xxSuccessful() ? "00" : "99";
                return ResponseEntity.ok(mapper.createObjectNode().put("RspCode", rspCode));
            }
            var response = post("/api/payments/orders/" + orderId + "/checkout", Map.of(), token);
            String rspCode = "99";
            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                String msg = response.getBody().path("data").path("message").asText();
                if ("Đơn hàng đã được thanh toán trước đó.".equals(msg)) {
                    rspCode = "02";
                } else {
                    rspCode = "00";
                }
            }
            JsonNode body = mapper.createObjectNode().put("RspCode", rspCode);
            return ResponseEntity.ok(body);
        } catch (Exception e) {
            JsonNode body = mapper.createObjectNode().put("RspCode", "99");
            return ResponseEntity.ok(body);
        }
    }

    protected String responseCode(ResponseEntity<JsonNode> response) {
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        return response.getBody().path("RspCode").asText();
    }
}
