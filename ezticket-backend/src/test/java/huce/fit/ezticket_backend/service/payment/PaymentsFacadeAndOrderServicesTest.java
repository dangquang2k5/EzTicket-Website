package huce.fit.ezticket_backend.service.payment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.config.PayosProperties;
import huce.fit.ezticket_backend.config.VnpayProperties;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.CheckoutResponse;
import huce.fit.ezticket_backend.dto.payment.CreatePaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.dto.payment.PayosCheckoutResponse;
import huce.fit.ezticket_backend.dto.payment.PayosWebhookResponse;
import huce.fit.ezticket_backend.dto.payment.VnpayIpnResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.service.PaymentsService;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import java.math.BigDecimal;
import java.net.URI;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatus;
import org.springframework.util.LinkedMultiValueMap;

class PaymentsFacadeAndOrderServicesTest {

    @SuppressWarnings("unchecked")
    private static TicketInventoryLock passthroughLocks() {
        TicketInventoryLock locks = mock(TicketInventoryLock.class);
        when(locks.withLocks(any(), any())).thenAnswer(inv -> ((Supplier<?>) inv.getArgument(1)).get());
        return locks;
    }

    @Test
    void freeOrderAndMockPaymentServices_validateMissingOrderAndLockBeforeTx() {
        OrderItemRepository items = mock(OrderItemRepository.class);
        TicketInventoryLock locks = passthroughLocks();
        PaymentTransactionService transactions = mock(PaymentTransactionService.class);

        FreeOrderService freeService = new FreeOrderService(items, locks, transactions);
        MockPaymentService mockService = new MockPaymentService(items, locks, transactions);

        when(items.findTicketTypeIdsByOrderId(404L)).thenReturn(List.of());
        assertThatThrownBy(() -> freeService.confirm(404L, "u@test.local"))
                .isInstanceOf(PaymentException.class)
                .extracting("httpStatus")
                .isEqualTo(HttpStatus.NOT_FOUND);
        assertThatThrownBy(() -> mockService.confirm(404L, "u@test.local", false, "QRPAY"))
                .isInstanceOf(PaymentException.class)
                .extracting("httpStatus")
                .isEqualTo(HttpStatus.NOT_FOUND);

        List<Long> ids = List.of(10L, 11L);
        when(items.findTicketTypeIdsByOrderId(9L)).thenReturn(ids);
        PaymentStatusResponse paid = new PaymentStatusResponse(
                9L, "ORD-9", OrderStatus.PAID, PaymentStatus.SUCCEEDED, BigDecimal.ZERO, "ok");
        when(transactions.confirmFree(9L, ids, "u@test.local", null)).thenReturn(paid);
        when(transactions.confirmMock(9L, ids, "u@test.local", false, "PAYOS", null)).thenReturn(paid);

        assertThat(freeService.confirm(9L, "u@test.local")).isSameAs(paid);
        assertThat(mockService.confirm(9L, "u@test.local", false, "PAYOS")).isSameAs(paid);
        verify(locks, times(2)).withLocks(eq(ids), any());
    }

