package huce.fit.ezticket_backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import huce.fit.ezticket_backend.service.mail.OrderMailService;
import huce.fit.ezticket_backend.service.payment.VnpayChecksum;
import huce.fit.ezticket_backend.service.payment.VnpayGateway;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import huce.fit.ezticket_backend.service.qr.QrPayloadCodec;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import java.math.BigDecimal;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.TestPropertySource;

@TestPropertySource(properties = {
        "app.payment.vnpay.enabled=true",
        "app.payment.vnpay.tmn-code=TESTCODE",
        "app.payment.vnpay.hash-secret=test-vnpay-hash-secret-value",
        "app.payment.vnpay.pay-url=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
        "app.payment.vnpay.return-url=http://localhost:8080/api/payments/vnpay/return",
        "app.payment.vnpay.result-url=http://localhost:3000/payments/result",
        "app.payment.vnpay.allow-return-confirm=false"
})
class VnpayPaymentIntegrationTest extends DatabaseTestSupport {
    private static final String SECRET = "test-vnpay-hash-secret-value";
    private static final String IPN = "/api/payments/vnpay/ipn";
    private static final String RETURN = "/api/payments/vnpay/return";
    private static final DateTimeFormatter VN_DATE = DateTimeFormatter.ofPattern("uuuuMMddHHmmss");

    @Autowired QrPayloadCodec qr;
    @MockBean TicketPdfService pdf;
    @MockBean OrderMailService mail;

    @BeforeEach
    void setupPdf() {
        when(pdf.generatePdf(anyLong())).thenReturn(new byte[] { 1, 2, 3 });
    }

    private Long hold(TicketType type, int quantity) {
        return hold(List.of(Map.of("ticketTypeId", type.getId(), "quantity", quantity)));
    }

    private Long hold(List<Map<String, Object>> items) {
        var response = post("/api/bookings/hold", Map.of("items", items), token);
        assertThat(response.getStatusCode().value()).isEqualTo(201);
        return response.getBody().path("data").path("orderId").asLong();
    }

    private JsonNode checkout(Long id) {
        return checkout(id, Map.of());
    }

    private JsonNode checkout(Long id, Map<String, Object> body) {
        var response = post("/api/payments/vnpay/orders/" + id + "/checkout", body, token);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        return response.getBody().path("data");
    }

