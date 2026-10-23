package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import huce.fit.ezticket_backend.service.payment.VnpayChecksum;
import huce.fit.ezticket_backend.service.qr.QrPayloadCodec;
import huce.fit.ezticket_backend.support.PaymentTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import java.net.URLDecoder;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PaymentIntegrationTest extends PaymentTestSupport {
    @Autowired QrPayloadCodec qr;

    @Test void browserHtmlReturnRedirectsToFrontendButNeverMarksAnOrderPaid() {
        long id = hold(ticketType("VIP", 3), 1);
        checkout(id);
        var headers = new org.springframework.http.HttpHeaders();
        headers.setAccept(List.of(org.springframework.http.MediaType.TEXT_HTML));
        var uri = URI.create(rest.getRootUri() + "/api/v1/payments/vnpay/return?" + signedQuery(success(id)));
        var response = rest.exchange(uri, org.springframework.http.HttpMethod.GET,
                new org.springframework.http.HttpEntity<>(headers), String.class);
        assertThat(response.getStatusCode().value()).isEqualTo(303);
        assertThat(response.getHeaders().getLocation()).hasToString("http://localhost:3000/payments/result?order=" + id);
        assertThat(response.getHeaders().getFirst("Referrer-Policy")).isEqualTo("no-referrer");
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(tickets.count()).isZero();
    }

    @Test void unsignedBrowserReturnDoesNotRedirectOrShowSuccess() {
        var headers = new org.springframework.http.HttpHeaders();
        headers.setAccept(List.of(org.springframework.http.MediaType.TEXT_HTML));
        var response = rest.exchange("/api/v1/payments/vnpay/return?vnp_TxnRef=forged", org.springframework.http.HttpMethod.GET,
                new org.springframework.http.HttpEntity<>(headers), String.class);
        assertThat(response.getStatusCode().value()).isEqualTo(400);
        assertThat(response.getHeaders().getLocation()).isNull();
        assertThat(response.getBody()).contains("Không xác thực").doesNotContain("forged");
    }

    @Test
    void checkoutUsesServerAmountAndUniqueReusableRequestReference() {
        Long id = hold(ticketType("VIP", 4), 2);
        var data = checkout(id);
        var again = checkout(id);
        assertThat(data.path("paymentRequestRef").asText()).matches("EZ[A-Fa-f0-9]{32}")
                .isEqualTo(again.path("paymentRequestRef").asText());
        String rawQuery = URI.create(data.path("paymentUrl").asText()).getRawQuery();
        Map<String, String> params = new HashMap<>();
        for (String pair : rawQuery.split("&")) {
            String[] parts = pair.split("=", 2);
            params.put(URLDecoder.decode(parts[0], StandardCharsets.UTF_8), URLDecoder.decode(parts[1], StandardCharsets.UTF_8));
        }
        assertThat(params).containsEntry("vnp_Amount", "20000000").containsEntry("vnp_Version", "2.1.0")
                .containsEntry("vnp_TmnCode", "TESTCODE").containsEntry("vnp_CurrCode", "VND");
        assertThat(VnpayChecksum.matches(params, SECRET, params.get("vnp_SecureHash"))).isTrue();
        var order = orders.findById(id).orElseThrow();
        assertThat(params.get("vnp_ExpireDate")).isEqualTo(order.getHoldExpiresAt().format(VN_DATE));
        assertThat(order.getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PENDING);
        assertThat(tickets.count()).isZero();
    }

    @Test
    void successfulIpnCommitsOrderStockAndUuidTicketsTogetherThenRunsDocuments() {
        var type = ticketType("VIP", 2);
        Long id = hold(type, 2);
        checkout(id);
        doAnswer(call -> {
            assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.PAID);
            assertThat(tickets.findByOrderId(id)).hasSize(2);
            return new byte[] { 1 };
        }).when(pdf).generatePdf(anyLong());
        var response = notify(success(id));
        assertThat(responseCode(response)).isEqualTo("00");
        assertThat(response.getBody().has("success")).isFalse();
        var order = orders.findById(id).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(order.getPaymentRef()).isEqualTo("VNPAY:" + (10000000 + id));
        assertThat(order.getPaidAt()).isNotNull();
        var persistedType = types.findById(type.getId()).orElseThrow();
        assertThat(persistedType.getSoldQuantity()).isEqualTo(2);
        assertThat(persistedType.getStatus()).isEqualTo(TicketTypeStatus.SOLD_OUT);
        var issued = tickets.findByOrderId(id);
        assertThat(issued).hasSize(2);
        assertThat(issued.stream().map(t -> UUID.fromString(t.getTicketCode())).distinct()).hasSize(2);
        for (var ticket : issued) assertThat(qr.verify(ticket.getQrPayload() + "." + ticket.getQrSignature()).signatureValid()).isTrue();
        assertThat(redisson.getBucket(ReservationStore.key(id)).isExists()).isFalse();
        awaitTicketWorkers();
        verify(pdf, times(2)).generatePdf(anyLong());
        verify(mail, times(1)).sendOrderConfirmation(eq(id), anyList());
    }

    @Test
    void multipleTiersAreAllPaidAndIssuedAtSnapshotPrices() {
        var first = ticketType("VIP", 4);
        var second = ticketType("Standard", 4);
        Long id = hold(List.of(Map.of("ticketTypeId", first.getId(), "quantity", 2),
                Map.of("ticketTypeId", second.getId(), "quantity", 3)));
        checkout(id);
        // Changing the current catalog price must not change the signed order amount.
        first.setPrice(new java.math.BigDecimal("900000"));
        types.save(first);
        assertThat(responseCode(notify(success(id)))).isEqualTo("00");
        assertThat(types.findById(first.getId()).orElseThrow().getSoldQuantity()).isEqualTo(2);
        assertThat(types.findById(second.getId()).orElseThrow().getSoldQuantity()).isEqualTo(3);
        assertThat(tickets.findByOrderId(id)).hasSize(5);
        assertThat(orders.findById(id).orElseThrow().getTotalAmount()).isEqualByComparingTo("500000");
    }

    @Test
    void callbackReplayDoesNotSellOrIssueAgain() {
        var type = ticketType("VIP", 3);
        Long id = hold(type, 2);
        checkout(id);
        Map<String, String> notification = success(id);
        assertThat(responseCode(notify(notification))).isEqualTo("00");
        assertThat(responseCode(notify(notification))).isEqualTo("02");
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(2);
        assertThat(tickets.findByOrderId(id)).hasSize(2);
        awaitTicketWorkers();
        verify(mail, times(1)).sendOrderConfirmation(eq(id), anyList());
    }

    @Test
    void wrongChecksumMerchantAndAmountLeaveOrderUnchanged() {
        var type = ticketType("VIP", 3);
        Long id = hold(type, 1);
        checkout(id);
        Map<String, String> notification = success(id);
        String query = signedQuery(notification).replace("vnp_Amount=10000000", "vnp_Amount=20000000");
        assertThat(responseCode(query(IPN, query))).isEqualTo("97");
        notification.put("vnp_TmnCode", "OTHER123");
        assertThat(responseCode(notify(notification))).isEqualTo("97");
        notification.put("vnp_TmnCode", "TESTCODE");
        notification.put("vnp_Amount", "1");
        assertThat(responseCode(notify(notification))).isEqualTo("04");
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(tickets.count()).isZero();
        verifyNoInteractions(mail);
    }

    @Test
    void malformedOrDuplicatedCallbackFieldsAreRejected() {
        Long id = hold(ticketType("VIP", 3), 1);
        checkout(id);
        Map<String, String> notification = success(id);
        assertThat(responseCode(query(IPN, signedQuery(notification) + "&vnp_Amount=1"))).isEqualTo("99");
        notification.put("vnp_PayDate", "20260230080000");
        assertThat(responseCode(notify(notification))).isEqualTo("99");
        notification.remove("vnp_ResponseCode");
        assertThat(responseCode(notify(notification))).isEqualTo("99");
        assertThat(tickets.count()).isZero();
    }

    @Test
    void unknownReferenceIsNotFound() {
        Long id = hold(ticketType("VIP", 3), 1);
        checkout(id);
        Map<String, String> notification = success(id);
        notification.put("vnp_TxnRef", "UNKNOWN123");
        assertThat(responseCode(notify(notification))).isEqualTo("01");
    }

    @Test
    void bothProviderSuccessCodesAreRequiredAndFailedPaymentReleasesHold() {
        var type = ticketType("Last", 1);
        Long id = hold(type, 1);
        checkout(id);
        var notification = success(id);
        notification.put("vnp_TransactionStatus", "02");
        notification.put("vnp_TransactionNo", "0");
        assertThat(responseCode(notify(notification))).isEqualTo("00");
        assertThat(responseCode(notify(notification))).isEqualTo("02");
        var order = orders.findById(id).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.FAILED);
        assertThat(order.getPaymentRef()).isNull();
        assertThat(tickets.count()).isZero();
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(redisson.getBucket(ReservationStore.key(id)).isExists()).isFalse();
        assertThat(hold(type, 1)).isNotNull();
    }

    @Test
    void expiredPaidHoldIsRecordedForReviewWithoutTakingAnotherBuyersStock() {
        var type = ticketType("Last", 1);
        Long expired = hold(type, 1);
        checkout(expired);
        var notification = success(expired);
        jdbc.update("update orders set hold_expires_at = CURRENT_TIMESTAMP - interval '1 hour' where id = ?", expired);
        Long active = hold(type, 1);
        assertThat(responseCode(notify(notification))).isEqualTo("00");
        var order = orders.findById(expired).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.EXPIRED);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
        assertThat(order.getPaymentRef()).isNotBlank();
        assertThat(orders.findById(active).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(tickets.count()).isZero();
        assertThat(responseCode(notify(notification))).isEqualTo("02");
        verifyNoInteractions(mail);
    }

    @Test
    void successfulCallbackAfterFailureIsReviewedRatherThanLosingPayment() {
        Long id = hold(ticketType("VIP", 3), 1);
        checkout(id);
        var failed = success(id);
        failed.put("vnp_ResponseCode", "24");
        failed.put("vnp_TransactionStatus", "02");
        failed.put("vnp_TransactionNo", "0");
        assertThat(responseCode(notify(failed))).isEqualTo("00");
        assertThat(responseCode(notify(success(id)))).isEqualTo("00");
        assertThat(orders.findById(id).orElseThrow().getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
        assertThat(tickets.count()).isZero();
    }

    @Test
    void providerTransactionCannotBeReusedForAnotherOrder() {
        var type = ticketType("VIP", 3);
        Long first = hold(type, 1);
        Long second = hold(type, 1);
        checkout(first);
        checkout(second);
        assertThat(responseCode(notify(success(first)))).isEqualTo("00");
        var forgedReplay = success(second);
        forgedReplay.put("vnp_TransactionNo", Long.toString(10000000 + first));
        assertThat(responseCode(notify(forgedReplay))).isEqualTo("99");
        assertThat(orders.findById(second).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(tickets.count()).isEqualTo(1);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(1);
    }

    @Test
    void browserReturnVerifiesSignatureButNeverFulfillsAnOrder() {
        var type = ticketType("VIP", 3);
        Long id = hold(type, 1);
        checkout(id);
        var parameters = success(id);
        var response = query("/api/v1/payments/vnpay/return", signedQuery(parameters));
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody().path("data").path("paymentStatus").asText()).isEqualTo("PENDING");
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(tickets.count()).isZero();
        var bad = query("/api/v1/payments/vnpay/return", signedQuery(parameters).replace("vnp_Amount=10000000", "vnp_Amount=1"));
        assertThat(bad.getStatusCode().value()).isEqualTo(400);
    }

    @Test
    void checkoutAndStatusEnforceOwnerAndRejectExpiredOrders() {
        Long id = hold(ticketType("VIP", 3), 1);
        String path = "/api/v1/payments/vnpay/orders/" + id + "/checkout";
        assertThat(post(path, Map.of(), null).getStatusCode().value()).isEqualTo(401);
        users.save(huce.fit.ezticket_backend.entity.User.builder().email("other@example.test")
                .fullName("Other buyer").passwordHash("unused").build());
        String other = jwt.generateAccessToken("other@example.test", "USER");
        assertThat(post(path, Map.of(), other).getStatusCode().value()).isEqualTo(403);
        assertThat(get("/api/v1/payments/orders/" + id, other).getStatusCode().value()).isEqualTo(403);
        assertThat(get("/api/v1/payments/orders/" + id, token).getStatusCode().value()).isEqualTo(200);
        assertThat(post(path, Map.of("bankCode", "../evil", "locale", "xx"), token).getStatusCode().value()).isEqualTo(400);
        jdbc.update("update orders set hold_expires_at = CURRENT_TIMESTAMP - interval '1 hour' where id = ?", id);
        assertThat(post(path, Map.of(), token).getStatusCode().value()).isEqualTo(409);
    }

    @Test
    void paymentBeforeCheckoutTimeIsNotAccepted() {
        Long id = hold(ticketType("VIP", 3), 1);
        checkout(id);
        var parameters = success(id);
        parameters.put("vnp_PayDate", orders.findById(id).orElseThrow().getPaymentRequestedAt().minusSeconds(1).format(VN_DATE));
        assertThat(responseCode(notify(parameters))).isEqualTo("99");
        assertThat(tickets.count()).isZero();
    }

    @Test
    void chargedButSuspectedTransactionIsKeptForReviewWithoutIssuingTickets() {
        var type = ticketType("VIP", 3);
        Long id = hold(type, 1);
        checkout(id);
        var notification = success(id);
        notification.put("vnp_ResponseCode", "07");
        notification.put("vnp_TransactionStatus", "07");
        assertThat(responseCode(notify(notification))).isEqualTo("00");
        var order = orders.findById(id).orElseThrow();
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
        assertThat(order.getPaymentRef()).isNotBlank();
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(tickets.count()).isZero();
        assertThat(responseCode(notify(notification))).isEqualTo("02");
    }
}