    @Test
    void paymentsService_checksAuthMethodsPayosNullAndDelegatesVnpayAndPayos() {
        MockPaymentService mockPayments = mock(MockPaymentService.class);
        FreeOrderService freeOrders = mock(FreeOrderService.class);
        OrderRepository orderRepository = mock(OrderRepository.class);
        VnpayCheckoutService vnpayCheckout = mock(VnpayCheckoutService.class);
        VnpayNotificationService vnpayNotifications = mock(VnpayNotificationService.class);
        VnpayProperties vnpayProps = new VnpayProperties();
        PayosCheckoutService payosCheckout = mock(PayosCheckoutService.class);
        PayosWebhookService payosWebhooks = mock(PayosWebhookService.class);
        PayosProperties payosProps = new PayosProperties();

        PaymentsService legacyFacade = new PaymentsService(
                mockPayments, freeOrders, orderRepository, vnpayCheckout, vnpayNotifications, vnpayProps);
        assertThatThrownBy(() -> legacyFacade.createPayosCheckout(1L, "a@b.c", null))
                .isInstanceOf(PaymentException.class);
        assertThatThrownBy(() -> legacyFacade.handlePayosWebhook(new ObjectMapper().createObjectNode()))
                .isInstanceOf(PaymentException.class);
        assertThatThrownBy(() -> legacyFacade.payosFrontendReturnLocation(1L))
                .isInstanceOf(PaymentException.class);

        vnpayProps.setEnabled(true);
        vnpayProps.setTmnCode("DEMO1234");
        vnpayProps.setHashSecret("secret");
        payosProps.setEnabled(true);
        payosProps.setClientId("cid");
        payosProps.setApiKey("key");
        payosProps.setChecksumKey("chk");

        PaymentsService service = new PaymentsService(
                mockPayments, freeOrders, orderRepository, vnpayCheckout, vnpayNotifications, vnpayProps,
                payosCheckout, payosWebhooks, payosProps);

        var cfg = service.getPaymentConfig();
        assertThat(cfg.vnpayEnabled()).isTrue();
        assertThat(cfg.payosEnabled()).isTrue();

        var req = new CreatePaymentRequest("NCB", "vn");
        PayosCheckoutResponse payosRes = new PayosCheckoutResponse(
                1L, "ORD-1", 1001L, "lnk-1", "970415", "123", "EZTICKET", 50000L, "Ve",
                "https://pay.payos.vn/1", "000201", null);
        when(payosCheckout.create(1L, "a@b.c", req)).thenReturn(payosRes);
        assertThat(service.createPayosCheckout(1L, "a@b.c", req)).isSameAs(payosRes);

        PayosWebhookResponse hookRes = new PayosWebhookResponse(true, "ok");
        when(payosWebhooks.handle(any())).thenReturn(hookRes);
        assertThat(service.handlePayosWebhook(new ObjectMapper().createObjectNode())).isSameAs(hookRes);

        when(payosCheckout.resolveOrderIdByPayosOrderCode(1001L)).thenReturn(1L);
        assertThat(service.resolvePayosReturnOrder(1001L, null)).isEqualTo(1L);
        verify(payosCheckout).syncIfPending(1L);

        service.syncPendingPayos(1L, "a@b.c", false);
        verify(payosCheckout).syncIfPendingAuthorized(1L, "a@b.c", false);

        when(payosCheckout.frontendReturnLocation(1L)).thenReturn(URI.create("http://localhost:3000/payments/result?order=1"));
        assertThat(service.payosFrontendReturnLocation(1L).toString()).contains("order=1");

        CheckoutResponse vnRes = new CheckoutResponse(2L, "ORD-2", "REF-2", "https://sandbox.vnpayment.vn", OffsetDateTime.now());
        when(vnpayCheckout.create(2L, "a@b.c", req, "127.0.0.1")).thenReturn(vnRes);
        assertThat(service.createVnpayCheckout(2L, "a@b.c", req, "127.0.0.1")).isSameAs(vnRes);

        var params = new LinkedMultiValueMap<String, String>();
        when(vnpayNotifications.notify(params)).thenReturn(new VnpayIpnResponse("00", "Confirm Success"));
        assertThat(service.handleVnpayIpn(params).responseCode()).isEqualTo("00");

        when(vnpayCheckout.browserReturn(params)).thenReturn(
                new PaymentStatusResponse(2L, "ORD-2", OrderStatus.PAID, PaymentStatus.SUCCEEDED, BigDecimal.TEN, "ok"));
        assertThat(service.handleVnpayReturn(params).orderStatus()).isEqualTo(OrderStatus.PAID);
        when(vnpayCheckout.frontendReturnLocation(2L)).thenReturn(URI.create("http://localhost:3000/payments/result?order=2"));
        assertThat(service.vnpayFrontendReturnLocation(2L).toString()).contains("order=2");

        assertThatThrownBy(() -> service.confirmCheckout(1L, " ", false, "QRPAY"))
                .isInstanceOf(PaymentException.class)
                .extracting("httpStatus").isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThatThrownBy(() -> service.confirmCheckout(1L, "a@b.c", false, "X".repeat(31)))
                .isInstanceOf(PaymentException.class)
                .extracting("errorCode").isEqualTo("INVALID_PAYMENT_METHOD");
        assertThatThrownBy(() -> service.confirmFree(1L, null))
                .isInstanceOf(PaymentException.class)
                .extracting("httpStatus").isEqualTo(HttpStatus.UNAUTHORIZED);

        CheckoutDetailsRequest details = new CheckoutDetailsRequest("A", "a@b.c", "090", "HN", List.of("A"));
        service.confirmCheckout(1L, "a@b.c", false, "   ", null);
        verify(mockPayments).confirm(1L, "a@b.c", false, "DEV_PAYMENT", null);
        service.confirmFree(1L, "a@b.c", details);
        verify(freeOrders).confirm(1L, "a@b.c", details);
    }

    @ParameterizedTest
    @CsvSource({
            "HOLDING,PENDING,Đang chờ xác nhận thanh toán.",
            "PAID,SUCCEEDED,Thanh toán thành công, vé đã được phát hành.",
            "EXPIRED,PENDING,Đơn giữ chỗ đã hết hạn.",
            "CANCELLED,PENDING,Đơn hàng đã bị hủy.",
            "EXPIRED,REVIEW_REQUIRED,Giao dịch cần đối soát. Vui lòng liên hệ hỗ trợ để kiểm tra thanh toán và hoàn tiền nếu cần.",
            "HOLDING,FAILED,Giao dịch thanh toán không thành công."
    })
    void getStatus_mapsMessagesAndEnforcesOwnership(
            OrderStatus orderStatus, PaymentStatus paymentStatus, String expectedFragment) {
        OrderRepository orderRepository = mock(OrderRepository.class);
        PaymentsService service = new PaymentsService(
                mock(MockPaymentService.class),
                mock(FreeOrderService.class),
                orderRepository,
                mock(VnpayCheckoutService.class),
                mock(VnpayNotificationService.class),
                new VnpayProperties());

        User owner = User.builder().email("owner@test.local").build();
        Order order = Order.builder()
                .id(77L)
                .orderCode("EZ-77")
                .user(owner)
                .status(orderStatus)
                .paymentStatus(paymentStatus)
                .totalAmount(new BigDecimal("250000"))
                .build();
        when(orderRepository.findById(77L)).thenReturn(Optional.of(order));

        assertThatThrownBy(() -> service.getStatus(77L, "", false))
                .isInstanceOf(PaymentException.class)
                .extracting("httpStatus").isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThatThrownBy(() -> service.getStatus(77L, "stranger@test.local", false))
                .isInstanceOf(PaymentException.class)
                .extracting("httpStatus").isEqualTo(HttpStatus.FORBIDDEN);
        assertThatThrownBy(() -> service.getStatus(999L, "owner@test.local", false))
                .isInstanceOf(PaymentException.class)
                .extracting("httpStatus").isEqualTo(HttpStatus.NOT_FOUND);

        PaymentStatusResponse ownerRes = service.getStatus(77L, "owner@test.local", false);
        assertThat(ownerRes.message()).contains(expectedFragment);

        PaymentStatusResponse adminRes = service.getStatus(77L, "admin@test.local", true);
        assertThat(adminRes.orderCode()).isEqualTo("EZ-77");
    }
}
