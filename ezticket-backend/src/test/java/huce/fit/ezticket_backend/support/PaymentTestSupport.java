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

@TestPropertySource(properties = {
    "app.payment.vnpay.enabled=true", "app.payment.vnpay.tmn-code=TESTCODE",
    "app.payment.vnpay.hash-secret=only-for-tests-vnpay-hash-secret",
    "app.payment.vnpay.return-url=http://localhost:8080/api/v1/payments/vnpay/return"
})
public abstract class PaymentTestSupport extends DatabaseTestSupport {
    protected static final String SECRET = "only-for-tests-vnpay-hash-secret";
    protected static final String IPN = "/api/v1/payments/vnpay/ipn";
    protected static final DateTimeFormatter VN_DATE = DateTimeFormatter.ofPattern("uuuuMMddHHmmss");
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
        var response = post("/api/v1/bookings/hold", Map.of("items", items), token);
        assertThat(response.getStatusCode().value()).isEqualTo(201);
        return response.getBody().path("data").path("orderId").asLong();
    }
    protected JsonNode checkout(Long id) {
        var response = post("/api/v1/payments/vnpay/orders/" + id + "/checkout", Map.of(), token);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        return response.getBody().path("data");
    }

    protected Map<String, String> success(Long orderId) {
        var order = orders.findById(orderId).orElseThrow();
        Map<String, String> result = new TreeMap<>();
        result.put("vnp_TxnRef", order.getPaymentRequestRef());
        result.put("vnp_TmnCode", "TESTCODE");
        result.put("vnp_Amount", order.getTotalAmount().movePointRight(2).toBigIntegerExact().toString());
        result.put("vnp_ResponseCode", "00");
        result.put("vnp_TransactionStatus", "00");
        result.put("vnp_TransactionNo", Long.toString(10000000 + orderId));
        result.put("vnp_PayDate", LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).format(VN_DATE));
        result.put("vnp_OrderInfo", "Thanh toan ve EzTicket " + order.getOrderCode());
        result.put("vnp_BankCode", "NCB");
        return result;
    }

    /** Independent signing code: does not call the production checksum implementation. */
    protected String signedQuery(Map<String, String> values) {
        String canonical = new TreeMap<>(values).entrySet().stream()
                .filter(e -> !e.getKey().equals("vnp_SecureHash") && !e.getKey().equals("vnp_SecureHashType"))
                .filter(e -> e.getValue() != null && !e.getValue().isEmpty())
                .map(e -> URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8) + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8))
                .collect(java.util.stream.Collectors.joining("&"));
        try {
            javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA512");
            mac.init(new javax.crypto.spec.SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            return canonical + "&vnp_SecureHash=" + HexFormat.of().formatHex(mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.GeneralSecurityException e) { throw new IllegalStateException(e); }
    }
    protected ResponseEntity<JsonNode> notify(Map<String, String> values) {
        return query(IPN, signedQuery(values));
    }
    protected ResponseEntity<JsonNode> query(String path, String rawQuery) {
        return rest.getForEntity(URI.create(rest.getRootUri() + path + "?" + rawQuery), JsonNode.class);
    }
    protected String responseCode(ResponseEntity<JsonNode> response) {
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        return response.getBody().path("RspCode").asText();
    }
}
