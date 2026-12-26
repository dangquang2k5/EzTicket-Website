package huce.fit.ezticket_backend.service.payment;

import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.config.PayosProperties;
import huce.fit.ezticket_backend.dto.payment.CreatePaymentRequest;
import huce.fit.ezticket_backend.dto.showing.ShowingDto;
import huce.fit.ezticket_backend.dto.showing.ShowingReq;
import huce.fit.ezticket_backend.dto.ticket.TierDto;
import huce.fit.ezticket_backend.dto.ticket.TierReq;
import huce.fit.ezticket_backend.entity.Category;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.EventShowing;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import huce.fit.ezticket_backend.entity.enums.ShowingStatus;
import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.EventShowingRepository;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.repository.TicketTypeRepository;
import huce.fit.ezticket_backend.service.TicketTypesService;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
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
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PayosEdgeAndTicketTypesTest {

    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-12-07T14:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final LocalDateTime NOW = LocalDateTime.now(CLOCK);

    @Mock OrderRepository orderRepository;
    @Mock OrderItemRepository orderItemRepository;
    @Mock TicketInventoryLock inventoryLock;
    @Mock PaymentTransactionService transactionService;
    @Mock CheckoutDetailsStore detailsStore;
    @Mock PayosLinkStore linkStore;
    @Mock HttpClient httpClient;

    @Mock EventRepository eventRepository;
    @Mock EventShowingRepository showingRepository;
    @Mock TicketTypeRepository ticketTypeRepository;
    @Mock TicketRepository ticketRepository;
    @Mock TransactionTemplate transactionTemplate;
    @Mock ApplicationEventPublisher eventPublisher;

    private PayosProperties payosProps;
    private PayosGateway gateway;
    private PayosCheckoutService checkoutService;

    @BeforeEach
    void setup() {
        payosProps = new PayosProperties();
        payosProps.setEnabled(true);
        payosProps.setClientId("cid");
        payosProps.setApiKey("akey");
        payosProps.setChecksumKey("secret-checksum-key");
        payosProps.setBaseUrl("https://api-merchant.payos.vn/");
        payosProps.setReturnUrl("http://localhost:8080/api/payments/payos/return");
        payosProps.setCancelUrl("http://localhost:8080/api/payments/payos/cancel");
        payosProps.setResultUrl("http://localhost:3000/payments/result");

        gateway = new PayosGateway(payosProps, new ObjectMapper(), CLOCK, httpClient);
        checkoutService = new PayosCheckoutService(
                orderRepository, orderItemRepository, gateway, CLOCK,
                payosProps, detailsStore, linkStore, inventoryLock, transactionService);
    }

    @Test
    void amountInVnd_validAmount_returnsWholeVnd() throws Exception {
        assertThat(PayosGateway.amountInVnd(new BigDecimal("50000.00"))).isEqualTo(50000L);
    }

    @Test
    void amountInVnd_nullAmount_throwsInvalidPaymentAmount() throws Exception {
        assertThatThrownBy(() -> PayosGateway.amountInVnd(null))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("errorCode", "INVALID_PAYMENT_AMOUNT");
    }

    @Test
    void amountInVnd_belowMinimum_throwsPayosMinAmount() throws Exception {
        assertThatThrownBy(() -> PayosGateway.amountInVnd(new BigDecimal("1999")))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("errorCode", "PAYOS_MIN_AMOUNT");
    }

    @Test
    void amountInVnd_aboveMaximum_throwsInvalidPaymentAmount() throws Exception {
        assertThatThrownBy(() -> PayosGateway.amountInVnd(new BigDecimal("500000001")))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("errorCode", "INVALID_PAYMENT_AMOUNT");
    }

    @Test
    void buildDescription_missingOrderCode_returnsDefault() throws Exception {
        assertThat(PayosGateway.buildDescription(null)).isEqualTo("EZTICKET");
    }

    @Test
    void buildDescription_longOrderCode_truncatesTo25Characters() throws Exception {
        assertThat(PayosGateway.buildDescription("ord-1234567890123456789012345")).hasSize(25);
    }

    @Test
    void createPaymentLink_httpFailure_throwsBadGateway() throws Exception {
        User buyer = User.builder().id(1L).email("u@ezticket.vn").status(UserStatus.ACTIVE).build();
        Order order = Order.builder()
                .id(11L).orderCode("ORD-11").user(buyer).totalAmount(new BigDecimal("50000"))
                .holdExpiresAt(NOW.plusMinutes(8)).build();

        HttpResponse<String> http502 = mock(HttpResponse.class);
        when(http502.statusCode()).thenReturn(502);
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(http502);
        assertThatThrownBy(() -> gateway.createPaymentLink(order, 110001L, null))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("httpStatus", HttpStatus.BAD_GATEWAY);
    }

    @Test
    void createPaymentLink_missingQr_throwsGatewayError() throws Exception {
        User buyer = User.builder().id(1L).email("u@ezticket.vn").status(UserStatus.ACTIVE).build();
        Order order = Order.builder()
                .id(11L).orderCode("ORD-11").user(buyer).totalAmount(new BigDecimal("50000"))
                .holdExpiresAt(NOW.plusMinutes(8)).build();
        HttpResponse<String> missingQr = mock(HttpResponse.class);
        when(missingQr.statusCode()).thenReturn(200);
        when(missingQr.body()).thenReturn("{\"code\":\"00\",\"data\":{\"checkoutUrl\":\"https://pay.payos.vn/x\"}}");
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(missingQr);
        assertThatThrownBy(() -> gateway.createPaymentLink(order, 110001L, null))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("errorCode", "PAYOS_GATEWAY_ERROR");
    }

    @Test
    void getPaymentRequest_networkFailure_throwsGatewayError() throws Exception {
        when(httpClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenThrow(new IOException("timeout"));
        assertThatThrownBy(() -> gateway.getPaymentRequest(110001L))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("errorCode", "PAYOS_GATEWAY_ERROR");
    }

    @Test
    void parsePayosOrderCode_nullReference_returnsNull() throws Exception {
        assertThat(PayosCheckoutService.parsePayosOrderCode(null)).isNull();
    }

    @Test
    void parsePayosOrderCode_otherProvider_returnsNull() throws Exception {
        assertThat(PayosCheckoutService.parsePayosOrderCode("VNPAY123")).isNull();
    }

    @Test
    void parsePayosOrderCode_validReference_returnsCode() throws Exception {
        assertThat(PayosCheckoutService.parsePayosOrderCode("PAYOS:9988")).isEqualTo(9988L);
    }

    @Test
    void parsePayosOrderCode_nonNumericReference_returnsNull() throws Exception {
        assertThat(PayosCheckoutService.parsePayosOrderCode("PAYOSabc")).isNull();
    }

    @Test
    void parsePayosOrderCode_zeroCode_returnsNull() throws Exception {
        assertThat(PayosCheckoutService.parsePayosOrderCode("PAYOS0")).isNull();
    }

    @Test
    void frontendReturnLocation_missingOrderId_returnsProviderUrl() throws Exception {
        assertThat(checkoutService.frontendReturnLocation(null).toString())
                .isEqualTo("http://localhost:3000/payments/result?provider=payos");
    }

    @Test
    void createCheckout_blankUser_throwsUnauthorized() throws Exception {
        assertThatThrownBy(() -> checkoutService.create(1L, "   ", new CreatePaymentRequest(null, null)))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("errorCode", "UNAUTHORIZED");
    }

    @Test
    void createCheckout_nonOwner_throwsForbidden() throws Exception {
        User owner = User.builder().id(1L).email("owner@ezticket.vn").status(UserStatus.ACTIVE).build();
        Order expired = Order.builder()
                .id(15L).orderCode("ORD-15").user(owner).status(OrderStatus.HOLDING)
                .totalAmount(new BigDecimal("50000"))
                .holdExpiresAt(NOW.minusSeconds(1)).build();

        when(orderRepository.findByIdForUpdate(15L)).thenReturn(Optional.of(expired));
        assertThatThrownBy(() -> checkoutService.create(15L, "other@ezticket.vn", null))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("httpStatus", HttpStatus.FORBIDDEN);
    }

    @Test
    void createCheckout_expiredHold_throwsHoldExpired() throws Exception {
        User owner = User.builder().id(1L).email("owner@ezticket.vn").status(UserStatus.ACTIVE).build();
        Order expired = Order.builder()
                .id(15L).orderCode("ORD-15").user(owner).status(OrderStatus.HOLDING)
                .totalAmount(new BigDecimal("50000"))
                .holdExpiresAt(NOW.minusSeconds(1)).build();

        when(orderRepository.findByIdForUpdate(15L)).thenReturn(Optional.of(expired));
        assertThatThrownBy(() -> checkoutService.create(15L, "owner@ezticket.vn", null))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("errorCode", "HOLD_EXPIRED");
    }

    @Test
    void createCheckout_paidOrder_throwsOrderNotHolding() throws Exception {
        User owner = User.builder().id(1L).email("owner@ezticket.vn").status(UserStatus.ACTIVE).build();
        Order expired = Order.builder()
                .id(15L).orderCode("ORD-15").user(owner).status(OrderStatus.HOLDING)
                .totalAmount(new BigDecimal("50000"))
                .holdExpiresAt(NOW.minusSeconds(1)).build();

        when(orderRepository.findByIdForUpdate(15L)).thenReturn(Optional.of(expired));
        expired.setStatus(OrderStatus.PAID);
        assertThatThrownBy(() -> checkoutService.create(15L, "owner@ezticket.vn", null))
                .isInstanceOf(PaymentException.class)
                .hasFieldOrPropertyWithValue("errorCode", "ORDER_NOT_HOLDING");
    }

    @Test
    void syncIfPendingAuthorized_nonOwner_returnsFalse() throws Exception {
        User owner = User.builder().id(1L).email("owner@ezticket.vn").status(UserStatus.ACTIVE).build();
        Order pending = Order.builder()
                .id(16L).orderCode("ORD-16").user(owner).status(OrderStatus.HOLDING)
                .paymentMethod("PAYOS").paymentStatus(PaymentStatus.PENDING)
                .paymentRequestRef("PAYOS160001").totalAmount(new BigDecimal("50000")).build();
        when(orderRepository.findByIdWithUser(16L)).thenReturn(Optional.of(pending));
        assertThat(checkoutService.syncIfPendingAuthorized(16L, "intruder@ezticket.vn", false)).isFalse();
    }

    @Test
    void createShowing_validRequest_returnsNewShowing() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        when(eventRepository.findById(1L)).thenReturn(Optional.of(evt));
        when(showingRepository.saveAndFlush(any())).thenAnswer(inv -> {
            EventShowing saved = inv.getArgument(0);
            if (saved.getId() == null) saved.setId(11L);
            return saved;
        });
        when(showingRepository.findByEventIdOrderByStartTimeAscIdAsc(1L)).thenReturn(List.of(s1));
        when(ticketTypeRepository.findByShowingIdOrderByIdAsc(11L)).thenReturn(List.of());

        ShowingDto createdShowing = service.createShowing(1L, ShowingReq.builder().startTime("2026-12-20T19:00").status("OPEN").build(), true);
        assertThat(createdShowing.getId()).isEqualTo(11L);
        verify(eventPublisher).publishEvent(any(InventoryChangedEvent.class));
    }

    @Test
    void updateShowing_endBeforeStart_throwsInvalidTimeRange() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        when(showingRepository.findById(10L)).thenReturn(Optional.of(s1));
        assertThatThrownBy(() -> service.updateShowing(10L, ShowingReq.builder()
                .startTime("2026-12-20T20:00").endTime("2026-12-20T18:00").build(), true))
                .isInstanceOf(AuthException.class)
                .hasFieldOrPropertyWithValue("errorCode", "INVALID_TIME_RANGE");
    }

    @Test
    void deleteShowing_lastShowingOfOpenEvent_throwsConflict() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        when(showingRepository.findByEventIdOrderByStartTimeAscIdAsc(1L)).thenReturn(List.of(s1));
        when(showingRepository.findById(10L)).thenReturn(Optional.of(s1));
        assertThatThrownBy(() -> service.deleteShowing(10L))
                .isInstanceOf(AuthException.class)
                .hasFieldOrPropertyWithValue("errorCode", "LAST_SHOWING_OF_OPEN_EVENT");
    }

    @Test
    void createTier_negativePrice_throwsInvalidPrice() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        when(showingRepository.findById(10L)).thenReturn(Optional.of(s1));
        assertThatThrownBy(() -> service.create(10L, TierReq.builder().name("VIP").price(new BigDecimal("-1")).build()))
                .isInstanceOf(AuthException.class)
                .hasFieldOrPropertyWithValue("errorCode", "INVALID_PRICE");
    }

    @Test
    void createTier_validRequest_returnsNewTier() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        when(showingRepository.findById(10L)).thenReturn(Optional.of(s1));
        when(ticketTypeRepository.existsByShowingIdAndName(10L, "VIP")).thenReturn(false);
        when(ticketTypeRepository.save(any())).thenAnswer(inv -> {
            TicketType t = inv.getArgument(0);
            if (t.getId() == null) t.setId(20L);
            return t;
        });
        TierDto tierDto = service.create(10L, TierReq.builder()
                .name("VIP").price(new BigDecimal("300000")).totalQuantity(50).maxPerOrder(4).status("OPEN").build());
        assertThat(tierDto.getId()).isEqualTo(20L);
    }

    @Test
    void updateTier_quantityBelowSoldAndHeld_throwsInvalidQuantity() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        TicketType existing = TicketType.builder()
                .id(20L).event(evt).showing(s1).name("VIP").price(new BigDecimal("300000"))
                .totalQuantity(10).soldQuantity(4).maxPerOrder(4).status(TicketTypeStatus.SOLD_OUT).build();
        when(ticketTypeRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(existing));
        when(orderItemRepository.heldQuantity(20L, NOW)).thenReturn(2L);

        assertThatThrownBy(() -> service.update(20L, TierReq.builder().totalQuantity(5).build()))
                .isInstanceOf(AuthException.class)
                .hasFieldOrPropertyWithValue("errorCode", "INVALID_TOTAL_QUANTITY");
    }

    @Test
    void updateTier_soldOutWithIncreasedCapacity_reopensTier() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        when(ticketTypeRepository.save(any())).thenAnswer(inv -> {
            TicketType t = inv.getArgument(0);
            if (t.getId() == null) t.setId(20L);
            return t;
        });
        TicketType existing = TicketType.builder()
                .id(20L).event(evt).showing(s1).name("VIP").price(new BigDecimal("300000"))
                .totalQuantity(10).soldQuantity(4).maxPerOrder(4).status(TicketTypeStatus.SOLD_OUT).build();
        when(ticketTypeRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(existing));
        when(orderItemRepository.heldQuantity(20L, NOW)).thenReturn(2L);
        TierDto reopened = service.update(20L, TierReq.builder().totalQuantity(15).build());
        assertThat(reopened.getStatus()).isEqualTo("OPEN");
    }

    @Test
    void updateTier_manualSoldOutWhileTicketsAvailable_throwsBadRequest() {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        TicketType existing = TicketType.builder()
                .id(20L).event(evt).showing(s1).name("VIP").price(new BigDecimal("300000"))
                .totalQuantity(10).soldQuantity(4).maxPerOrder(4).status(TicketTypeStatus.OPEN).build();
        when(ticketTypeRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(existing));
        when(orderItemRepository.heldQuantity(20L, NOW)).thenReturn(2L);

        assertThatThrownBy(() -> service.update(20L, TierReq.builder().status("SOLD_OUT").build()))
                .isInstanceOf(AuthException.class)
                .hasFieldOrPropertyWithValue("errorCode", "CANNOT_MARK_SOLD_OUT");
    }

    @Test
    void updateTier_manualClosedWhileTicketsAvailable_persistsClosedStatus() {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        when(ticketTypeRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        TicketType existing = TicketType.builder()
                .id(20L).event(evt).showing(s1).name("VIP").price(new BigDecimal("300000"))
                .totalQuantity(10).soldQuantity(4).maxPerOrder(4).status(TicketTypeStatus.OPEN).build();
        when(ticketTypeRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(existing));
        when(orderItemRepository.heldQuantity(20L, NOW)).thenReturn(2L);

        TierDto closed = service.update(20L, TierReq.builder().status("CLOSED").build());
        assertThat(closed.getStatus()).isEqualTo("CLOSED");
    }

    @Test
    void deleteTier_existingSales_throwsConflict() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        TicketType existing = TicketType.builder()
                .id(20L).event(evt).showing(s1).name("VIP").price(new BigDecimal("300000"))
                .totalQuantity(10).soldQuantity(4).maxPerOrder(4).status(TicketTypeStatus.SOLD_OUT).build();
        when(ticketTypeRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(existing));
        assertThatThrownBy(() -> service.delete(20L))
                .isInstanceOf(AuthException.class)
                .hasFieldOrPropertyWithValue("errorCode", "TICKET_TYPE_HAS_SALES");
        verify(ticketTypeRepository, never()).delete(existing);
    }

    @Test
    void listPublicShowings_openEvent_returnsShowing() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        TicketType existing = TicketType.builder()
                .id(20L).event(evt).showing(s1).name("VIP").price(new BigDecimal("300000"))
                .totalQuantity(10).soldQuantity(4).maxPerOrder(4).status(TicketTypeStatus.SOLD_OUT).build();
        when(eventRepository.findById(1L)).thenReturn(Optional.of(evt));
        when(showingRepository.findByEventIdInOrderByStartTimeAscIdAsc(any())).thenReturn(List.of(s1));
        when(ticketTypeRepository.findByShowingIdInOrderByIdAsc(List.of(10L))).thenReturn(List.of(existing));
        when(orderItemRepository.heldQuantitiesByTicketTypeIds(List.of(20L), NOW)).thenReturn(List.of());
        assertThat(service.listPublicShowings(1L)).hasSize(1);
    }

    @Test
    void listShowings_existingEvent_returnsShowing() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        TicketType existing = TicketType.builder()
                .id(20L).event(evt).showing(s1).name("VIP").price(new BigDecimal("300000"))
                .totalQuantity(10).soldQuantity(4).maxPerOrder(4).status(TicketTypeStatus.SOLD_OUT).build();
        when(eventRepository.existsById(1L)).thenReturn(true);
        when(showingRepository.findByEventIdInOrderByStartTimeAscIdAsc(any())).thenReturn(List.of(s1));
        when(ticketTypeRepository.findByShowingIdInOrderByIdAsc(List.of(10L))).thenReturn(List.of(existing));
        when(ticketRepository.countCheckedInByShowingIds(List.of(10L))).thenReturn(List.of());
        when(orderItemRepository.heldQuantitiesByTicketTypeIds(List.of(20L), NOW)).thenReturn(List.of());
        assertThat(service.listShowings(1L)).hasSize(1);
    }

    @Test
    void createForEvent_eventWithoutShowings_createsShowingForTier() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        when(showingRepository.saveAndFlush(any())).thenAnswer(inv -> {
            EventShowing saved = inv.getArgument(0);
            if (saved.getId() == null) saved.setId(11L);
            return saved;
        });
        when(ticketTypeRepository.save(any())).thenAnswer(inv -> {
            TicketType t = inv.getArgument(0);
            if (t.getId() == null) t.setId(20L);
            return t;
        });
        Event evtNoShowings = Event.builder().id(2L).title("Workshop").status(EventStatus.DRAFT).startTime(NOW.plusDays(5)).build();
        EventShowing autoCreatedShowing = EventShowing.builder().id(11L).event(evtNoShowings).startTime(NOW.plusDays(5)).status(ShowingStatus.OPEN).build();
        when(eventRepository.findById(2L)).thenReturn(Optional.of(evtNoShowings));
        when(showingRepository.findByEventIdOrderByStartTimeAscIdAsc(2L)).thenReturn(List.of());
        when(showingRepository.findById(11L)).thenReturn(Optional.of(autoCreatedShowing));
        when(ticketTypeRepository.existsByShowingIdAndName(11L, "Standard")).thenReturn(false);
        TierDto autoShowingTier = service.createForEvent(2L, TierReq.builder().name("Standard").price(new BigDecimal("100000")).build());
        assertThat(autoShowingTier.getShowingId()).isEqualTo(11L);
    }

    @Test
    void updateTier_movingSoldTier_throwsConflict() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        TicketType existing = TicketType.builder()
                .id(20L).event(evt).showing(s1).name("VIP").price(new BigDecimal("300000"))
                .totalQuantity(10).soldQuantity(4).maxPerOrder(4).status(TicketTypeStatus.SOLD_OUT).build();
        when(ticketTypeRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(existing));
        assertThatThrownBy(() -> service.update(20L, TierReq.builder().showingId(11L).build()))
                .isInstanceOf(AuthException.class)
                .hasFieldOrPropertyWithValue("errorCode", "TICKET_TYPE_HAS_SALES");
    }

    @Test
    void deleteTier_withoutSales_deletesTier() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        TicketType unsold = TicketType.builder().id(21L).event(evt).showing(s1).name("Freebie").soldQuantity(0).totalQuantity(10).maxPerOrder(2).status(TicketTypeStatus.OPEN).build();
        when(ticketTypeRepository.findByIdForUpdate(21L)).thenReturn(Optional.of(unsold));
        when(orderRepository.existsByOrderItemsTicketTypeId(21L)).thenReturn(false);
        service.delete(21L);
        verify(ticketTypeRepository).delete(unsold);
    }

    @Test
    void deleteShowing_draftEventWithoutSales_deletesShowing() throws Exception {
        TicketTypesService service = ticketTypesService();

        Event evt = Event.builder().id(1L).title("Concert").status(EventStatus.OPEN).venue("Stage")
                .category(Category.builder().active(true).build()).build();
        EventShowing s1 = EventShowing.builder().id(10L).event(evt).startTime(NOW.plusDays(2)).endTime(NOW.plusDays(2).plusHours(2)).status(ShowingStatus.OPEN).build();
        Event evtNoShowings = Event.builder().id(2L).title("Workshop").status(EventStatus.DRAFT).startTime(NOW.plusDays(5)).build();
        TicketType unsold = TicketType.builder().id(21L).event(evt).showing(s1).name("Freebie").soldQuantity(0).totalQuantity(10).maxPerOrder(2).status(TicketTypeStatus.OPEN).build();
        EventShowing sDraft = EventShowing.builder().id(12L).event(evtNoShowings).startTime(NOW.plusDays(6)).status(ShowingStatus.OPEN).build();
        when(showingRepository.findById(12L)).thenReturn(Optional.of(sDraft));
        when(showingRepository.findByEventIdOrderByStartTimeAscIdAsc(2L)).thenReturn(List.of(sDraft), List.of(sDraft), List.of());
        when(ticketTypeRepository.findByShowingIdOrderByIdAsc(12L)).thenReturn(List.of(unsold));
        service.deleteShowing(12L);
        verify(showingRepository).delete(sDraft);
    }

    @SuppressWarnings("unchecked")
    private TicketTypesService ticketTypesService() {
        lenient().when(inventoryLock.withLocks(anyList(), any()))
                .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(1)).get());
        lenient().when(transactionTemplate.execute(any()))
                .thenAnswer(inv -> ((TransactionCallback<?>) inv.getArgument(0)).doInTransaction(null));
        lenient().doAnswer(inv -> {
            ((java.util.function.Consumer<Object>) inv.getArgument(0)).accept(null);
            return null;
        }).when(transactionTemplate).executeWithoutResult(any());

        return new TicketTypesService(
                eventRepository, showingRepository, ticketTypeRepository,
                ticketRepository, orderRepository, orderItemRepository,
                inventoryLock, transactionTemplate, CLOCK, eventPublisher);
    }
}
