package huce.fit.ezticket_backend.service.payment;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import huce.fit.ezticket_backend.config.PayosProperties;
import huce.fit.ezticket_backend.config.VnpayProperties;
import huce.fit.ezticket_backend.controller.PaymentsController;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.CreatePaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PayosCheckoutResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.exception.GlobalExceptionHandler;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.service.PaymentsService;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RBucket;
import org.redisson.api.RedissonClient;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class PayosServiceUnitTest {

    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-12-07T14:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final LocalDateTime NOW = LocalDateTime.now(CLOCK);
    private static final String CHECKSUM_KEY = "unit-test-payos-checksum-key-123456";

    @Mock OrderRepository orders;
    @Mock OrderItemRepository items;
    @Mock TicketInventoryLock locks;
    @Mock PaymentTransactionService transactions;
    @Mock CheckoutDetailsStore detailsStore;
    @Mock PayosLinkStore linkStore;
    @Mock HttpClient httpClient;

    private final ObjectMapper mapper = new ObjectMapper();
    private PayosProperties payosProperties;
    private VnpayProperties vnpayProperties;
    private PayosGateway gateway;
    private PayosCheckoutService checkoutService;
    private PayosWebhookService webhookService;
    private PaymentsService paymentsService;
    private MockMvc mockMvc;

    private User buyer;
    private Order order;

    @BeforeEach
    void setup() {
        payosProperties = new PayosProperties();
        payosProperties.setEnabled(true);
        payosProperties.setClientId("client-id-test");
        payosProperties.setApiKey("api-key-test");
        payosProperties.setChecksumKey(CHECKSUM_KEY);
        payosProperties.setBaseUrl("https://api-merchant.payos.vn");
        payosProperties.setReturnUrl("http://localhost:8080/api/payments/payos/return");
        payosProperties.setCancelUrl("http://localhost:8080/api/payments/payos/return");
        payosProperties.setResultUrl("http://localhost:3000/payments/result");

        vnpayProperties = new VnpayProperties();
        vnpayProperties.setEnabled(false);

        gateway = new PayosGateway(payosProperties, mapper, CLOCK, httpClient);
        checkoutService = new PayosCheckoutService(
                orders, items, gateway, CLOCK, payosProperties, detailsStore, linkStore, locks, transactions);
        webhookService = new PayosWebhookService(
                gateway, orders, items, locks, transactions, detailsStore, linkStore);
        paymentsService = new PaymentsService(
                mock(MockPaymentService.class),
                mock(FreeOrderService.class),
                orders,
                mock(VnpayCheckoutService.class),
                mock(VnpayNotificationService.class),
                vnpayProperties,
                checkoutService,
                webhookService,
                payosProperties, new DemoPaymentPolicy(false));

        mockMvc = MockMvcBuilders.standaloneSetup(new PaymentsController(paymentsService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();

        buyer = User.builder()
                .id(1L)
                .email("buyer@example.test")
                .fullName("Buyer Test")
                .status(UserStatus.ACTIVE)
                .build();
        order = Order.builder()
                .id(42L)
                .user(buyer)
                .orderCode("ORD-42-PAYOS")
                .status(OrderStatus.HOLDING)
                .totalAmount(new BigDecimal("100000.00"))
                .holdExpiresAt(NOW.plusMinutes(10))
                .build();
    }

    @SuppressWarnings("unchecked")
    private HttpResponse<String> mockHttpResponse(int statusCode, String body) {
        HttpResponse<String> response = mock(HttpResponse.class);
        lenient().when(response.statusCode()).thenReturn(statusCode);
        lenient().when(response.body()).thenReturn(body);
        return response;
    }

    @Test
    void validateProperties_disabledGateway_acceptsIncompleteConfiguration() throws Exception {
        PayosProperties disabled = new PayosProperties();
        assertThat(disabled.isReady()).isFalse();
        assertThat(disabled.isConfigurationValid()).isTrue();
    }

    @Test
    void validateProperties_completeConfiguration_reportsReady() throws Exception {
        assertThat(payosProperties.isReady()).isTrue();
        assertThat(payosProperties.isConfigurationValid()).isTrue();
    }

    @Test
    void validateProperties_missingChecksumKey_returnsFalse() throws Exception {
        PayosProperties broken = new PayosProperties();
        broken.setEnabled(true);
        broken.setClientId("c");
        broken.setApiKey("a");
        broken.setChecksumKey("");
        assertThat(broken.isConfigurationValid()).isFalse();
    }

    @Test
    void amountInVnd_wholeAmount_returnsVnd() throws Exception {
        assertThat(PayosGateway.amountInVnd(new BigDecimal("50000.00"))).isEqualTo(50000L);
    }

    @Test
    void amountInVnd_belowMinimum_throwsPaymentException() throws Exception {
        assertThatThrownBy(() -> PayosGateway.amountInVnd(new BigDecimal("1000")))
                .isInstanceOf(PaymentException.class)
                .hasMessageContaining("2.000");
    }

    @Test
    void amountInVnd_fractionalAmount_throwsPaymentException() throws Exception {
        assertThatThrownBy(() -> PayosGateway.amountInVnd(new BigDecimal("5000.5")))
                .isInstanceOf(PaymentException.class);
    }

    @Test
    void buildDescription_longCode_limitsLengthTo25() throws Exception {
        assertThat(PayosGateway.buildDescription("ORD-VERY-LONG-1234567890-ABCDEFG")).hasSize(25);
    }

    @Test
    void createCheckout_newOrder_returnsAndCachesGatewayLink() throws Exception {
        when(orders.findByIdForUpdate(42L)).thenReturn(Optional.of(order));
        String payosJson = """
                {
                  "code": "00",
                  "desc": "success",
                  "data": {
                    "bin": "970422",
                    "accountNumber": "000123456789",
                    "accountName": "CONG TY EZTICKET",
                    "amount": 100000,
                    "description": "EZORD42PAYOS",
                    "orderCode": 42123456,
                    "currency": "VND",
                    "paymentLinkId": "pl-42",
                    "status": "PENDING",
                    "checkoutUrl": "https://pay.payos.vn/web/pl-42",
                    "qrCode": "000201010212..."
                  }
                }
                """;
        var createResponse = mockHttpResponse(200, payosJson);
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenReturn(createResponse);

        var auth = new UsernamePasswordAuthenticationToken("buyer@example.test", "pw");
        mockMvc.perform(post("/api/payments/payos/orders/42/checkout")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"buyerName":"Nguyen Van A","buyerEmail":"a@test.local","buyerPhone":"0901234567"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.bin").value("970422"))
                .andExpect(jsonPath("$.data.accountNumber").value("000123456789"))
                .andExpect(jsonPath("$.data.qrCode").value("000201010212..."))
                .andExpect(jsonPath("$.data.checkoutUrl").value("https://pay.payos.vn/web/pl-42"));

        assertThat(order.getPaymentMethod()).isEqualTo("PAYOS");
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PENDING);
        assertThat(order.getPaymentRequestRef()).startsWith("PAYOS");
        verify(detailsStore).save(eq(42L), any(CheckoutDetailsRequest.class));
        verify(linkStore).save(eq(42L), any(PayosCheckoutResponse.class), any(Duration.class));

        ArgumentCaptor<HttpRequest> reqCaptor = ArgumentCaptor.forClass(HttpRequest.class);
        verify(httpClient).send(reqCaptor.capture(), any());
        assertThat(reqCaptor.getValue().headers().firstValue("x-client-id")).contains("client-id-test");
        assertThat(reqCaptor.getValue().headers().firstValue("x-api-key")).contains("api-key-test");
    }

    @Test
    void createCheckout_existingVnpayRequest_rejectsSwitchAndPreservesReference() throws Exception {
        when(orders.findByIdForUpdate(42L)).thenReturn(Optional.of(order));
        order.setPaymentMethod("VNPAY");
        order.setPaymentRequestRef("EZ123");

        assertThatThrownBy(() -> checkoutService.create(42L, "buyer@example.test", null))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("errorCode", "PAYMENT_PROVIDER_LOCKED");
        assertThat(order.getPaymentRequestRef()).isEqualTo("EZ123");
        assertThat(order.getPaymentMethod()).isEqualTo("VNPAY");
        verify(httpClient, never()).send(any(), any());
    }

    @Test
    void createCheckout_lostPayosCache_preservesOriginalReferenceForWebhook() throws Exception {
        when(orders.findByIdForUpdate(42L)).thenReturn(Optional.of(order));
        order.setPaymentMethod("PAYOS");
        order.setPaymentRequestRef("PAYOS42123456");
        when(linkStore.get(42L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> checkoutService.create(42L, "buyer@example.test", null))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("errorCode", "PAYMENT_LINK_UNAVAILABLE");
        assertThat(order.getPaymentRequestRef()).isEqualTo("PAYOS42123456");
        verify(httpClient, never()).send(any(), any());
    }

    @Test
    void createCheckout_cachedLink_reusesLinkWithoutGatewayCall() throws Exception {
        when(orders.findByIdForUpdate(42L)).thenReturn(Optional.of(order));
        order.setPaymentMethod("PAYOS");
        order.setPaymentRequestRef("PAYOS42123456");
        order.setPaymentStatus(PaymentStatus.PENDING);
        long createdOrderCode = PayosCheckoutService.parsePayosOrderCode(order.getPaymentRequestRef());
        PayosCheckoutResponse cached = new PayosCheckoutResponse(
                42L, "ORD-42-PAYOS", createdOrderCode, "pl-42", "970422", "000123456789",
                "CONG TY EZTICKET", 100000L, "EZORD42PAYOS",
                "https://pay.payos.vn/web/pl-42", "000201010212...", NOW.plusMinutes(10).toString());
        when(linkStore.get(42L)).thenReturn(Optional.of(cached));

        PayosCheckoutResponse reused = checkoutService.create(42L, "buyer@example.test", new CreatePaymentRequest("vn", null));
        assertThat(reused).isEqualTo(cached);
        verify(httpClient, never()).send(any(), any());
    }

    @Test
    void payosWebhook_validSignature_appliesPaymentAndClearsCaches() throws Exception {
        order.setPaymentMethod("PAYOS");
        order.setPaymentRequestRef("PAYOS42555111");
        order.setPaymentRequestedAt(NOW.minusMinutes(1));

        ObjectNode webhookData = mapper.createObjectNode();
        webhookData.put("orderCode", 42555111L);
        webhookData.put("amount", 100000L);
        webhookData.put("description", "EZORD42PAYOS");
        webhookData.put("accountNumber", "000123456789");
        webhookData.put("reference", "FT26999");
        webhookData.put("transactionDateTime", "2026-12-07 20:59:00");
        webhookData.put("currency", "VND");
        webhookData.put("paymentLinkId", "pl-42");
        webhookData.put("code", "00");
        webhookData.put("desc", "success");
        String sig = PayosChecksum.signWebhookData(webhookData, CHECKSUM_KEY);

        ObjectNode body = mapper.createObjectNode();
        body.put("code", "00");
        body.put("desc", "success");
        body.put("success", true);
        body.set("data", webhookData);
        body.put("signature", sig);

        when(orders.findIdByPaymentRequestRef("PAYOS42555111")).thenReturn(Optional.of(42L));
        when(items.findTicketTypeIdsByOrderId(42L)).thenReturn(List.of(2L));
        when(detailsStore.get(42L)).thenReturn(Optional.empty());
        when(locks.withLocks(anyList(), any())).thenAnswer(inv -> ((Supplier<?>) inv.getArgument(1)).get());
        when(transactions.applyPayos(eq(42L), eq(List.of(2L)), eq(42555111L), eq(100000L), eq("FT26999"), any(), eq(true), eq(null)))
                .thenReturn(true, false);

        mockMvc.perform(post("/api/payments/payos/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        mockMvc.perform(post("/api/payments/payos/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        verify(detailsStore).remove(42L);
        verify(linkStore).remove(42L);
    }

    @Test
    void payosWebhook_tamperedSignature_returnsBadRequest() throws Exception {
        ObjectNode webhookData = mapper.createObjectNode();
        webhookData.put("orderCode", 42555111L);
        webhookData.put("amount", 100000L);
        webhookData.put("description", "EZORD42PAYOS");
        webhookData.put("accountNumber", "000123456789");
        webhookData.put("reference", "FT26999");
        webhookData.put("transactionDateTime", "2026-12-07 20:59:00");
        webhookData.put("currency", "VND");
        webhookData.put("paymentLinkId", "pl-42");
        webhookData.put("code", "00");
        webhookData.put("desc", "success");
        String sig = PayosChecksum.signWebhookData(webhookData, CHECKSUM_KEY);

        ObjectNode body = mapper.createObjectNode();
        body.put("code", "00");
        body.put("desc", "success");
        body.put("success", true);
        body.set("data", webhookData);
        body.put("signature", sig);
        body.put("signature", "tampered-signature");
        mockMvc.perform(post("/api/payments/payos/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(body)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVALID_PAYMENT_SIGNATURE"));
    }

    @Test
    void payosWebhook_dashboardTestPing_returnsAcknowledgement() throws Exception {
        ObjectNode pingData = mapper.createObjectNode();
        pingData.put("orderCode", 123L);
        pingData.put("amount", 3000L);
        pingData.put("code", "00");
        ObjectNode pingBody = mapper.createObjectNode();
        pingBody.put("code", "00");
        pingBody.put("success", true);
        pingBody.set("data", pingData);
        pingBody.put("signature", PayosChecksum.signWebhookData(pingData, CHECKSUM_KEY));
        when(orders.findIdByPaymentRequestRef("PAYOS123")).thenReturn(Optional.empty());

        mockMvc.perform(post("/api/payments/payos/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(pingBody)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    void getPaymentStatus_pendingPayosOrder_syncsPaidStatus() throws Exception {
        order.setPaymentMethod("PAYOS");
        order.setPaymentStatus(PaymentStatus.PENDING);
        order.setPaymentRequestRef("PAYOS42888999");
        order.setPaymentRequestedAt(NOW.minusMinutes(1));

        when(orders.findByIdWithUser(42L)).thenReturn(Optional.of(order));
        when(orders.findById(42L)).thenReturn(Optional.of(order));
        String statusJson = """
                {
                  "code": "00",
                  "desc": "success",
                  "data": {
                    "id": "pl-42",
                    "orderCode": 42888999,
                    "amount": 100000,
                    "amountPaid": 100000,
                    "amountRemaining": 0,
                    "status": "PAID",
                    "transactions": [
                      {
                        "reference": "FT-SYNC-01",
                        "amount": 100000,
                        "transactionDateTime": "2026-12-07T20:59:30+07:00"
                      }
                    ]
                  }
                }
                """;
        var statusResponse = mockHttpResponse(200, statusJson);
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenReturn(statusResponse);
        when(items.findTicketTypeIdsByOrderId(42L)).thenReturn(List.of(2L));
        when(locks.withLocks(anyList(), any())).thenAnswer(inv -> ((Supplier<?>) inv.getArgument(1)).get());
        when(transactions.applyPayos(eq(42L), eq(List.of(2L)), eq(42888999L), eq(100000L), eq("FT-SYNC-01"), any(), eq(true), eq(null)))
                .thenAnswer(inv -> {
                    order.setStatus(OrderStatus.PAID);
                    order.setPaymentStatus(PaymentStatus.SUCCEEDED);
                    return true;
                });

        var auth = new UsernamePasswordAuthenticationToken("buyer@example.test", "pw");
        mockMvc.perform(get("/api/payments/orders/42").principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.orderStatus").value("PAID"))
                .andExpect(jsonPath("$.data.paymentStatus").value("SUCCEEDED"));
    }

    @Test
    void getPaymentConfig_onlyPayosEnabled_returnsGatewayFlags() throws Exception {
        mockMvc.perform(get("/api/payments/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.vnpayEnabled").value(false))
                .andExpect(jsonPath("$.data.payosEnabled").value(true));
    }

    @Test
    void payosReturn_knownOrderCode_redirectsToFrontend() throws Exception {
        when(orders.findIdByPaymentRequestRef("PAYOS42888999")).thenReturn(Optional.of(42L));
        mockMvc.perform(get("/api/payments/payos/return").param("orderCode", "42888999"))
                .andExpect(status().isSeeOther())
                .andExpect(header().string("Location", "http://localhost:3000/payments/result?order=42&provider=payos"));
    }

    @Test
    void saveLink_validLink_storesLinkWithTtl() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        @SuppressWarnings("unchecked")
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("payos:link:42")).thenReturn(bucket);
        PayosLinkStore store = new PayosLinkStore(redisson);
        PayosCheckoutResponse link = new PayosCheckoutResponse(
                42L, "ORD-42", 42123456L, "pl", "970422", "123", "OWNER",
                50000L, "EZORD42", "https://pay.payos.vn", "qr", NOW.plusMinutes(5).toString());

        store.save(42L, link, Duration.ofMinutes(10));
        verify(bucket).set(link, Duration.ofMinutes(10));
    }

    @Test
    void getLink_cachedLink_returnsLink() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        @SuppressWarnings("unchecked")
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("payos:link:42")).thenReturn(bucket);
        PayosLinkStore store = new PayosLinkStore(redisson);
        PayosCheckoutResponse link = new PayosCheckoutResponse(
                42L, "ORD-42", 42123456L, "pl", "970422", "123", "OWNER",
                50000L, "EZORD42", "https://pay.payos.vn", "qr", NOW.plusMinutes(5).toString());
        when(bucket.get()).thenReturn(link);
        assertThat(store.get(42L)).contains(link);
    }

    @Test
    void removeLink_existingOrder_deletesBucket() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        @SuppressWarnings("unchecked")
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("payos:link:42")).thenReturn(bucket);
        PayosLinkStore store = new PayosLinkStore(redisson);
        store.remove(42L);
        verify(bucket).delete();
        verify(redisson, never()).getBucket("payos:link:null");
    }
}
