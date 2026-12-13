package huce.fit.ezticket_backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import huce.fit.ezticket_backend.dto.auth.RegisterRequest;
import huce.fit.ezticket_backend.dto.auth.UpdateProfileRequest;
import huce.fit.ezticket_backend.dto.event.EventReq;
import huce.fit.ezticket_backend.dto.inventory.InventorySnapshot;
import huce.fit.ezticket_backend.dto.order.OrderResponse;
import huce.fit.ezticket_backend.dto.ticket.TierReq;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.EventShowing;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.OrderItem;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.repository.CategoryRepository;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.EventShowingRepository;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.OrganizerRepository;
import huce.fit.ezticket_backend.repository.TicketTypeRepository;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.service.booking.OrderService;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import huce.fit.ezticket_backend.service.inventory.InventoryBroadcaster;
import huce.fit.ezticket_backend.service.inventory.InventoryQueryService;
import huce.fit.ezticket_backend.service.storage.CloudinaryStorageService;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

class MinorFixesUnitTest {

    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-11-25T07:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));

    @Test
    void validateRegisterRequest_shortPassword_reportsPasswordViolation() throws Exception {
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

        RegisterRequest shortPassword = new RegisterRequest();
        shortPassword.setFullName("Nguyen Van A");
        shortPassword.setEmail("a@example.com");
        shortPassword.setPassword("123456");

        Set<ConstraintViolation<RegisterRequest>> violations = validator.validate(shortPassword);
        assertThat(violations).anyMatch(v -> v.getPropertyPath().toString().equals("password"));
    }

    @Test
    void validateRegisterRequest_optionalPhoneAbsent_acceptsRequest() throws Exception {
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
        RegisterRequest validWithoutPhone = new RegisterRequest();
        validWithoutPhone.setFullName("Nguyen Van A");
        validWithoutPhone.setEmail("a@example.com");
        validWithoutPhone.setPassword("Abc12345");

        assertThat(validator.validate(validWithoutPhone)).isEmpty();
    }

    @Test
    void validateTierRequest_overlongName_reportsNameViolation() throws Exception {
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

        TierReq tierReq = TierReq.builder().name("A".repeat(101)).build();
        assertThat(validator.validate(tierReq))
                .anyMatch(v -> v.getPropertyPath().toString().equals("name"));
    }

    @Test
    void validateRegisterRequest_overlongFields_reportsDatabaseLengthViolations() throws Exception {
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
        RegisterRequest registerReq = new RegisterRequest();
        registerReq.setFullName("N".repeat(101));
        registerReq.setEmail("a@example.com");
        registerReq.setPassword("Abc12345");
        registerReq.setPhone("0".repeat(21));
        registerReq.setAddress("D".repeat(256));
        assertThat(validator.validate(registerReq))
                .extracting(v -> v.getPropertyPath().toString())
                .contains("fullName", "phone", "address");
    }

    @Test
    void validateEventRequest_overlongFields_reportsDatabaseLengthViolations() throws Exception {
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
        EventReq eventReq = EventReq.builder()
                .organizerName("O".repeat(151))
                .organizerLogoUrl("https://cdn.example/" + "a".repeat(500))
                .bannerUrl("https://cdn.example/" + "b".repeat(500))
                .address("A".repeat(501))
                .build();
        assertThat(validator.validate(eventReq))
                .extracting(v -> v.getPropertyPath().toString())
                .contains("organizerName", "organizerLogoUrl", "bannerUrl", "address");
    }

    @Test
    void listMine_pagedOrders_batchLoadsDetailsInPageOrder() {
        OrderRepository orders = mock(OrderRepository.class);
        OrderItemRepository items = mock(OrderItemRepository.class);
        OrderService service = new OrderService(
                orders, items, mock(ReservationStore.class), mock(ApplicationEventPublisher.class));

        User user = User.builder().id(1L).email("buyer@test.local").fullName("Buyer").build();
        Event event = Event.builder().id(10L).title("Concert").slug("concert").venue("HN").build();
        TicketType vip = TicketType.builder().id(5L).event(event).name("VIP").price(BigDecimal.valueOf(500_000)).build();

        Order summary1 = Order.builder().id(101L).user(user).orderCode("ORD-101")
                .status(OrderStatus.PAID).totalAmount(BigDecimal.valueOf(500_000)).build();
        Order summary2 = Order.builder().id(102L).user(user).orderCode("ORD-102")
                .status(OrderStatus.HOLDING).totalAmount(BigDecimal.valueOf(500_000)).build();

        Order detailed1 = Order.builder().id(101L).user(user).orderCode("ORD-101")
                .status(OrderStatus.PAID).totalAmount(BigDecimal.valueOf(500_000))
                .orderItems(List.of(OrderItem.builder().id(1L).ticketType(vip).quantity(1)
                        .unitPrice(BigDecimal.valueOf(500_000)).subtotal(BigDecimal.valueOf(500_000)).build()))
                .build();
        Order detailed2 = Order.builder().id(102L).user(user).orderCode("ORD-102")
                .status(OrderStatus.HOLDING).totalAmount(BigDecimal.valueOf(500_000))
                .orderItems(List.of(OrderItem.builder().id(2L).ticketType(vip).quantity(2)
                        .unitPrice(BigDecimal.valueOf(500_000)).subtotal(BigDecimal.valueOf(1_000_000)).build()))
                .build();

        PageRequest pageReq = PageRequest.of(0, 10);
        when(orders.findByUserEmail("buyer@test.local", pageReq))
                .thenReturn(new PageImpl<>(List.of(summary1, summary2), pageReq, 2));
        when(orders.findWithDetailsByIdIn(List.of(101L, 102L)))
                .thenReturn(List.of(detailed2, detailed1));

        Page<OrderResponse> result = service.listMine("buyer@test.local", null, pageReq);

        assertThat(result.getTotalElements()).isEqualTo(2);
        assertThat(result.getContent()).extracting(OrderResponse::getId).containsExactly(101L, 102L);
        assertThat(result.getContent().get(0).getEventTitle()).isEqualTo("Concert");
        assertThat(result.getContent().get(1).getItems()).hasSize(1);
        verify(items, never()).findByOrderId(anyLong());
    }

    @Test
    void deleteEvent_eventWithoutOrders_publishesDeletion() throws Exception {
        EventRepository events = mock(EventRepository.class);
        EventShowingRepository showings = mock(EventShowingRepository.class);
        TicketTypeRepository ticketTypes = mock(TicketTypeRepository.class);
        OrderRepository orders = mock(OrderRepository.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        Event event = Event.builder().id(42L).title("Old Event").status(EventStatus.OPEN).build();
        EventShowing showing = EventShowing.builder().id(7L).event(event).build();
        when(events.findById(42L)).thenReturn(Optional.of(event));
        when(orders.existsByOrderItemsTicketTypeEventId(42L)).thenReturn(false);
        when(showings.findByEventIdOrderByStartTimeAscIdAsc(42L)).thenReturn(List.of(showing));
        when(ticketTypes.findByShowingIdOrderByIdAsc(7L)).thenReturn(List.of());

        EventsService service = new EventsService(
                mock(InventoryQueryService.class),
                mock(InventoryBroadcaster.class),
                events,
                showings,
                ticketTypes,
                mock(CategoryRepository.class),
                mock(OrganizerRepository.class),
                mock(UserRepository.class),
                orders,
                mock(OrderItemRepository.class),
                mock(TicketInventoryLock.class),
                mock(TransactionTemplate.class),
                mock(TicketTypesService.class),
                mock(CloudinaryStorageService.class),
                CLOCK,
                publisher
        );

        service.deleteEvent(42L);
        verify(publisher).publishEvent(new InventoryChangedEvent(42L, "EVENT_DELETED"));
    }

    @Test
    void flushPending_deletedEvent_publishesClosedSnapshot() throws Exception {
        EventRepository events = mock(EventRepository.class);
        InventoryQueryService queryService = new InventoryQueryService(events, mock(JdbcTemplate.class), CLOCK);
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        InventoryBroadcaster broadcaster = new InventoryBroadcaster(queryService, messaging);
        when(events.findById(42L)).thenReturn(Optional.empty());

        broadcaster.afterCommit(new InventoryChangedEvent(42L, "EVENT_DELETED"));
        broadcaster.flushPending();

        verify(messaging).convertAndSend(eq("/topic/events/42"), any(InventorySnapshot.class));
        assertThat(broadcaster.isIdle()).isTrue();
    }

    @Test
    void flushPending_updatedEventNoLongerExists_skipsBroadcast() throws Exception {
        EventRepository events = mock(EventRepository.class);
        InventoryQueryService queryService = new InventoryQueryService(events, mock(JdbcTemplate.class), CLOCK);
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        InventoryBroadcaster broadcaster = new InventoryBroadcaster(queryService, messaging);
        broadcaster.afterCommit(new InventoryChangedEvent(43L, "EVENT_UPDATED"));
        when(events.findById(43L)).thenReturn(Optional.empty());
        broadcaster.flushPending();
        verify(messaging, never()).convertAndSend(eq("/topic/events/43"), any(Object.class));
    }

    @Test
    void updateProfile_paddedNameAndBlankContacts_normalizesProfile() {
        UserRepository users = mock(UserRepository.class);
        User existing = User.builder()
                .id(5L)
                .email("user@ezticket.vn")
                .fullName("Old Name")
                .phone("0901234567")
                .address("Old Address")
                .role(huce.fit.ezticket_backend.entity.enums.UserRole.USER)
                .build();
        when(users.findByEmail("user@ezticket.vn")).thenReturn(Optional.of(existing));
        when(users.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        UsersService service = new UsersService(
                users,
                mock(OrderRepository.class),
                mock(CategoryRepository.class),
                mock(EventRepository.class),
                mock(PasswordEncoder.class));

        UpdateProfileRequest req = new UpdateProfileRequest("  Nguyen Van B  ", "   ", "   ");
        var res = service.updateProfile("user@ezticket.vn", req);

        assertThat(existing.getFullName()).isEqualTo("Nguyen Van B");
        assertThat(existing.getPhone()).isNull();
        assertThat(existing.getAddress()).isNull();
        assertThat(res.getFullName()).isEqualTo("Nguyen Van B");
    }
}
