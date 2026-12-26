package huce.fit.ezticket_backend.service.payment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.config.VnpayProperties;
import huce.fit.ezticket_backend.controller.PaymentsController;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.CreatePaymentRequest;
import huce.fit.ezticket_backend.dto.payment.VnpayIpnResponse;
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
import java.math.BigDecimal;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RBucket;
import org.redisson.api.RedissonClient;
import org.redisson.client.codec.StringCodec;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

@ExtendWith(MockitoExtension.class)
class VnpayServiceUnitTest {
    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-12-06T09:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final LocalDateTime NOW = LocalDateTime.now(CLOCK);
    private static final String SECRET = "unit-test-vnpay-secret-key-123456";

    @Mock OrderRepository orders;
    @Mock OrderItemRepository items;
    @Mock TicketInventoryLock locks;
    @Mock PaymentTransactionService transactions;
    @Mock RedissonClient redisson;
    @Mock RBucket<Object> bucket;

    private VnpayProperties properties;
    private VnpayGateway gateway;
    private CheckoutDetailsStore detailsStore;
    private VnpayNotificationService notificationService;
    private VnpayCheckoutService checkoutService;
    private PaymentsService paymentsService;
    private MockMvc mockMvc;

    private User buyer;
    private Order order;

    @BeforeEach
    void setup() {
        properties = new VnpayProperties();
        properties.setEnabled(true);
        properties.setTmnCode("TESTCODE");
        properties.setHashSecret(SECRET);
        properties.setPayUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html");
        properties.setReturnUrl("http://localhost:8080/api/payments/vnpay/return");
        properties.setResultUrl("http://localhost:3000/payments/result");
        properties.setAllowReturnConfirm(false);

        gateway = new VnpayGateway(properties, CLOCK);
        detailsStore = new CheckoutDetailsStore(redisson, new ObjectMapper());
        notificationService = new VnpayNotificationService(
                gateway, orders, items, locks, transactions, detailsStore);
        checkoutService = new VnpayCheckoutService(
                orders, gateway, CLOCK, properties, detailsStore, notificationService);
        paymentsService = new PaymentsService(
                mock(MockPaymentService.class),
                mock(FreeOrderService.class),
                orders,
                checkoutService,
                notificationService,
                properties);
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
                .orderCode("ORD-42")
                .status(OrderStatus.HOLDING)
                .totalAmount(new BigDecimal("100000.00"))
                .holdExpiresAt(NOW.plusMinutes(10))
                .build();
    }

    private MultiValueMap<String, String> signedCallback(String txnRef, String amount, String code, String txStatus) {
        Map<String, String> fields = new TreeMap<>();
        fields.put("vnp_TmnCode", "TESTCODE");
        fields.put("vnp_Amount", amount);
        if (txnRef != null) fields.put("vnp_TxnRef", txnRef);
        fields.put("vnp_ResponseCode", code);
        fields.put("vnp_TransactionStatus", txStatus);
        fields.put("vnp_TransactionNo", "00".equals(code) ? "10000042" : "0");
        fields.put("vnp_CurrCode", "VND");
        fields.put("vnp_PayDate", NOW.format(VnpayGateway.DATE));
        fields.put("vnp_SecureHash", VnpayChecksum.sign(fields, SECRET));
        MultiValueMap<String, String> map = new LinkedMultiValueMap<>();
        fields.forEach(map::add);
        return map;
    }

    @Test
    void validateProperties_completeConfiguration_reportsReady() throws Exception {
        assertThat(properties.isReady()).isTrue();
    }

    @Test
    void validateProperties_shortTmnCode_returnsFalse() throws Exception {
        properties.setTmnCode("SHORT");
        assertThat(properties.isConfigurationValid()).isFalse();
    }

    @Test
    void validateProperties_untrustedReturnUrl_returnsFalse() throws Exception {
        properties.setReturnUrl("http://evil.example.com/return");
        assertThat(properties.isConfigurationValid()).isFalse();
    }

    @Test
    void validateProperties_disabledGateway_acceptsInvalidConfiguration() throws Exception {
        properties.setTmnCode("SHORT");
        properties.setReturnUrl("http://evil.example.com/return");
        properties.setEnabled(false);
        assertThat(properties.isConfigurationValid()).isTrue();
        assertThat(properties.isReady()).isFalse();
    }

    @Test
    void createCheckout_validDetails_returnsSignedUrlAndCachesDetails() throws Exception {
        when(orders.findByIdForUpdate(42L)).thenReturn(Optional.of(order));
        when(redisson.getBucket(CheckoutDetailsStore.key(42L), StringCodec.INSTANCE)).thenReturn(bucket);

        var req = new CreatePaymentRequest(
                "NCB",
                "vn",
                null,
                "Nguyen Van A",
                "ticket@example.test",
                "0901234567",
                null,
                List.of("Guest One"));

        var res1 = checkoutService.create(42L, "buyer@example.test", req, "0:0:0:0:0:0:0:1");
        assertThat(res1.paymentRequestRef()).matches("EZ[A-Fa-f0-9]{32}");
        assertThat(order.getPaymentMethod()).isEqualTo("VNPAY");
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PENDING);
        verify(bucket).set(any(String.class), any());

