package huce.fit.ezticket_backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import huce.fit.ezticket_backend.dto.event.EventReq;
import huce.fit.ezticket_backend.dto.ticket.TierReq;
import huce.fit.ezticket_backend.entity.Category;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.EventShowing;
import huce.fit.ezticket_backend.entity.Organizer;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.entity.enums.ShowingStatus;
import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.repository.CategoryRepository;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.EventShowingRepository;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.OrganizerRepository;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.repository.TicketTypeRepository;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import huce.fit.ezticket_backend.service.inventory.InventoryBroadcaster;
import huce.fit.ezticket_backend.service.inventory.InventoryQueryService;
import huce.fit.ezticket_backend.service.storage.CloudinaryStorageService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

class AdminConcurrencyAndValidationTest {

    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-11-18T08:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));

    private static TransactionTemplate noopTxTemplate() {
        PlatformTransactionManager tm = new PlatformTransactionManager() {
            @Override
            public TransactionStatus getTransaction(org.springframework.transaction.TransactionDefinition definition) {
                return new SimpleTransactionStatus();
            }

            @Override
            public void commit(TransactionStatus status) {}

            @Override
            public void rollback(TransactionStatus status) {}
        };
        return new TransactionTemplate(tm);
    }

    @Test
    void listPublicShowings_draftEvent_throwsNotFound() {
        EventRepository events = mock(EventRepository.class);
        Event draft = Event.builder().id(77L).title("Draft Event").status(EventStatus.DRAFT).build();
        when(events.findById(77L)).thenReturn(Optional.of(draft));

        TicketTypesService service = new TicketTypesService(
                events,
                mock(EventShowingRepository.class),
                mock(TicketTypeRepository.class),
                mock(TicketRepository.class),
                mock(OrderRepository.class),
                mock(OrderItemRepository.class),
                mock(TicketInventoryLock.class),
                noopTxTemplate(),
                CLOCK,
                mock(ApplicationEventPublisher.class)
        );

        assertThatThrownBy(() -> service.listPublicShowings(77L))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> {
                    AuthException ae = (AuthException) ex;
                    assertThat(ae.getHttpStatus()).isEqualTo(HttpStatus.NOT_FOUND);
                    assertThat(ae.getErrorCode()).isEqualTo("EVENT_NOT_FOUND");
                });
    }

    @Test
    void updateTier_quantityBelowSoldAndHeld_rejectsUnderInventoryLock() throws Exception {
        EventRepository events = mock(EventRepository.class);
        EventShowingRepository showings = mock(EventShowingRepository.class);
        TicketTypeRepository types = mock(TicketTypeRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        OrderRepository orders = mock(OrderRepository.class);
        OrderItemRepository orderItems = mock(OrderItemRepository.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        RedissonClient redisson = mock(RedissonClient.class);
        RLock rLock = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:15")).thenReturn(rLock);
        when(rLock.tryLock(anyLong(), anyLong(), eq(TimeUnit.SECONDS))).thenReturn(true);
        when(rLock.isHeldByCurrentThread()).thenReturn(true);
        TicketInventoryLock lock = new TicketInventoryLock(redisson, 0, 600);

        Event event = Event.builder().id(10L).status(EventStatus.OPEN).build();
        EventShowing showing = EventShowing.builder()
                .id(20L)
                .event(event)
                .startTime(LocalDateTime.now(CLOCK).plusDays(5))
                .status(ShowingStatus.OPEN)
                .build();
        TicketType tier = TicketType.builder()
                .id(15L)
                .event(event)
                .showing(showing)
                .name("VIP")
                .price(new BigDecimal("500000"))
                .totalQuantity(50)
                .soldQuantity(10)
                .status(TicketTypeStatus.OPEN)
                .build();

        when(types.findByIdForUpdate(15L)).thenReturn(Optional.of(tier));
        when(orderItems.heldQuantity(eq(15L), any())).thenReturn(5L);
        TicketTypesService service = new TicketTypesService(
                events, showings, types, tickets, orders, orderItems, lock, noopTxTemplate(), CLOCK, publisher);

        // Giảm xuống 12 (< 10 đã bán + 5 đang giữ = 15) phải bị từ chối
        assertThatThrownBy(() -> service.update(15L, TierReq.builder().totalQuantity(12).build()))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> assertThat(((AuthException) ex).getErrorCode()).isEqualTo("INVALID_TOTAL_QUANTITY"));
        verify(types).findByIdForUpdate(15L);
        verify(rLock).unlock();
    }

    @Test
    void updateTier_sufficientCapacity_preservesSoldQuantity() throws Exception {
        EventRepository events = mock(EventRepository.class);
        EventShowingRepository showings = mock(EventShowingRepository.class);
        TicketTypeRepository types = mock(TicketTypeRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        OrderRepository orders = mock(OrderRepository.class);
        OrderItemRepository orderItems = mock(OrderItemRepository.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        RedissonClient redisson = mock(RedissonClient.class);
        RLock rLock = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:15")).thenReturn(rLock);
        when(rLock.tryLock(anyLong(), anyLong(), eq(TimeUnit.SECONDS))).thenReturn(true);
        when(rLock.isHeldByCurrentThread()).thenReturn(true);
        TicketInventoryLock lock = new TicketInventoryLock(redisson, 0, 600);

        Event event = Event.builder().id(10L).status(EventStatus.OPEN).build();
        EventShowing showing = EventShowing.builder()
                .id(20L)
                .event(event)
                .startTime(LocalDateTime.now(CLOCK).plusDays(5))
                .status(ShowingStatus.OPEN)
                .build();
        TicketType tier = TicketType.builder()
                .id(15L)
                .event(event)
                .showing(showing)
                .name("VIP")
                .price(new BigDecimal("500000"))
                .totalQuantity(50)
                .soldQuantity(10)
                .status(TicketTypeStatus.OPEN)
                .build();

        when(types.findByIdForUpdate(15L)).thenReturn(Optional.of(tier));
        when(orderItems.heldQuantity(eq(15L), any())).thenReturn(5L);
        when(types.save(any(TicketType.class))).thenAnswer(inv -> inv.getArgument(0));

        TicketTypesService service = new TicketTypesService(
                events, showings, types, tickets, orders, orderItems, lock, noopTxTemplate(), CLOCK, publisher);
        var updated = service.update(15L, TierReq.builder().totalQuantity(20).build());
        assertThat(updated.getTotalQuantity()).isEqualTo(20);
        assertThat(updated.getSoldQuantity()).isEqualTo(10);
        assertThat(updated.getAvailableQuantity()).isEqualTo(5);
        verify(types).findByIdForUpdate(15L);
    }

    @Test
    void deleteShowing_existingSales_throwsShowingHasSales() throws Exception {
        EventRepository events = mock(EventRepository.class);
        EventShowingRepository showings = mock(EventShowingRepository.class);
        TicketTypeRepository types = mock(TicketTypeRepository.class);
        OrderRepository orders = mock(OrderRepository.class);

        RedissonClient redisson = mock(RedissonClient.class);
        RLock rLock = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:31")).thenReturn(rLock);
        when(rLock.tryLock(anyLong(), anyLong(), eq(TimeUnit.SECONDS))).thenReturn(true);
        when(rLock.isHeldByCurrentThread()).thenReturn(true);
        TicketInventoryLock lock = new TicketInventoryLock(redisson, 0, 600);

        Event event = Event.builder().id(10L).status(EventStatus.OPEN).build();
        EventShowing s1 = EventShowing.builder().id(21L).event(event).startTime(LocalDateTime.now(CLOCK).plusDays(2)).status(ShowingStatus.OPEN).build();
        EventShowing s2 = EventShowing.builder().id(22L).event(event).startTime(LocalDateTime.now(CLOCK).plusDays(3)).status(ShowingStatus.OPEN).build();
        TicketType soldTier = TicketType.builder().id(31L).event(event).showing(s2).name("GA").soldQuantity(2).totalQuantity(50).status(TicketTypeStatus.OPEN).build();

        when(showings.findById(22L)).thenReturn(Optional.of(s2));
        when(showings.findByEventIdOrderByStartTimeAscIdAsc(10L)).thenReturn(List.of(s1, s2));
        when(types.findByShowingIdOrderByIdAsc(22L)).thenReturn(List.of(soldTier));
        when(types.findByIdForUpdate(31L)).thenReturn(Optional.of(soldTier));

        TicketTypesService service = new TicketTypesService(
                events, showings, types, mock(TicketRepository.class), orders,
                mock(OrderItemRepository.class), lock, noopTxTemplate(), CLOCK, mock(ApplicationEventPublisher.class));

        assertThatThrownBy(() -> service.deleteShowing(22L))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> assertThat(((AuthException) ex).getErrorCode()).isEqualTo("SHOWING_HAS_SALES"));
    }

    @Test
    void updateTier_duplicateNameInTargetShowing_throwsConflict() throws Exception {
        EventRepository events = mock(EventRepository.class);
        EventShowingRepository showings = mock(EventShowingRepository.class);
        TicketTypeRepository types = mock(TicketTypeRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        OrderRepository orders = mock(OrderRepository.class);
        OrderItemRepository orderItems = mock(OrderItemRepository.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        RedissonClient redisson = mock(RedissonClient.class);
        RLock rLock = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:15")).thenReturn(rLock);
        when(rLock.tryLock(anyLong(), anyLong(), eq(TimeUnit.SECONDS))).thenReturn(true);
        when(rLock.isHeldByCurrentThread()).thenReturn(true);
        TicketInventoryLock lock = new TicketInventoryLock(redisson, 0, 600);

        Event event = Event.builder().id(10L).status(EventStatus.OPEN).build();
        EventShowing s1 = EventShowing.builder().id(21L).event(event).status(ShowingStatus.OPEN).build();
        EventShowing s2 = EventShowing.builder().id(22L).event(event).status(ShowingStatus.OPEN).build();
        TicketType tier = TicketType.builder()
                .id(15L)
                .event(event)
                .showing(s1)
                .name("VIP")
                .price(new BigDecimal("500000"))
                .totalQuantity(50)
                .soldQuantity(0)
                .status(TicketTypeStatus.OPEN)
                .build();

        when(types.findByIdForUpdate(15L)).thenReturn(Optional.of(tier));
        when(orders.existsByOrderItemsTicketTypeId(15L)).thenReturn(false);
        when(showings.findById(22L)).thenReturn(Optional.of(s2));
        when(types.existsByShowingIdAndName(22L, "VIP")).thenReturn(true);

        TicketTypesService service = new TicketTypesService(
                events, showings, types, tickets, orders, orderItems, lock, noopTxTemplate(), CLOCK, publisher);

        assertThatThrownBy(() -> service.update(15L, TierReq.builder().showingId(22L).name("VIP").build()))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> {
                    AuthException ae = (AuthException) ex;
                    assertThat(ae.getHttpStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(ae.getErrorCode()).isEqualTo("TIER_NAME_EXISTS");
                });
        assertThat(tier.getShowing().getId()).isEqualTo(21L);
    }

    @Test
    void updateTier_omittedNameConflictsInTargetShowing_keepsOriginalShowing() throws Exception {
        EventRepository events = mock(EventRepository.class);
        EventShowingRepository showings = mock(EventShowingRepository.class);
        TicketTypeRepository types = mock(TicketTypeRepository.class);
        TicketRepository tickets = mock(TicketRepository.class);
        OrderRepository orders = mock(OrderRepository.class);
        OrderItemRepository orderItems = mock(OrderItemRepository.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        RedissonClient redisson = mock(RedissonClient.class);
        RLock rLock = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:15")).thenReturn(rLock);
        when(rLock.tryLock(anyLong(), anyLong(), eq(TimeUnit.SECONDS))).thenReturn(true);
        when(rLock.isHeldByCurrentThread()).thenReturn(true);
        TicketInventoryLock lock = new TicketInventoryLock(redisson, 0, 600);

        Event event = Event.builder().id(10L).status(EventStatus.OPEN).build();
        EventShowing s1 = EventShowing.builder().id(21L).event(event).status(ShowingStatus.OPEN).build();
        EventShowing s2 = EventShowing.builder().id(22L).event(event).status(ShowingStatus.OPEN).build();
        TicketType tier = TicketType.builder()
                .id(15L)
                .event(event)
                .showing(s1)
                .name("VIP")
                .price(new BigDecimal("500000"))
                .totalQuantity(50)
                .soldQuantity(0)
                .status(TicketTypeStatus.OPEN)
                .build();

        when(types.findByIdForUpdate(15L)).thenReturn(Optional.of(tier));
        when(orders.existsByOrderItemsTicketTypeId(15L)).thenReturn(false);
        when(showings.findById(22L)).thenReturn(Optional.of(s2));
        when(types.existsByShowingIdAndName(22L, "VIP")).thenReturn(true);

        TicketTypesService service = new TicketTypesService(
                events, showings, types, tickets, orders, orderItems, lock, noopTxTemplate(), CLOCK, publisher);
        assertThatThrownBy(() -> service.update(15L, TierReq.builder().showingId(22L).build()))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> assertThat(((AuthException) ex).getErrorCode()).isEqualTo("TIER_NAME_EXISTS"));
        assertThat(tier.getShowing().getId()).isEqualTo(21L);
    }

    @Test
    void updateEvent_sameTierNameAcrossDifferentShowings_acceptsUpdate() throws Exception {
        EventUpdateFixture fixture = eventUpdateFixture();
        EventsService eventsService = fixture.service();
        Event event = fixture.event();
        EventShowing s1 = fixture.showing();
        EventShowingRepository showings = fixture.showings();
        TicketTypeRepository types = fixture.types();

        // 1. Two showings each have a tier named "VIP" sent by id without showingId -> must NOT throw TIER_NAME_EXISTS
        EventReq multiShowingUpdate = EventReq.builder()
                .ticketTypes(List.of(
                        TierReq.builder().id(11L).name("VIP").price(new BigDecimal("600000")).totalQuantity(100).build(),
                        TierReq.builder().id(12L).name("VIP").price(new BigDecimal("600000")).totalQuantity(100).build()))
                .build();
        var editor = new org.springframework.security.authentication.TestingAuthenticationToken("editor", null, "showing.read.all");
        var dto = eventsService.updateEvent(10L, multiShowingUpdate, editor);
        assertThat(dto.getId()).isEqualTo(10L);
    }

    @Test
    void updateEvent_swappingTierNames_parksNamesBeforeFinalWrites() throws Exception {
        EventUpdateFixture fixture = eventUpdateFixture();
        EventsService eventsService = fixture.service();
        Event event = fixture.event();
        EventShowing s1 = fixture.showing();
        EventShowingRepository showings = fixture.showings();
        TicketTypeRepository types = fixture.types();
        var editor = new org.springframework.security.authentication.TestingAuthenticationToken("editor", null, "showing.read.all");
        TicketType s1Vip = TicketType.builder()
                .id(11L).event(event).showing(s1).name("VIP").price(new BigDecimal("500000"))
                .totalQuantity(100).soldQuantity(0).maxPerOrder(4).status(TicketTypeStatus.OPEN).build();
        TicketType s1Std = TicketType.builder()
                .id(12L).event(event).showing(s1).name("Standard").price(new BigDecimal("200000"))
                .totalQuantity(100).soldQuantity(0).maxPerOrder(4).status(TicketTypeStatus.OPEN).build();
        when(showings.findByEventIdOrderByStartTimeAscIdAsc(10L)).thenReturn(List.of(s1));
        when(types.findByShowingIdInOrderByIdAsc(List.of(21L))).thenReturn(List.of(s1Vip, s1Std));
        when(types.findByShowingIdOrderByIdAsc(21L)).thenReturn(List.of(s1Vip, s1Std));
        when(types.findByIdForUpdate(11L)).thenReturn(Optional.of(s1Vip));
        when(types.findByIdForUpdate(12L)).thenReturn(Optional.of(s1Std));

        List<String> saveSequence = new ArrayList<>();
        when(types.save(any(TicketType.class))).thenAnswer(inv -> {
            TicketType saved = inv.getArgument(0);
            saveSequence.add(saved.getId() + ":" + saved.getName());
            return saved;
        });

        eventsService.updateEvent(10L, EventReq.builder()
                .ticketTypes(List.of(
                        TierReq.builder().id(11L).name("Standard").totalQuantity(100).build(),
                        TierReq.builder().id(12L).name("VIP").totalQuantity(100).build()))
                .build(), editor);
        assertThat(saveSequence).hasSize(4);
        assertThat(saveSequence.get(0)).startsWith("11:__tmp_11_");
        assertThat(saveSequence.get(1)).startsWith("12:__tmp_12_");
        assertThat(saveSequence.get(2)).isEqualTo("11:Standard");
        assertThat(saveSequence.get(3)).isEqualTo("12:VIP");
        InOrder order = inOrder(types);
        order.verify(types).flush();
    }

    @Test
    void updateEvent_renamingToOmittedSoldTierName_throwsConflict() throws Exception {
        EventUpdateFixture fixture = eventUpdateFixture();
        EventsService eventsService = fixture.service();
        Event event = fixture.event();
        EventShowing s1 = fixture.showing();
        EventShowingRepository showings = fixture.showings();
        TicketTypeRepository types = fixture.types();
        var editor = new org.springframework.security.authentication.TestingAuthenticationToken("editor", null, "showing.read.all");
        TicketType s1Vip = TicketType.builder()
                .id(11L).event(event).showing(s1).name("VIP").price(new BigDecimal("500000"))
                .totalQuantity(100).soldQuantity(0).maxPerOrder(4).status(TicketTypeStatus.OPEN).build();
        TicketType s1Std = TicketType.builder()
                .id(12L).event(event).showing(s1).name("Standard").price(new BigDecimal("200000"))
                .totalQuantity(100).soldQuantity(0).maxPerOrder(4).status(TicketTypeStatus.OPEN).build();
        when(showings.findByEventIdOrderByStartTimeAscIdAsc(10L)).thenReturn(List.of(s1));
        when(types.findByShowingIdInOrderByIdAsc(List.of(21L))).thenReturn(List.of(s1Vip, s1Std));
        when(types.findByShowingIdOrderByIdAsc(21L)).thenReturn(List.of(s1Vip, s1Std));
        when(types.findByIdForUpdate(11L)).thenReturn(Optional.of(s1Vip));
        when(types.findByIdForUpdate(12L)).thenReturn(Optional.of(s1Std));
        s1Vip.setName("VIP");
        s1Vip.setSoldQuantity(3);
        s1Std.setName("Standard");
        assertThatThrownBy(() -> eventsService.updateEvent(10L, EventReq.builder()
                .ticketTypes(List.of(TierReq.builder().id(12L).name("VIP").totalQuantity(100).build()))
                .build(), editor))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> assertThat(((AuthException) ex).getErrorCode()).isEqualTo("TIER_NAME_EXISTS"));
    }

    private record EventUpdateFixture(EventsService service, Event event, EventShowing showing,
                                      EventShowingRepository showings, TicketTypeRepository types) {}

    private EventUpdateFixture eventUpdateFixture() throws Exception {
        EventRepository events = mock(EventRepository.class);
        EventShowingRepository showings = mock(EventShowingRepository.class);
        TicketTypeRepository types = mock(TicketTypeRepository.class);
        CategoryRepository categories = mock(CategoryRepository.class);
        OrganizerRepository organizers = mock(OrganizerRepository.class);
        UserRepository users = mock(UserRepository.class);
        OrderRepository orders = mock(OrderRepository.class);
        OrderItemRepository orderItems = mock(OrderItemRepository.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        RedissonClient redisson = mock(RedissonClient.class);
        RLock rLock11 = mock(RLock.class);
        RLock rLock12 = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:11")).thenReturn(rLock11);
        when(redisson.getLock("lock:ticket_type:12")).thenReturn(rLock12);
        when(rLock11.tryLock(anyLong(), anyLong(), eq(TimeUnit.SECONDS))).thenReturn(true);
        when(rLock12.tryLock(anyLong(), anyLong(), eq(TimeUnit.SECONDS))).thenReturn(true);
        when(rLock11.isHeldByCurrentThread()).thenReturn(true);
        when(rLock12.isHeldByCurrentThread()).thenReturn(true);
        TicketInventoryLock lock = new TicketInventoryLock(redisson, 0, 600);

        TicketTypesService ticketTypesService = new TicketTypesService(
                events, showings, types, mock(TicketRepository.class), orders, orderItems,
                lock, noopTxTemplate(), CLOCK, publisher);
        EventsService eventsService = new EventsService(
                mock(InventoryQueryService.class),
                mock(InventoryBroadcaster.class),
                events,
                showings,
                types,
                categories,
                organizers,
                users,
                orders,
                orderItems,
                lock,
                noopTxTemplate(),
                ticketTypesService,
                mock(CloudinaryStorageService.class),
                CLOCK,
                publisher);

        Category cat = Category.builder().id(1L).name("Âm nhạc").slug("am-nhac").build();
        Organizer org = Organizer.builder().id(1L).name("BTC").build();
        Event event = Event.builder()
                .id(10L)
                .title("Live Concert")
                .slug("live-concert")
                .venue("HN")
                .category(cat)
                .organizer(org)
                .startTime(LocalDateTime.now(CLOCK).plusDays(5))
                .endTime(LocalDateTime.now(CLOCK).plusDays(5).plusHours(3))
                .status(EventStatus.OPEN)
                .build();
        EventShowing s1 = EventShowing.builder().id(21L).event(event).startTime(event.getStartTime()).status(ShowingStatus.OPEN).build();
        EventShowing s2 = EventShowing.builder().id(22L).event(event).startTime(event.getStartTime().plusDays(1)).status(ShowingStatus.OPEN).build();

        TicketType t1 = TicketType.builder()
                .id(11L).event(event).showing(s1).name("VIP").price(new BigDecimal("500000"))
                .totalQuantity(100).soldQuantity(0).maxPerOrder(4).status(TicketTypeStatus.OPEN).build();
        TicketType t2 = TicketType.builder()
                .id(12L).event(event).showing(s2).name("VIP").price(new BigDecimal("500000"))
                .totalQuantity(100).soldQuantity(0).maxPerOrder(4).status(TicketTypeStatus.OPEN).build();

        when(events.existsById(10L)).thenReturn(true);
        when(events.findById(10L)).thenReturn(Optional.of(event));
        when(events.saveAndFlush(any(Event.class))).thenAnswer(inv -> inv.getArgument(0));
        when(showings.findByEventIdOrderByStartTimeAscIdAsc(10L)).thenReturn(List.of(s1, s2));
        when(types.findByShowingIdInOrderByIdAsc(List.of(21L, 22L))).thenReturn(List.of(t1, t2));
        when(types.findByShowingIdOrderByIdAsc(21L)).thenReturn(List.of(t1));
        when(types.findByShowingIdOrderByIdAsc(22L)).thenReturn(List.of(t2));
        when(types.findByIdForUpdate(11L)).thenReturn(Optional.of(t1));
        when(types.findByIdForUpdate(12L)).thenReturn(Optional.of(t2));
        when(orderItems.heldQuantitiesByTicketTypeIds(any(), any())).thenReturn(List.of());
        when(types.save(any(TicketType.class))).thenAnswer(inv -> inv.getArgument(0));
        return new EventUpdateFixture(eventsService, event, s1, showings, types);
    }
}
