package huce.fit.ezticket_backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import huce.fit.ezticket_backend.service.mail.OrderMailService;
import huce.fit.ezticket_backend.service.payment.VnpayChecksum;
import huce.fit.ezticket_backend.service.payment.VnpayGateway;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;

@TestPropertySource(properties = {
        "app.payment.vnpay.enabled=true",
        "app.payment.vnpay.tmn-code=TESTCODE",
        "app.payment.vnpay.hash-secret=test-vnpay-hash-secret-value",
        "app.payment.vnpay.pay-url=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
        "app.payment.vnpay.return-url=http://localhost:8080/api/payments/vnpay/return",
        "app.payment.vnpay.result-url=http://localhost:3000/payments/result",
        "app.payment.vnpay.allow-return-confirm=true"
})
class VnpayReturnConfirmIntegrationTest extends DatabaseTestSupport {
    private static final String SECRET = "test-vnpay-hash-secret-value";
    private static final DateTimeFormatter VN_DATE = DateTimeFormatter.ofPattern("uuuuMMddHHmmss");

    @MockBean TicketPdfService pdf;
    @MockBean OrderMailService mail;

    @BeforeEach
    void setupPdf() {
        when(pdf.generatePdf(anyLong())).thenReturn(new byte[] { 1, 2, 3 });
    }

    @Test
    void browserReturnConfirmsOrderWhenAllowReturnConfirmIsEnabledForLocalDev() {
        var type = ticketType("VIP", 3);
        var holdRes = post("/api/bookings/hold",
                Map.of("items", List.of(Map.of("ticketTypeId", type.getId(), "quantity", 1))),
                token);
        long orderId = holdRes.getBody().path("data").path("orderId").asLong();

        var checkoutRes = post("/api/payments/vnpay/orders/" + orderId + "/checkout",
                Map.of("holderNames", List.of("Local Tester")),
                token);
        assertThat(checkoutRes.getStatusCode().value()).isEqualTo(200);

        var order = orders.findById(orderId).orElseThrow();
        Map<String, String> params = new TreeMap<>();
        params.put("vnp_TmnCode", "TESTCODE");
        params.put("vnp_Amount", Long.toString(VnpayGateway.amountInMinorUnits(order.getTotalAmount())));
        params.put("vnp_BankCode", "NCB");
        params.put("vnp_CurrCode", "VND");
        params.put("vnp_OrderInfo", "Thanh toan ve EzTicket " + order.getOrderCode());
        params.put("vnp_PayDate", LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).format(VN_DATE));
        params.put("vnp_ResponseCode", "00");
        params.put("vnp_TransactionNo", "20000099");
        params.put("vnp_TransactionStatus", "00");
        params.put("vnp_TxnRef", order.getPaymentRequestRef());
        params.put("vnp_SecureHash", VnpayChecksum.sign(params, SECRET));

        String query = params.entrySet().stream()
                .map(e -> URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8)
                        + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8))
                .collect(Collectors.joining("&"));

        HttpHeaders headers = new HttpHeaders();
        headers.setAccept(List.of(MediaType.TEXT_HTML));
        var response = rest.exchange(
                URI.create(rest.getRootUri() + "/api/payments/vnpay/return?" + query),
                HttpMethod.GET,
                new HttpEntity<>(headers),
                String.class);

        assertThat(response.getStatusCode().value()).isEqualTo(303);
        assertThat(response.getHeaders().getLocation()).hasToString("http://localhost:3000/payments/result?order=" + orderId);
        var updated = orders.findById(orderId).orElseThrow();
        assertThat(updated.getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(updated.getPaymentStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(tickets.findByOrderId(orderId)).hasSize(1);
        assertThat(tickets.findByOrderId(orderId).getFirst().getHolderName()).isEqualTo("Local Tester");
        awaitTicketWorkers();
    }
}
