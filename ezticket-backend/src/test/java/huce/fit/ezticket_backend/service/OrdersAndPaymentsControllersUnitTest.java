package huce.fit.ezticket_backend.service;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import huce.fit.ezticket_backend.controller.OrdersController;
import huce.fit.ezticket_backend.controller.PaymentsController;
import huce.fit.ezticket_backend.dto.booking.HoldTicketRequest;
import huce.fit.ezticket_backend.dto.booking.HoldTicketResponse;
import huce.fit.ezticket_backend.dto.order.CancelOrderRequest;
import huce.fit.ezticket_backend.dto.order.OrderResponse;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.CheckoutResponse;
import huce.fit.ezticket_backend.dto.payment.PaymentConfigResponse;
import huce.fit.ezticket_backend.dto.payment.PaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentResponse;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.dto.payment.PayosCheckoutResponse;
import huce.fit.ezticket_backend.dto.payment.PayosWebhookResponse;
import huce.fit.ezticket_backend.dto.payment.VnpayIpnResponse;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import huce.fit.ezticket_backend.exception.GlobalExceptionHandler;
import huce.fit.ezticket_backend.exception.PaymentException;
import java.math.BigDecimal;
import java.net.URI;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class OrdersAndPaymentsControllersUnitTest {

    private OrdersService ordersService;
    private PaymentsService paymentsService;
    private MockMvc mockMvc;
    private ObjectMapper mapper;

    private UsernamePasswordAuthenticationToken userAuth;
    private UsernamePasswordAuthenticationToken adminAuth;

    @BeforeEach
    void setup() {
        ordersService = mock(OrdersService.class);
        paymentsService = mock(PaymentsService.class);
        mapper = new ObjectMapper().registerModule(new JavaTimeModule());
        mockMvc = MockMvcBuilders.standaloneSetup(
                        new OrdersController(ordersService),
                        new PaymentsController(paymentsService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .setCustomArgumentResolvers(new PageableHandlerMethodArgumentResolver())
                .build();
        userAuth = new UsernamePasswordAuthenticationToken(
                "buyer@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("order.read.all")));
    }

    @Test
    void hold_validItems_returnsCreatedOrder() throws Exception {
        HoldTicketRequest holdReq = new HoldTicketRequest(List.of(new HoldTicketRequest.Item(11L, 2)));
        HoldTicketResponse holdRes = new HoldTicketResponse(
                100L, "EZ-100", OrderStatus.HOLDING, new BigDecimal("200000"),
                OffsetDateTime.now(), OffsetDateTime.now().plusMinutes(10));
        when(ordersService.createHoldOrder(eq("buyer@ezticket.vn"), any())).thenReturn(holdRes);

        mockMvc.perform(post("/api/bookings/hold")
                        .principal(userAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(holdReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.orderCode").value("EZ-100"));
    }

    @Test
    void listMine_holdingStatus_returnsFilteredPage() throws Exception {
        OrderResponse dto = OrderResponse.builder().id(100L).orderCode("EZ-100").status("HOLDING").build();
        when(ordersService.listMine(eq("buyer@ezticket.vn"), eq(OrderStatus.HOLDING), any()))
                .thenReturn(new PageImpl<>(List.of(dto), PageRequest.of(0, 10), 1));
        mockMvc.perform(get("/api/orders/my").param("status", "HOLDING").principal(userAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].orderCode").value("EZ-100"));
    }

    @Test
    void getDetail_owner_returnsOrder() throws Exception {
        OrderResponse dto = OrderResponse.builder().id(100L).orderCode("EZ-100").status("HOLDING").build();
        when(ordersService.getDetail(100L, "buyer@ezticket.vn", false)).thenReturn(dto);
        mockMvc.perform(get("/api/orders/100").principal(userAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.orderCode").value("EZ-100"));
    }

    @Test
    void cancelOrder_reasonProvided_returnsCancelledOrder() throws Exception {
        OrderResponse cancelled = OrderResponse.builder().id(100L).orderCode("EZ-100").status("CANCELLED").build();
        when(ordersService.cancelOrder(100L, "buyer@ezticket.vn", false, "Đổi lịch"))
                .thenReturn(cancelled);
        mockMvc.perform(post("/api/orders/100/cancel")
                        .principal(userAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new CancelOrderRequest("Đổi lịch"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CANCELLED"));
    }

    @Test
    void cancelOrder_bodyAbsent_returnsOk() throws Exception {
        OrderResponse cancelled = OrderResponse.builder().id(100L).orderCode("EZ-100").status("CANCELLED").build();
        when(ordersService.cancelOrder(100L, "buyer@ezticket.vn", false, null)).thenReturn(cancelled);
        mockMvc.perform(post("/api/orders/100/cancel").principal(userAuth))
                .andExpect(status().isOk());
    }

    @Test
    void payLegacy_validRequest_returnsPaidOrder() throws Exception {
        PaymentResponse legacyPayRes = PaymentResponse.builder().orderId(100L).orderCode("EZ-100").status("PAID").build();
        when(ordersService.payLegacy(eq(100L), eq("buyer@ezticket.vn"), any())).thenReturn(legacyPayRes);
        mockMvc.perform(post("/api/orders/100/payment")
                        .principal(userAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new PaymentRequest("QRPAY", null))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PAID"));
    }

    @Test
    void listAllOrders_adminRequest_returnsOrders() throws Exception {
        OrderResponse dto = OrderResponse.builder().id(100L).orderCode("EZ-100").status("HOLDING").build();
        when(ordersService.listAllOrders()).thenReturn(List.of(dto));
        mockMvc.perform(get("/api/admin/orders").principal(adminAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].orderCode").value("EZ-100"));
    }

    @Test
    void adminCancel_existingOrder_returnsOk() throws Exception {
        OrderResponse cancelled = OrderResponse.builder().id(100L).orderCode("EZ-100").status("CANCELLED").build();
        when(ordersService.cancelOrder(100L, "admin@ezticket.vn", true, "Admin hủy đơn")).thenReturn(cancelled);
        mockMvc.perform(post("/api/admin/orders/100/cancel").principal(adminAuth))
                .andExpect(status().isOk());
    }

    @Test
    void resendEmail_recipientProvided_returnsRecipient() throws Exception {
        when(ordersService.resendOrderEmail(100L, "new@ezticket.vn"))
                .thenReturn(Map.of("recipientEmail", "new@ezticket.vn"));
        mockMvc.perform(post("/api/admin/orders/100/resend-email")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("email", "new@ezticket.vn"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.recipientEmail").value("new@ezticket.vn"));
    }

    @Test
    void expireHolding_overdueOrders_returnsExpiredCount() throws Exception {
        when(ordersService.expireOverdueHolds()).thenReturn(3);
        mockMvc.perform(post("/api/admin/orders/expire-holding").principal(adminAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.expiredCount").value(3));
    }

    @Test
    void summary_existingOrders_returnsTotal() throws Exception {
        when(ordersService.getOrdersSummary()).thenReturn(Map.of("total", 10));
        mockMvc.perform(get("/api/admin/orders/summary").principal(adminAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(10));
    }

    @Test
    void paymentConfig_gatewaysEnabled_returnsEnabledFlags() throws Exception {
        when(paymentsService.getPaymentConfig()).thenReturn(new PaymentConfigResponse(true, true, false));
        mockMvc.perform(get("/api/payments/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.vnpayEnabled").value(true))
                .andExpect(jsonPath("$.data.payosEnabled").value(true));
    }

    @Test
    void paymentStatus_anonymousRequest_returnsUnauthorized() throws Exception {
        mockMvc.perform(get("/api/payments/orders/50"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("UNAUTHORIZED"));
    }

    @Test
    void vnpayCheckout_forwardedIpProvided_returnsPaymentReference() throws Exception {
        CheckoutResponse vnpayCheckout = new CheckoutResponse(
                50L, "EZ-50", "REF50", "https://sandbox.vnpayment.vn/pay", OffsetDateTime.now().plusMinutes(10));
        when(paymentsService.createVnpayCheckout(eq(50L), eq("buyer@ezticket.vn"), isNull(), eq("10.0.0.5")))
                .thenReturn(vnpayCheckout);
        mockMvc.perform(post("/api/payments/vnpay/orders/50/checkout")
                        .principal(userAuth)
                        .header("X-Forwarded-For", "10.0.0.5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentRequestRef").value("REF50"));
    }

    @Test
    void payosCheckout_validOrder_returnsPayosOrderCode() throws Exception {
        PayosCheckoutResponse payosCheckout = new PayosCheckoutResponse(
                50L, "EZ-50", 50001L, "lnk-50", "970415", "123", "EZTICKET",
                100000L, "EZ50", "https://pay.payos.vn/50", "000201", null);
        when(paymentsService.createPayosCheckout(eq(50L), eq("buyer@ezticket.vn"), isNull()))
                .thenReturn(payosCheckout);
        mockMvc.perform(post("/api/payments/payos/orders/50/checkout").principal(userAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.payosOrderCode").value(50001));
    }

    @Test
    void payosWebhook_acceptedPayload_returnsAcknowledgement() throws Exception {
        when(paymentsService.handlePayosWebhook(any())).thenReturn(new PayosWebhookResponse(true, "ok"));
        mockMvc.perform(post("/api/payments/payos/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"00\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    void payosReturn_knownOrderCode_redirectsToFrontend() throws Exception {
        when(paymentsService.resolvePayosReturnOrder(50001L, null)).thenReturn(50L);
        when(paymentsService.payosFrontendReturnLocation(50L))
                .thenReturn(URI.create("http://localhost:3000/payments/result?order=50"));
        mockMvc.perform(get("/api/payments/payos/return").param("orderCode", "50001"))
                .andExpect(status().isSeeOther())
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(header().string("Location", "http://localhost:3000/payments/result?order=50"));
    }

    @Test
    void vnpayIpn_acceptedPayment_returnsSuccessCode() throws Exception {
        when(paymentsService.handleVnpayIpn(any())).thenReturn(VnpayIpnResponse.accepted());
        mockMvc.perform(get("/api/payments/vnpay/ipn").param("vnp_TxnRef", "REF50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.RspCode").value("00"));
    }

    @Test
    void vnpayReturn_jsonRequested_returnsPaymentStatus() throws Exception {
        PaymentStatusResponse statusRes = new PaymentStatusResponse(
                50L, "EZ-50", OrderStatus.PAID, PaymentStatus.SUCCEEDED, new BigDecimal("100000"), "Thanh cong");
        when(paymentsService.handleVnpayReturn(any())).thenReturn(statusRes);
        mockMvc.perform(get("/api/payments/vnpay/return").accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.orderStatus").value("PAID"));
    }

    @Test
    void vnpayReturn_htmlRequested_redirectsToFrontend() throws Exception {
        PaymentStatusResponse statusRes = new PaymentStatusResponse(
                50L, "EZ-50", OrderStatus.PAID, PaymentStatus.SUCCEEDED, new BigDecimal("100000"), "Thanh cong");
        when(paymentsService.handleVnpayReturn(any())).thenReturn(statusRes);
        when(paymentsService.vnpayFrontendReturnLocation(50L))
                .thenReturn(URI.create("http://localhost:3000/payments/result?order=50"));
        mockMvc.perform(get("/api/payments/vnpay/return").accept(MediaType.TEXT_HTML))
                .andExpect(status().isSeeOther())
                .andExpect(header().string("Location", "http://localhost:3000/payments/result?order=50"));
    }

    @Test
    void vnpayReturn_invalidSignature_returnsBadRequest() throws Exception {
        when(paymentsService.handleVnpayReturn(any()))
                .thenThrow(new PaymentException(HttpStatus.BAD_REQUEST, "INVALID_SIGNATURE", "Bad sig"));
        mockMvc.perform(get("/api/payments/vnpay/return").accept(MediaType.TEXT_HTML))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("Referrer-Policy", "no-referrer"));
    }

    @Test
    void checkout_detailsProvided_returnsOrderStatus() throws Exception {
        PaymentStatusResponse statusRes = new PaymentStatusResponse(
                50L, "EZ-50", OrderStatus.PAID, PaymentStatus.SUCCEEDED, new BigDecimal("100000"), "Thanh cong");
        CheckoutDetailsRequest details = new CheckoutDetailsRequest("An", "buyer@ezticket.vn", "090", "HN", List.of("An"));
        when(paymentsService.confirmCheckout(eq(50L), eq("buyer@ezticket.vn"), eq(false), eq("QRPAY"), any()))
                .thenReturn(statusRes);
        mockMvc.perform(post("/api/payments/orders/50/checkout")
                        .param("method", "QRPAY")
                        .principal(userAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(details)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.orderCode").value("EZ-50"));
    }

    @Test
    void mockCheckout_bodyAbsent_usesDevButtonMethod() throws Exception {
        PaymentStatusResponse statusRes = new PaymentStatusResponse(
                50L, "EZ-50", OrderStatus.PAID, PaymentStatus.SUCCEEDED, new BigDecimal("100000"), "Thanh cong");
        when(paymentsService.confirmCheckout(eq(50L), eq("buyer@ezticket.vn"), eq(false), eq("DEV_BUTTON"), isNull()))
                .thenReturn(statusRes);
        mockMvc.perform(post("/api/payments/mock/orders/50/checkout").principal(userAuth))
                .andExpect(status().isOk());
        verify(paymentsService).confirmCheckout(50L, "buyer@ezticket.vn", false, "DEV_BUTTON", null);
    }

    @Test
    void confirmFree_bodyAbsent_returnsOk() throws Exception {
        PaymentStatusResponse statusRes = new PaymentStatusResponse(
                50L, "EZ-50", OrderStatus.PAID, PaymentStatus.SUCCEEDED, new BigDecimal("100000"), "Thanh cong");
        when(paymentsService.confirmFree(eq(50L), eq("buyer@ezticket.vn"), isNull())).thenReturn(statusRes);
        mockMvc.perform(post("/api/payments/orders/50/confirm-free").principal(userAuth))
                .andExpect(status().isOk());
    }

    @Test
    void paymentStatus_readAllPermission_syncsAndReturnsStatus() throws Exception {
        PaymentStatusResponse statusRes = new PaymentStatusResponse(
                50L, "EZ-50", OrderStatus.PAID, PaymentStatus.SUCCEEDED, new BigDecimal("100000"), "Thanh cong");
        when(paymentsService.getStatus(50L, "admin@ezticket.vn", true)).thenReturn(statusRes);
        mockMvc.perform(get("/api/payments/orders/50").principal(adminAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentStatus").value("SUCCEEDED"));
        verify(paymentsService).syncPendingPayos(50L, "admin@ezticket.vn", true);
    }
}
