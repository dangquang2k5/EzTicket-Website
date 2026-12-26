package huce.fit.ezticket_backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import huce.fit.ezticket_backend.dto.event.EventDto;
import huce.fit.ezticket_backend.dto.event.EventReq;
import huce.fit.ezticket_backend.dto.showing.ShowingReq;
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
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

class EventsServiceTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-11-26T03:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));

    private EventRepository eventRepository;
    private EventShowingRepository showingRepository;
    private TicketTypeRepository ticketTypeRepository;
    private CategoryRepository categoryRepository;
    private OrganizerRepository organizerRepository;
    private TicketTypesService ticketTypesService;
    private EventsService eventsService;

    @BeforeEach
    void setUp() {
        eventRepository = mock(EventRepository.class);
        showingRepository = mock(EventShowingRepository.class);
        ticketTypeRepository = mock(TicketTypeRepository.class);
        categoryRepository = mock(CategoryRepository.class);
        organizerRepository = mock(OrganizerRepository.class);
        OrderRepository orderRepository = mock(OrderRepository.class);
        OrderItemRepository orderItemRepository = mock(OrderItemRepository.class);
        TicketInventoryLock inventoryLock = mock(TicketInventoryLock.class);
        TransactionTemplate txTemplate = new TransactionTemplate() {
            @Override
            public <T> T execute(TransactionCallback<T> action) {
                return action.doInTransaction(mock(TransactionStatus.class));
            }
        };
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        ticketTypesService = new TicketTypesService(
                eventRepository, showingRepository, ticketTypeRepository, mock(TicketRepository.class),
                orderRepository, orderItemRepository, inventoryLock, txTemplate, CLOCK, publisher);

        eventsService = new EventsService(
                mock(InventoryQueryService.class),
                mock(InventoryBroadcaster.class),
                eventRepository,
                showingRepository,
                ticketTypeRepository,
                categoryRepository,
                organizerRepository,
                mock(UserRepository.class),
                orderRepository,
                orderItemRepository,
                inventoryLock,
                txTemplate,
                ticketTypesService,
                mock(CloudinaryStorageService.class),
                CLOCK,
                publisher);

        Category music = Category.builder().id(1L).name("Âm nhạc").slug("am-nhac").build();
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(music));
        when(eventRepository.existsBySlug(any())).thenReturn(false);
        when(eventRepository.saveAndFlush(any(Event.class))).thenAnswer(inv -> {
            Event e = inv.getArgument(0);
            if (e.getId() == null) e.setId(100L);
            return e;
        });
        AtomicLong orgSeq = new AtomicLong(50L);
        when(organizerRepository.save(any(Organizer.class))).thenAnswer(inv -> {
            Organizer o = inv.getArgument(0);
            if (o.getId() == null) o.setId(orgSeq.incrementAndGet());
            return o;
        });
        AtomicLong showingSeq = new AtomicLong(200L);
        when(showingRepository.saveAndFlush(any(EventShowing.class))).thenAnswer(inv -> {
            EventShowing s = inv.getArgument(0);
            if (s.getId() == null) s.setId(showingSeq.incrementAndGet());
            return s;
        });
        when(ticketTypeRepository.save(any(TicketType.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void createEvent_withoutOrganizerName_throwsOrganizerNameRequired() {
        EventReq draftReq = EventReq.builder()
                .title("Sự kiện thiếu BTC")
                .categoryId(1L)
                .venue("Nhà hát Lớn")
                .status("DRAFT")
                .build();

        assertThatThrownBy(() -> eventsService.createEvent(draftReq, null, true))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> {
                    AuthException ae = (AuthException) ex;
                    assertThat(ae.getHttpStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(ae.getErrorCode()).isEqualTo("ORGANIZER_NAME_REQUIRED");
                });
    }

    @Test
    void updateEvent_clearingOrganizerName_throwsOrganizerNameRequired() {
        Organizer org = Organizer.builder().id(51L).name("BTC Cũ").build();
        Event existing = Event.builder().id(100L).title("Sự kiện").slug("su-kien").venue("HN")
                .organizer(org).status(EventStatus.DRAFT).build();
        when(eventRepository.findById(100L)).thenReturn(Optional.of(existing));

        EventReq req = EventReq.builder()
                .organizerName("   ")
                .build();

        assertThatThrownBy(() -> eventsService.updateEvent(100L, req, null))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> {
                    AuthException ae = (AuthException) ex;
                    assertThat(ae.getHttpStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(ae.getErrorCode()).isEqualTo("ORGANIZER_NAME_REQUIRED");
                });
    }

    @Test
    void createEvent_emptyCategoryCatalog_throwsCategoryRequired() {
        EventReq req = EventReq.builder().title("Draft").organizerName("Organizer").status("DRAFT").build();
        assertThatThrownBy(() -> eventsService.createEvent(req, null, false))
                .isInstanceOfSatisfying(AuthException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo("CATEGORY_REQUIRED"));
        verify(categoryRepository, never()).save(any(Category.class));
    }

    @Test
    void createEvent_draftWithoutScheduleOrTiers_allowsBlankDatesAndCreatesZeroShowings() {
        EventReq req = EventReq.builder()
                .title("Sự kiện Nháp")
                .categoryId(1L)
                .venue("Nhà hát Lớn")
                .address("Số 1 Tràng Tiền")
                .city("Lâm Đồng")
                .organizerName("Ban Tổ Chức Nháp")
                .status("DRAFT")
                .ticketTypes(List.of())
                .build();

        EventDto dto = eventsService.createEvent(req, null, true);

        verify(showingRepository, never()).saveAndFlush(any(EventShowing.class));
        verify(ticketTypeRepository, never()).save(any(TicketType.class));
        assertThat(dto.getStatus()).isEqualTo("DRAFT");
        assertThat(dto.getStartTime()).isNull();
        assertThat(dto.getEndTime()).isNull();
        assertThat(dto.getAddress()).isEqualTo("Số 1 Tràng Tiền");
        assertThat(dto.getCity()).isEqualTo("Lâm Đồng");
        assertThat(dto.getOrganizerName()).isEqualTo("Ban Tổ Chức Nháp");
    }

    @Test
    void createEvent_openWithoutSchedule_throwsScheduleRequired() {
        EventReq req = EventReq.builder()
                .title("Sự kiện Mở bán thiếu lịch")
                .categoryId(1L)
                .venue("Nhà hát Lớn")
                .organizerName("BTC Test")
                .status("OPEN")
                .build();

        assertThatThrownBy(() -> eventsService.createEvent(req, null, true))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> {
                    AuthException ae = (AuthException) ex;
                    assertThat(ae.getHttpStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(ae.getErrorCode()).isEqualTo("SCHEDULE_REQUIRED");
                });
    }

    @Test
    void createEvent_draftWithTiersButNoSchedule_throwsScheduleRequiredForTiers() {
        EventReq req = EventReq.builder()
                .title("Sự kiện Nháp có vé thiếu suất")
                .categoryId(1L)
                .venue("Nhà hát Lớn")
                .organizerName("BTC Test")
                .status("DRAFT")
                .ticketTypes(List.of(TierReq.builder()
                        .name("VIP")
                        .price(new BigDecimal("500000"))
                        .totalQuantity(50)
                        .build()))
                .build();

        assertThatThrownBy(() -> eventsService.createEvent(req, null, true))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> {
                    AuthException ae = (AuthException) ex;
                    assertThat(ae.getHttpStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(ae.getErrorCode()).isEqualTo("SCHEDULE_REQUIRED_FOR_TIERS");
                });
    }

    @Test
    void createEvent_multipleShowingsAndFullOrganizerAndTierAttributes_persistsAllDetails() {
        when(organizerRepository.findFirstByNameIgnoreCase("SoundWave Corp")).thenReturn(Optional.empty());

        EventReq req = EventReq.builder()
                .title("Đêm nhạc Nhiều Suất")
                .categoryId(1L)
                .venue("Cung Văn hóa")
                .address("91 Trần Hưng Đạo, Hoàn Kiếm")
                .city("Hà Nội")
                .bannerUrl("https://res.cloudinary.com/demo/image/upload/banner.jpg")
                .organizerName("SoundWave Corp")
                .organizerLogoUrl("https://res.cloudinary.com/demo/image/upload/logo.png")
                .organizerDescription("Đơn vị tổ chức chuyên nghiệp")
                .organizerContactEmail("hello@soundwave.vn")
                .organizerContactPhone("0901234567")
                .status("OPEN")
                .showings(List.of(
                        ShowingReq.builder().startTime("2026-12-10T19:00").endTime("2026-12-10T22:00").status("OPEN").build(),
                        ShowingReq.builder().startTime("2026-12-11T19:00").endTime("2026-12-11T22:30").status("CLOSED").build()))
                .ticketTypes(List.of(
                        TierReq.builder()
                                .showingIndex(0)
                                .name("VIP")
                                .price(new BigDecimal("1500000"))
                                .totalQuantity(100)
                                .maxPerOrder(2)
                                .zone("Khu A")
                                .description("Tặng lightstick")
                                .status("OPEN")
                                .build(),
                        TierReq.builder()
                                .showingIndex(1)
                                .name("VIP")
                                .price(new BigDecimal("1800000"))
                                .totalQuantity(80)
                                .maxPerOrder(6)
                                .zone("Khu B")
                                .description("Check-in ưu tiên")
                                .status("CLOSED")
                                .build()))
                .build();

        EventDto dto = eventsService.createEvent(req, null, true);

        ArgumentCaptor<EventShowing> showingCaptor = ArgumentCaptor.forClass(EventShowing.class);
        verify(showingRepository, times(2)).saveAndFlush(showingCaptor.capture());
        List<EventShowing> savedShowings = showingCaptor.getAllValues();
        assertThat(savedShowings.get(0).getStatus()).isEqualTo(ShowingStatus.OPEN);
        assertThat(savedShowings.get(1).getStatus()).isEqualTo(ShowingStatus.CLOSED);

        ArgumentCaptor<TicketType> tierCaptor = ArgumentCaptor.forClass(TicketType.class);
        verify(ticketTypeRepository, times(2)).save(tierCaptor.capture());
        List<TicketType> savedTiers = tierCaptor.getAllValues();
        assertThat(savedTiers.get(0).getShowing().getId()).isEqualTo(savedShowings.get(0).getId());
        assertThat(savedTiers.get(0).getZone()).isEqualTo("Khu A");
        assertThat(savedTiers.get(0).getMaxPerOrder()).isEqualTo(2);
        assertThat(savedTiers.get(0).getDescription()).isEqualTo("Tặng lightstick");
        assertThat(savedTiers.get(0).getStatus()).isEqualTo(TicketTypeStatus.OPEN);

        assertThat(savedTiers.get(1).getShowing().getId()).isEqualTo(savedShowings.get(1).getId());
        assertThat(savedTiers.get(1).getZone()).isEqualTo("Khu B");
        assertThat(savedTiers.get(1).getMaxPerOrder()).isEqualTo(6);
        assertThat(savedTiers.get(1).getDescription()).isEqualTo("Check-in ưu tiên");
        assertThat(savedTiers.get(1).getStatus()).isEqualTo(TicketTypeStatus.CLOSED);

        assertThat(dto.getStartTime()).isEqualTo(LocalDateTime.of(2026, 12, 10, 19, 0).toString());
        assertThat(dto.getEndTime()).isEqualTo(LocalDateTime.of(2026, 12, 11, 22, 30).toString());
        assertThat(dto.getAddress()).isEqualTo("91 Trần Hưng Đạo, Hoàn Kiếm");
        assertThat(dto.getOrganizerName()).isEqualTo("SoundWave Corp");
        assertThat(dto.getOrganizerDescription()).isEqualTo("Đơn vị tổ chức chuyên nghiệp");
        assertThat(dto.getOrganizerContactEmail()).isEqualTo("hello@soundwave.vn");
        assertThat(dto.getOrganizerContactPhone()).isEqualTo("0901234567");
        assertThat(EventStatus.valueOf(dto.getStatus())).isEqualTo(EventStatus.OPEN);
    }

    @Test
    void createEvent_invalidOrganizerEmail_throwsBadRequest() {
        EventReq req = EventReq.builder()
                .title("Sự kiện sai email")
                .categoryId(1L)
                .venue("Nhà hát")
                .status("DRAFT")
                .organizerName("BTC")
                .organizerContactEmail("not-an-email")
                .build();

        assertThatThrownBy(() -> eventsService.createEvent(req, null, true))
                .isInstanceOf(AuthException.class)
                .satisfies(ex -> {
                    AuthException ae = (AuthException) ex;
                    assertThat(ae.getHttpStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(ae.getErrorCode()).isEqualTo("INVALID_ORGANIZER_EMAIL");
                });
    }

    private EventReq openEvent(String start, boolean withTier) {
        return EventReq.builder().title("E1").organizerName("BTC").categoryId(1L)
                .status("OPEN").startTime(start)
                .ticketTypes(withTier ? List.of(TierReq.builder().name("A").price(new BigDecimal("100000"))
                        .totalQuantity(20).maxPerOrder(4).status("OPEN").build()) : List.of()).build();
    }

    @Test
    void createEvent_startsNow_rejectsBeforeSave() {
        assertThatThrownBy(() -> eventsService.createEvent(openEvent("2026-11-26T10:00", true), null, true))
                .extracting("errorCode").isEqualTo("INVALID_START_TIME");
        verify(eventRepository, never()).saveAndFlush(any());
    }

    @Test
    void createEvent_openWithoutTiers_rejectsBeforeSave() {
        assertThatThrownBy(() -> eventsService.createEvent(openEvent("2026-11-27T10:00", false), null, true))
                .extracting("errorCode").isEqualTo("TIER_REQUIRED");
        verify(eventRepository, never()).saveAndFlush(any());
    }

    @Test
    void createEvent_futureTier_opensSales() {
        var result = eventsService.createEvent(openEvent("2026-11-27T10:00", true), null, true);
        assertThat(result.getStatus()).isEqualTo("OPEN");
        var saved = ArgumentCaptor.forClass(TicketType.class);
        verify(ticketTypeRepository).save(saved.capture());
        assertThat(saved.getValue().getPrice()).isEqualByComparingTo("100000");
        assertThat(saved.getValue().getTotalQuantity()).isEqualTo(20);
    }
}