        String query = URI.create(res1.paymentUrl()).getRawQuery();
        Map<String, String> parsed = new TreeMap<>();
        for (String pair : query.split("&")) {
            String[] parts = pair.split("=", 2);
            parsed.put(
                    URLDecoder.decode(parts[0], StandardCharsets.UTF_8),
                    URLDecoder.decode(parts[1], StandardCharsets.UTF_8));
        }
        assertThat(parsed)
                .containsEntry("vnp_Amount", "10000000")
                .containsEntry("vnp_BankCode", "NCB")
                .containsEntry("vnp_IpAddr", "127.0.0.1")
                .containsEntry("vnp_ReturnUrl", "http://localhost:8080/api/payments/vnpay/return");
        assertThat(VnpayChecksum.matches(parsed, SECRET, parsed.get("vnp_SecureHash"))).isTrue();
    }

    @Test
    void createCheckout_repeatedRequest_reusesPaymentReference() throws Exception {
        when(orders.findByIdForUpdate(42L)).thenReturn(Optional.of(order));
        var res1 = checkoutService.create(42L, "buyer@example.test", null, "127.0.0.1");
        var res2 = checkoutService.create(42L, "buyer@example.test", null, "192.168.1.10, 10.0.0.1");

        assertThat(res1.paymentRequestRef()).matches("EZ[A-Fa-f0-9]{32}").isEqualTo(res2.paymentRequestRef());
    }

    @Test
    void createCheckout_existingReferenceWithoutTimestamp_backfillsRequestTime() {
        // Arrange
        order.setPaymentMethod("VNPAY");
        order.setPaymentRequestRef("EZ123");
        order.setPaymentRequestedAt(null);
        when(orders.findByIdForUpdate(42L)).thenReturn(Optional.of(order));

        // Act
        var result = checkoutService.create(42L, "buyer@example.test", null, "127.0.0.1");

        // Assert
        assertThat(result.paymentRequestRef()).isEqualTo("EZ123");
        assertThat(order.getPaymentRequestedAt()).isEqualTo(NOW.withNano(0));
    }

    @Test
    void createCheckout_existingPayosRequest_rejectsSwitchAndPreservesReference() {
        // Arrange
        order.setPaymentMethod("PAYOS");
        order.setPaymentRequestRef("PAYOS42123456");
        order.setPaymentRequestedAt(NOW.minusMinutes(1));
        when(orders.findByIdForUpdate(42L)).thenReturn(Optional.of(order));

        assertThatThrownBy(() -> checkoutService.create(42L, "buyer@example.test", null, "127.0.0.1"))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("errorCode", "PAYMENT_PROVIDER_LOCKED");
        assertThat(order.getPaymentRequestRef()).isEqualTo("PAYOS42123456");
        assertThat(order.getPaymentMethod()).isEqualTo("PAYOS");
        assertThat(order.getPaymentRequestedAt()).isEqualTo(NOW.minusMinutes(1));
    }

    @Test
    void verifyCallback_validSignature_returnsVerifiedPayment() throws Exception {
        var valid = signedCallback("EZ123", "10000000", "00", "00");
        var verified = gateway.verify(valid);
        assertThat(verified.successful()).isTrue();
        assertThat(verified.paymentReference()).isEqualTo("VNPAY:10000042");
    }

    @Test
    void verifyCallback_tamperedAmount_throwsInvalidSignature() throws Exception {
        var valid = signedCallback("EZ123", "10000000", "00", "00");
        var tampered = new LinkedMultiValueMap<>(valid);
        tampered.set("vnp_Amount", "100");
        assertThatThrownBy(() -> gateway.verify(tampered))
                .isInstanceOf(PaymentException.class)
                .extracting("errorCode")
                .isEqualTo("INVALID_PAYMENT_SIGNATURE");
    }

    @Test
    void verifyCallback_duplicateParameter_throwsInvalidNotification() throws Exception {
        var valid = signedCallback("EZ123", "10000000", "00", "00");
        var duplicateParam = new LinkedMultiValueMap<>(valid);
        duplicateParam.add("vnp_Amount", "10000000");
        assertThatThrownBy(() -> gateway.verify(duplicateParam))
                .isInstanceOf(PaymentException.class)
                .extracting("errorCode")
                .isEqualTo("INVALID_PAYMENT_NOTIFICATION");
    }

    @Test
    void notify_validPayment_appliesLockedTransactionAndClearsDetails() throws Exception {
        order.setPaymentRequestRef("EZ123");
        when(orders.findIdByPaymentRequestRef("EZ123")).thenReturn(Optional.of(42L));
        when(items.findTicketTypeIdsByOrderId(42L)).thenReturn(List.of(2L));
        when(redisson.getBucket(CheckoutDetailsStore.key(42L), StringCodec.INSTANCE)).thenReturn(bucket);
        when(bucket.get()).thenReturn(
                "{\"buyerName\":\"Nguyen A\",\"buyerEmail\":\"a@b.vn\",\"buyerPhone\":null,\"buyerAddress\":null,\"holderNames\":[\"H1\"]}");
        when(locks.withLocks(eq(List.of(2L)), any())).thenAnswer(inv -> {
            Supplier<?> supplier = inv.getArgument(1);
            return supplier.get();
        });
        when(transactions.apply(eq(42L), eq(List.of(2L)), any(), any(CheckoutDetailsRequest.class)))
                .thenReturn(VnpayIpnResponse.accepted());

        var res = notificationService.notify(signedCallback("EZ123", "10000000", "00", "00"));
        assertThat(res.responseCode()).isEqualTo("00");
        verify(bucket).delete();
    }

    @Test
    void notify_invalidSignature_returnsSignatureErrorCode() throws Exception {
        var badSig = signedCallback("EZ123", "10000000", "00", "00");
        badSig.set("vnp_SecureHash", "0".repeat(128));
        assertThat(notificationService.notify(badSig).responseCode()).isEqualTo("97");
    }

    @Test
    void vnpayReturn_confirmationDisabled_redirectsWithoutPaymentMutation() throws Exception {
        order.setPaymentRequestRef("EZ123");
        order.setPaymentStatus(PaymentStatus.PENDING);
        when(orders.findByPaymentRequestRef("EZ123")).thenReturn(Optional.of(order));

        // 1) Read-only when allowReturnConfirm=false
        var params = signedCallback("EZ123", "10000000", "00", "00");
        mockMvc.perform(get("/api/payments/vnpay/return").params(params).accept(MediaType.TEXT_HTML))
                .andExpect(status().isSeeOther())
                .andExpect(header().string("Location", "http://localhost:3000/payments/result?order=42"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"));
        verify(locks, never()).withLocks(anyList(), any());
        org.mockito.Mockito.verifyNoInteractions(transactions);
    }

    @Test
    void vnpayReturn_confirmationEnabled_confirmsPayment() throws Exception {
        when(orders.findByPaymentRequestRef("EZ123")).thenReturn(Optional.of(order));
        order.setPaymentRequestRef("EZ123");
        order.setPaymentStatus(PaymentStatus.PENDING);
        var params = signedCallback("EZ123", "10000000", "00", "00");
        properties.setAllowReturnConfirm(true);
        when(orders.findIdByPaymentRequestRef("EZ123")).thenReturn(Optional.of(42L));
        when(items.findTicketTypeIdsByOrderId(42L)).thenReturn(List.of(2L));
        when(redisson.getBucket(CheckoutDetailsStore.key(42L), StringCodec.INSTANCE)).thenReturn(bucket);
        when(locks.withLocks(eq(List.of(2L)), any())).thenReturn(VnpayIpnResponse.accepted());
        when(orders.findById(42L)).thenReturn(Optional.of(order));

        mockMvc.perform(get("/api/payments/vnpay/return").params(params).accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.orderId").value(42));
        verify(locks).withLocks(eq(List.of(2L)), any());
    }

    @Test
    void vnpayReturn_confirmationRetry_returnsConflict() throws Exception {
        when(orders.findByPaymentRequestRef("EZ123")).thenReturn(Optional.of(order));
        order.setPaymentRequestRef("EZ123");
        order.setPaymentStatus(PaymentStatus.PENDING);
        var params = signedCallback("EZ123", "10000000", "00", "00");
        properties.setAllowReturnConfirm(true);
        when(orders.findIdByPaymentRequestRef("EZ123")).thenReturn(Optional.of(42L));
        when(items.findTicketTypeIdsByOrderId(42L)).thenReturn(List.of(2L));
        when(redisson.getBucket(CheckoutDetailsStore.key(42L), StringCodec.INSTANCE)).thenReturn(bucket);
        when(locks.withLocks(eq(List.of(2L)), any())).thenReturn(VnpayIpnResponse.retry());
        mockMvc.perform(get("/api/payments/vnpay/return").params(params).accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("PAYMENT_CONFIRM_FAILED"));
    }

    @Test
    void getPaymentConfig_vnpayEnabled_returnsEnabledFlag() throws Exception {
        mockMvc.perform(get("/api/payments/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.vnpayEnabled").value(true));
    }

    @Test
    void vnpayCheckout_validRequest_returnsPaymentUrl() throws Exception {
        when(orders.findByIdForUpdate(42L)).thenReturn(Optional.of(order));
        var auth = new UsernamePasswordAuthenticationToken("buyer@example.test", null, List.of());
        mockMvc.perform(post("/api/payments/vnpay/orders/42/checkout")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bankCode\":\"NCB\",\"locale\":\"vn\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentUrl").isNotEmpty());
    }

    @Test
    void notify_missingReference_skipsPayment() throws Exception {
        var result = notificationService.notify(signedCallback(null, "10000000", "00", "00"));
        assertThat(result.responseCode()).isNotEqualTo("00");
        org.mockito.Mockito.verifyNoInteractions(transactions, orders);
    }

    @Test
    void notify_unknownReference_skipsPayment() throws Exception {
        var result = notificationService.notify(signedCallback("EZ123", "10000000", "00", "00"));
        assertThat(result.responseCode()).isEqualTo("01");
        org.mockito.Mockito.verifyNoInteractions(transactions);
    }
}