    private Map<String, String> successParams(Long id) {
        var order = orders.findById(id).orElseThrow();
        Map<String, String> params = new TreeMap<>();
        params.put("vnp_TmnCode", "TESTCODE");
        params.put("vnp_Amount", Long.toString(VnpayGateway.amountInMinorUnits(order.getTotalAmount())));
        params.put("vnp_BankCode", "NCB");
        params.put("vnp_CurrCode", "VND");
        params.put("vnp_OrderInfo", "Thanh toan ve EzTicket " + order.getOrderCode());
        params.put("vnp_PayDate", LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).format(VN_DATE));
        params.put("vnp_ResponseCode", "00");
        params.put("vnp_TransactionNo", Long.toString(10000000 + id));
        params.put("vnp_TransactionStatus", "00");
        params.put("vnp_TxnRef", order.getPaymentRequestRef());
        return params;
    }

    private String signedQuery(Map<String, String> params) {
        Map<String, String> copy = new TreeMap<>(params);
        copy.put("vnp_SecureHash", VnpayChecksum.sign(copy, SECRET));
        return copy.entrySet().stream()
                .map(e -> URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8)
                        + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8))
                .collect(Collectors.joining("&"));
    }

    private ResponseEntity<JsonNode> queryJson(String path, String query) {
        return rest.getForEntity(URI.create(rest.getRootUri() + path + "?" + query), JsonNode.class);
    }

    private ResponseEntity<JsonNode> notify(Map<String, String> params) {
        return queryJson(IPN, signedQuery(params));
    }

    @Test
    void configExposesEnabledAndCheckoutSignsReusableRequestWithDetails() {
        var cfg = get("/api/payments/config", null);
        assertThat(cfg.getStatusCode().value()).isEqualTo(200);
        assertThat(cfg.getBody().path("data").path("vnpayEnabled").asBoolean()).isTrue();

        Long id = hold(ticketType("VIP", 4), 2);
        var data = checkout(id, Map.of(
                "bankCode", "NCB",
                "locale", "vn",
                "buyerName", "Nguyen Van A",
                "buyerEmail", "custom@example.test",
                "buyerPhone", "0901234567",
                "holderNames", List.of("Holder One", "Holder Two")
        ));
        var again = checkout(id);
        assertThat(data.path("paymentRequestRef").asText())
                .matches("EZ[A-Fa-f0-9]{32}")
                .isEqualTo(again.path("paymentRequestRef").asText());

        String rawQuery = URI.create(data.path("paymentUrl").asText()).getRawQuery();
        Map<String, String> params = new HashMap<>();
        for (String pair : rawQuery.split("&")) {
            String[] parts = pair.split("=", 2);
            params.put(
                    URLDecoder.decode(parts[0], StandardCharsets.UTF_8),
                    URLDecoder.decode(parts[1], StandardCharsets.UTF_8));
        }
        assertThat(params)
                .containsEntry("vnp_Amount", "20000000")
                .containsEntry("vnp_Version", "2.1.0")
                .containsEntry("vnp_TmnCode", "TESTCODE")
                .containsEntry("vnp_BankCode", "NCB")
                .containsEntry("vnp_CurrCode", "VND");
        assertThat(VnpayChecksum.matches(params, SECRET, params.get("vnp_SecureHash"))).isTrue();
    }

    @Test
    void browserHtmlReturnRedirectsButDoesNotFulfillWhenAllowReturnConfirmIsFalse() {
        long id = hold(ticketType("VIP", 3), 1);
        checkout(id);
        HttpHeaders headers = new HttpHeaders();
        headers.setAccept(List.of(MediaType.TEXT_HTML));
        URI uri = URI.create(rest.getRootUri() + RETURN + "?" + signedQuery(successParams(id)));
        var response = rest.exchange(uri, HttpMethod.GET, new HttpEntity<>(headers), String.class);
        assertThat(response.getStatusCode().value()).isEqualTo(303);
        assertThat(response.getHeaders().getLocation()).hasToString("http://localhost:3000/payments/result?order=" + id);
        assertThat(response.getHeaders().getFirst("Referrer-Policy")).isEqualTo("no-referrer");
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(tickets.count()).isZero();

        var bad = rest.exchange(
                RETURN + "?vnp_TxnRef=forged",
                HttpMethod.GET,
                new HttpEntity<>(headers),
                String.class);
        assertThat(bad.getStatusCode().value()).isEqualTo(400);
        assertThat(bad.getBody()).contains("Không xác thực");
    }

    @Test
    void successfulIpnCommitsOrderStockUuidTicketsWithCustomHoldersAndRunsDocuments() {
        var type = ticketType("VIP", 2);
        Long id = hold(type, 2);
        checkout(id, Map.of(
                "buyerName", "Buyer Custom",
                "buyerEmail", "ticket-mail@example.test",
                "buyerPhone", "0911222333",
                "holderNames", List.of("Khach Mot", "Khach Hai")
        ));
        doAnswer(call -> {
            assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.PAID);
            assertThat(tickets.findByOrderId(id)).hasSize(2);
            return new byte[] { 1 };
        }).when(pdf).generatePdf(anyLong());

        var response = notify(successParams(id));
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody().path("RspCode").asText()).isEqualTo("00");
        assertThat(response.getBody().has("success")).isFalse();

        var order = orders.findById(id).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(order.getPaymentMethod()).isEqualTo("VNPAY");
        assertThat(order.getPaymentRef()).isEqualTo("VNPAY:" + (10000000 + id));
        assertThat(order.getPaidAt()).isNotNull();
        assertThat(users.findById(buyer.getId()).orElseThrow().getPhone()).isEqualTo("0911222333");

        var persistedType = types.findById(type.getId()).orElseThrow();
        assertThat(persistedType.getSoldQuantity()).isEqualTo(2);
        assertThat(persistedType.getStatus()).isEqualTo(TicketTypeStatus.SOLD_OUT);

        var issued = tickets.findByOrderId(id);
        assertThat(issued).hasSize(2);
        assertThat(issued.stream().map(t -> t.getHolderName())).containsExactlyInAnyOrder("Khach Mot", "Khach Hai");
        assertThat(issued.stream().map(t -> UUID.fromString(t.getTicketCode())).distinct()).hasSize(2);
        for (var ticket : issued) {
            assertThat(qr.verify(ticket.getQrPayload() + "." + ticket.getQrSignature()).signatureValid()).isTrue();
        }
        assertThat(redisson.getBucket(ReservationStore.key(id)).isExists()).isFalse();

        awaitTicketWorkers();
        verify(pdf, times(2)).generatePdf(anyLong());
        verify(mail, times(1)).sendOrderConfirmation(eq(id), anyList(), eq("ticket-mail@example.test"), eq("Buyer Custom"));
        assertThat(notify(successParams(id)).getBody().path("RspCode").asText()).isEqualTo("02");
    }

    @Test
    void wrongChecksumMerchantAmountAndValidationAreRejectedCleanly() {
        var type = ticketType("VIP", 3);
        Long id = hold(type, 1);
        checkout(id);
        var notification = successParams(id);

        String tampered = signedQuery(notification).replace("vnp_Amount=10000000", "vnp_Amount=20000000");
        assertThat(queryJson(IPN, tampered).getBody().path("RspCode").asText()).isEqualTo("97");

        notification.put("vnp_TmnCode", "OTHER123");
        assertThat(notify(notification).getBody().path("RspCode").asText()).isEqualTo("97");

        notification.put("vnp_TmnCode", "TESTCODE");
        notification.put("vnp_Amount", "1");
        assertThat(notify(notification).getBody().path("RspCode").asText()).isEqualTo("04");

        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(tickets.count()).isZero();
        verifyNoInteractions(mail);

        users.save(User.builder().email("other@example.test").fullName("Other").passwordHash("unused").build());
        String other = jwt.generateAccessToken("other@example.test", "USER");
        assertThat(post("/api/payments/vnpay/orders/" + id + "/checkout", Map.of(), other).getStatusCode().value()).isEqualTo(403);
        assertThat(post("/api/payments/vnpay/orders/" + id + "/checkout", Map.of("bankCode", "../evil"), token).getStatusCode().value()).isEqualTo(400);
    }

    @Test
    void cancelledOrSuspectOrReusedTransactionBehavesSafely() {
        var type = ticketType("VIP", 3);
        Long first = hold(type, 1);
        Long second = hold(type, 1);
        checkout(first);
        checkout(second);

        var cancelled = successParams(first);
        cancelled.put("vnp_ResponseCode", "24");
        cancelled.put("vnp_TransactionStatus", "02");
        cancelled.put("vnp_TransactionNo", "0");
        assertThat(notify(cancelled).getBody().path("RspCode").asText()).isEqualTo("00");
        assertThat(orders.findById(first).orElseThrow().getStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(orders.findById(first).orElseThrow().getPaymentStatus()).isEqualTo(PaymentStatus.FAILED);

        var suspect = successParams(second);
        suspect.put("vnp_ResponseCode", "07");
        suspect.put("vnp_TransactionStatus", "07");
        assertThat(notify(suspect).getBody().path("RspCode").asText()).isEqualTo("00");
        assertThat(orders.findById(second).orElseThrow().getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
        assertThat(orders.findById(second).orElseThrow().getPaymentRef()).isNotBlank();
        assertThat(tickets.count()).isZero();
    }
}
