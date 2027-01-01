package huce.fit.ezticket_backend.service.inventory;

import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.exception.GlobalExceptionHandler;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.exception.TicketException;
import huce.fit.ezticket_backend.controller.EventsController;
import huce.fit.ezticket_backend.controller.TicketTypesController;
import huce.fit.ezticket_backend.controller.TicketsController;
import huce.fit.ezticket_backend.dto.event.BannerUploadDto;
import huce.fit.ezticket_backend.dto.event.EventDto;
import huce.fit.ezticket_backend.dto.event.EventReq;
import huce.fit.ezticket_backend.dto.inventory.InventorySnapshot;
import huce.fit.ezticket_backend.dto.inventory.PublicEventResponse;
import huce.fit.ezticket_backend.dto.showing.ShowingDto;
import huce.fit.ezticket_backend.dto.showing.ShowingReq;
import huce.fit.ezticket_backend.dto.ticket.CheckInRequest;
import huce.fit.ezticket_backend.dto.ticket.CheckInResponse;
import huce.fit.ezticket_backend.dto.ticket.TicketDetailResponse;
import huce.fit.ezticket_backend.dto.ticket.TicketItemResponse;
import huce.fit.ezticket_backend.dto.ticket.TierDto;
import huce.fit.ezticket_backend.dto.ticket.TierReq;
import huce.fit.ezticket_backend.dto.ticket.VerifyTicketRequest;
import huce.fit.ezticket_backend.dto.ticket.VerifyTicketResponse;
import huce.fit.ezticket_backend.entity.Category;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.Organizer;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.entity.enums.ShowingStatus;
import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.service.EventsService;
import huce.fit.ezticket_backend.service.TicketTypesService;
import huce.fit.ezticket_backend.service.TicketsService;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import huce.fit.ezticket_backend.service.content.PublicHtml;
import huce.fit.ezticket_backend.service.inventory.InventoryQueryService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.redisson.api.RBucket;
import org.redisson.api.RedissonClient;
import org.redisson.client.RedisException;
import org.redisson.client.codec.StringCodec;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class GlobalExceptionHandlerAndInventoryTest {

    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-12-07T14:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final LocalDateTime NOW = LocalDateTime.now(CLOCK);

    @Mock EventRepository eventRepository;
    @Mock JdbcTemplate jdbcTemplate;
    @Mock RedissonClient redissonClient;
    @Mock EventsService eventsService;
    @Mock TicketsService ticketsService;
    @Mock TicketTypesService ticketTypesService;

    private final ObjectMapper mapper = new ObjectMapper();
    private MockMvc exceptionMvc;
    private MockMvc apiMvc;

    @RestController
    static class ProbeController {
        record ProbeReq(@NotBlank(message = "Tên bắt buộc") String name) {}

        @GetMapping("/probe/payment")
        String payment() { throw PaymentException.invalidSignature(); }

        @GetMapping("/probe/lock")
        String lock() { throw new PessimisticLockingFailureException("lock"); }

        @GetMapping("/probe/auth")
        String auth() { throw new AuthException(HttpStatus.UNAUTHORIZED, "UNAUTH", "Chưa đăng nhập"); }

        @GetMapping("/probe/ticket")
        String ticket() { throw TicketException.expired(); }

        @GetMapping("/probe/booking")
        String booking() { throw BookingException.soldOut(); }

        @GetMapping("/probe/denied")
        String denied() { throw new AccessDeniedException("denied"); }

        @PostMapping("/probe/valid")
        String valid(@Valid @RequestBody ProbeReq req) { return req.name(); }

        @GetMapping("/probe/no-resource")
        String noResource() throws NoResourceFoundException {
            throw new NoResourceFoundException(HttpMethod.GET, "/probe/no-resource");
        }

        @GetMapping("/probe/param")
        String param(@RequestParam Integer count) { return String.valueOf(count); }

        @GetMapping("/probe/path/{id}")
        String path(@PathVariable Long id) { return String.valueOf(id); }

        @GetMapping("/probe/upload-limit")
        String uploadLimit() { throw new MaxUploadSizeExceededException(1024L); }

        @GetMapping("/probe/integrity")
        String integrity() { throw new DataIntegrityViolationException("dup"); }

        @GetMapping("/probe/boom")
        String boom() throws Exception { throw new Exception("unexpected"); }
    }

    @BeforeEach
    void setup() {
        LocalValidatorFactoryBean validator = new LocalValidatorFactoryBean();
        validator.afterPropertiesSet();

        exceptionMvc = MockMvcBuilders.standaloneSetup(new ProbeController())
                .setControllerAdvice(new GlobalExceptionHandler())
                .setValidator(validator)
                .build();

        apiMvc = MockMvcBuilders.standaloneSetup(
                        new EventsController(eventsService),
                        new TicketsController(ticketsService),
                        new TicketTypesController(ticketTypesService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .setCustomArgumentResolvers(new PageableHandlerMethodArgumentResolver())
                .setValidator(validator)
                .build();
    }

    @Test
    void handleException_invalidPaymentSignature_returnsBadRequest() throws Exception {
        exceptionMvc.perform(get("/probe/payment"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVALID_PAYMENT_SIGNATURE"));
    }

    @Test
    void handleException_inventoryLockContention_returnsConflict() throws Exception {
        exceptionMvc.perform(get("/probe/lock"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("TICKET_BUSY"))
                .andExpect(jsonPath("$.errors.reason").value("TICKET_BUSY"));
    }

    @Test
    void handleException_malformedJson_returnsValidationError() throws Exception {
        exceptionMvc.perform(post("/probe/valid")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{bad-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"));
    }

    @Test
    void handleException_blankRequiredField_returnsFieldError() throws Exception {
        exceptionMvc.perform(post("/probe/valid")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.errors.name").value("Tên bắt buộc"));
    }

    @Test
    void handleException_authFailure_returnsUnauthorized() throws Exception {
        exceptionMvc.perform(get("/probe/auth"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("UNAUTH"));
    }

    @Test
    void handleException_expiredTicket_returnsConflict() throws Exception {
        exceptionMvc.perform(get("/probe/ticket"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("EXPIRED"))
                .andExpect(jsonPath("$.errors.reason").value("EXPIRED"));
    }

    @Test
    void handleException_soldOutBooking_returnsConflict() throws Exception {
        exceptionMvc.perform(get("/probe/booking"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("TICKET_SOLD_OUT"));
    }

    @Test
    void handleException_accessDenied_returnsForbidden() throws Exception {
        exceptionMvc.perform(get("/probe/denied"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN"));
    }

    @Test
    void handleException_missingResource_returnsNotFound() throws Exception {
        exceptionMvc.perform(get("/probe/no-resource"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode").value("RESOURCE_NOT_FOUND"));
    }

    @Test
    void handleException_unsupportedMethod_returnsMethodNotAllowed() throws Exception {
        exceptionMvc.perform(delete("/probe/payment"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.errorCode").value("METHOD_NOT_ALLOWED"));
    }

    @Test
    void handleException_missingParameter_returnsBadRequest() throws Exception {
        exceptionMvc.perform(get("/probe/param"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("BAD_REQUEST"));
    }

    @Test
    void handleException_invalidPathType_returnsBadRequest() throws Exception {
        exceptionMvc.perform(get("/probe/path/not-a-number"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("BAD_REQUEST"));
    }

    @Test
    void handleException_oversizedUpload_returnsFileTooLarge() throws Exception {
        exceptionMvc.perform(get("/probe/upload-limit"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("FILE_TOO_LARGE"));
    }

    @Test
    void handleException_integrityViolation_returnsConflict() throws Exception {
        exceptionMvc.perform(get("/probe/integrity"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("DATA_INTEGRITY_VIOLATION"));
    }

    @Test
    void handleException_unexpectedFailure_returnsInternalServerError() throws Exception {
        exceptionMvc.perform(get("/probe/boom"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.errorCode").value("INTERNAL_SERVER_ERROR"));
    }

    @Test
    void createReservation_expiredDeadline_throwsBookingUnavailable() throws Exception {
        ReservationStore store = new ReservationStore(redissonClient, CLOCK);

        assertThatThrownBy(() -> store.create(10L, "ORD-10", NOW))
                .isInstanceOf(BookingException.class)
                .hasFieldOrPropertyWithValue("errorCode", "BOOKING_UNAVAILABLE");
    }

    @Test
    void createReservation_futureDeadline_storesMarkerWithTtl() throws Exception {
        RBucket<Object> bucket = mock(RBucket.class);
        when(redissonClient.getBucket(ReservationStore.key(10L), StringCodec.INSTANCE)).thenReturn(bucket);
        ReservationStore store = new ReservationStore(redissonClient, CLOCK);
        store.create(10L, "ORD-10", NOW.plusMinutes(5));
        verify(bucket).set("ORD-10", Duration.ofMinutes(5));
    }

    @Test
    void removeReservation_existingMarker_deletesBucket() throws Exception {
        RBucket<Object> bucket = mock(RBucket.class);
        when(redissonClient.getBucket(ReservationStore.key(10L), StringCodec.INSTANCE)).thenReturn(bucket);
        ReservationStore store = new ReservationStore(redissonClient, CLOCK);
        store.remove(10L);
        verify(bucket).delete();
    }

    @Test
    void removeReservation_redisFailure_doesNotPropagate() throws Exception {
        RBucket<Object> bucket = mock(RBucket.class);
        when(redissonClient.getBucket(ReservationStore.key(10L), StringCodec.INSTANCE)).thenReturn(bucket);
        ReservationStore store = new ReservationStore(redissonClient, CLOCK);
        doThrow(new RedisException("redis down")).when(bucket).delete();
        store.remove(10L);
    }

    @Test
    void cleanHtml_nullInput_returnsEmpty() throws Exception {
        assertThat(PublicHtml.clean(null)).isEmpty();
    }

    @Test
    void extractText_nullInput_returnsEmpty() throws Exception {
        assertThat(PublicHtml.text(null)).isEmpty();
    }

    @Test
    void cleanHtml_unsafeMarkup_removesExecutableContent() throws Exception {
        String dirty = "<p onclick=\"alert(1)\">Hello <script>evil()</script><a href=\"https://example.com\">link</a></p>";
        String cleaned = PublicHtml.clean(dirty);
        assertThat(cleaned).doesNotContain("<script").doesNotContain("onclick").contains("nofollow noopener noreferrer");
    }

    @Test
    void extractText_htmlInput_returnsVisibleText() throws Exception {
        String dirty = "<p onclick=\"alert(1)\">Hello <script>evil()</script><a href=\"https://example.com\">link</a></p>";
        assertThat(PublicHtml.text(dirty)).isEqualTo("Hello link");
    }

    @Test
    void isPublicEvent_draftEvent_returnsFalse() throws Exception {
        InventoryQueryService service = new InventoryQueryService(eventRepository, jdbcTemplate, CLOCK);

        Event draft = Event.builder().id(1L).slug("draft").title("Draft").venue("HN").status(EventStatus.DRAFT).build();
        when(eventRepository.findById(1L)).thenReturn(Optional.of(draft));
        assertThat(service.isPublicEvent(1L)).isFalse();
    }

    @Test
    void isPublicEvent_openEvent_returnsTrue() throws Exception {
        InventoryQueryService service = new InventoryQueryService(eventRepository, jdbcTemplate, CLOCK);
        Event open = Event.builder()
                .id(2L)
                .slug("live")
                .title("Live Concert")
                .description("<p>Show<script>x()</script></p>")
                .venue("Stadium")
                .city("Hà Nội")
                .address("123 Street")
                .startTime(NOW.plusDays(3))
                .endTime(NOW.plusDays(3).plusHours(3))
                .status(EventStatus.OPEN)
                .category(Category.builder().id(9L).name("Music").slug("music").build())
                .organizer(Organizer.builder().id(7L).name("Org").description("<b>Desc</b><script>1</script>").build())
                .build();
        when(eventRepository.findById(2L)).thenReturn(Optional.of(open));
        assertThat(service.isPublicEvent(2L)).isTrue();
    }

    @Test
    void publicEvent_draftEvent_throwsBookingException() throws Exception {
        InventoryQueryService service = new InventoryQueryService(eventRepository, jdbcTemplate, CLOCK);

        Event draft = Event.builder().id(1L).slug("draft").title("Draft").venue("HN").status(EventStatus.DRAFT).build();
        when(eventRepository.findById(1L)).thenReturn(Optional.of(draft));
        assertThatThrownBy(() -> service.publicEvent(1L)).isInstanceOf(BookingException.class);
    }

    @Test
    void eventBySlug_draftEvent_throwsBookingException() throws Exception {
        InventoryQueryService service = new InventoryQueryService(eventRepository, jdbcTemplate, CLOCK);

        Event draft = Event.builder().id(1L).slug("draft").title("Draft").venue("HN").status(EventStatus.DRAFT).build();
        when(eventRepository.findBySlug("draft")).thenReturn(Optional.of(draft));
        assertThatThrownBy(() -> service.eventBySlug("draft")).isInstanceOf(BookingException.class);
    }

    @Test
    void closedSnapshot_closedEvent_returnsEmptyUnavailableInventory() throws Exception {
        InventoryQueryService service = new InventoryQueryService(eventRepository, jdbcTemplate, CLOCK);
        InventorySnapshot closed = service.closedSnapshot(2L, "stream-1", 4L, "EVENT_CLOSED");
        assertThat(closed.salesOpen()).isFalse();
        assertThat(closed.eventStatus()).isEqualTo(EventStatus.CLOSED);
        assertThat(closed.ticketTypes()).isEmpty();
    }

    @Test
    void listEvents_negativePage_throwsBookingException() throws Exception {
        InventoryQueryService service = new InventoryQueryService(eventRepository, jdbcTemplate, CLOCK);
        assertThatThrownBy(() -> service.listEvents(-1, 10)).isInstanceOf(BookingException.class);
    }

    @Test
    void listEvents_zeroPageSize_throwsBookingException() throws Exception {
        InventoryQueryService service = new InventoryQueryService(eventRepository, jdbcTemplate, CLOCK);
        assertThatThrownBy(() -> service.listEvents(0, 0)).isInstanceOf(BookingException.class);
    }

    @Test
    void listEvents_oversizedPage_throwsBookingException() throws Exception {
        InventoryQueryService service = new InventoryQueryService(eventRepository, jdbcTemplate, CLOCK);
        assertThatThrownBy(() -> service.listEvents(0, 101)).isInstanceOf(BookingException.class);
    }

    @Test
    void listEvents_mixedShowingStates_mapsSanitizedPublicInventory() throws Exception {
        InventoryQueryService service = new InventoryQueryService(eventRepository, jdbcTemplate, CLOCK);
        Event open = Event.builder()
                .id(2L)
                .slug("live")
                .title("Live Concert")
                .description("<p>Show<script>x()</script></p>")
                .venue("Stadium")
                .city("Hà Nội")
                .address("123 Street")
                .startTime(NOW.plusDays(3))
                .endTime(NOW.plusDays(3).plusHours(3))
                .status(EventStatus.OPEN)
                .category(Category.builder().id(9L).name("Music").slug("music").build())
                .organizer(Organizer.builder().id(7L).name("Org").description("<b>Desc</b><script>1</script>").build())
                .build();
        when(eventRepository.findPublicEvents(NOW, PageRequest.of(0, 12))).thenReturn(List.of(open));

        ResultSet rs = mock(ResultSet.class);
        when(rs.next()).thenReturn(true, true, true, false);
        when(rs.getLong("showing_id")).thenReturn(100L, 101L, 102L);
        when(rs.getLong("event_id")).thenReturn(2L);
        when(rs.getTimestamp("start_time")).thenReturn(
                Timestamp.valueOf(NOW.plusDays(1)),
                Timestamp.valueOf(NOW.plusDays(2)),
                Timestamp.valueOf(NOW.minusDays(1)));
        when(rs.getTimestamp("end_time")).thenReturn(null);
        when(rs.getString("showing_status")).thenReturn("OPEN", "CANCELLED", "OPEN");
        when(rs.getObject("id", Long.class)).thenReturn(200L, 201L, 202L);
        when(rs.getLong("held_quantity")).thenReturn(10L, 0L, 0L);
        when(rs.getInt("total_quantity")).thenReturn(10, 50, 50);
        when(rs.getInt("sold_quantity")).thenReturn(0, 0, 5);
        when(rs.getString("status")).thenReturn("OPEN", "OPEN", "OPEN");
        when(rs.getObject("max_per_order", Integer.class)).thenReturn(null, 2, 2);
        when(rs.getString("name")).thenReturn("VIP", "Regular", "Old");
        when(rs.getBigDecimal("price")).thenReturn(new BigDecimal("500000"), new BigDecimal("200000"), new BigDecimal("100000"));
        when(rs.getString("zone")).thenReturn("A", "B", "C");
        when(rs.getString("description")).thenReturn("<i>Front</i><script>bad</script>", "Back", "Past");

        when(jdbcTemplate.query(anyString(), any(ResultSetExtractor.class), any(), eq(2L)))
                .thenAnswer(inv -> ((ResultSetExtractor<?>) inv.getArgument(1)).extractData(rs));

        List<PublicEventResponse> listed = service.listEvents(0, 12);
        assertThat(listed).hasSize(1);
        PublicEventResponse res = listed.get(0);
        assertThat(res.descriptionText()).isEqualTo("Show");
        assertThat(res.salesOpen()).isTrue(); // future showing remains scheduled/open even when all tiers are temporarily held (SOLD_OUT)
        assertThat(res.showings()).hasSize(3);
        assertThat(res.showings().get(0).status()).isEqualTo(ShowingStatus.SOLD_OUT);
        assertThat(res.showings().get(0).ticketTypes().get(0).maxPerOrder()).isEqualTo(4);
        assertThat(res.showings().get(0).ticketTypes().get(0).description()).isEqualTo("<i>Front</i>");
        assertThat(res.showings().get(1).status()).isEqualTo(ShowingStatus.CANCELLED);
        assertThat(res.showings().get(1).ticketTypes().get(0).status()).isEqualTo(TicketTypeStatus.CLOSED);
        assertThat(res.showings().get(2).status()).isEqualTo(ShowingStatus.CLOSED);
    }

    @Test
    void listEvents_multipleEvents_readsAllInventoryInOneQuery() {
        var service = new InventoryQueryService(eventRepository, jdbcTemplate, CLOCK);
        var category = Category.builder().id(4L).name("Music").slug("music").build();
        var first = Event.builder().id(9L).category(category).status(EventStatus.OPEN).build();
        var second = Event.builder().id(2L).category(category).status(EventStatus.OPEN).build();
        when(eventRepository.findPublicEvents(NOW, PageRequest.of(0, 12))).thenReturn(List.of(first, second));
        when(jdbcTemplate.query(anyString(), any(ResultSetExtractor.class), any(), eq(9L), eq(2L)))
                .thenReturn(java.util.Map.of());

        assertThat(service.listEvents(0, 12)).extracting(PublicEventResponse::id).containsExactly(9L, 2L);
        verify(jdbcTemplate).query(anyString(), any(ResultSetExtractor.class), any(), eq(9L), eq(2L));
        org.mockito.Mockito.verifyNoMoreInteractions(jdbcTemplate);
    }

    @Test
    void eventBySlug_publicEvent_returnsEvent() throws Exception {
        when(jdbcTemplate.query(anyString(), any(ResultSetExtractor.class), any(), eq(2L)))
                .thenReturn(java.util.Map.of());
        InventoryQueryService service = new InventoryQueryService(eventRepository, jdbcTemplate, CLOCK);
        Event open = Event.builder()
                .id(2L)
                .slug("live")
                .title("Live Concert")
                .description("<p>Show<script>x()</script></p>")
                .venue("Stadium")
                .city("Hà Nội")
                .address("123 Street")
                .startTime(NOW.plusDays(3))
                .endTime(NOW.plusDays(3).plusHours(3))
                .status(EventStatus.OPEN)
                .category(Category.builder().id(9L).name("Music").slug("music").build())
                .organizer(Organizer.builder().id(7L).name("Org").description("<b>Desc</b><script>1</script>").build())
                .build();
        when(eventRepository.findBySlug("live")).thenReturn(Optional.of(open));
        assertThat(service.eventBySlug("live").slug()).isEqualTo("live");
    }

    @Test
    void listEvents_validPage_returnsUncachedResponse() throws Exception {
        when(eventsService.listPublicEvents(0, 12)).thenReturn(List.of());
        apiMvc.perform(get("/api/events").param("page", "0").param("size", "12"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"));
    }

    @Test
    void getEventBySlug_existingSlug_returnsUncachedEvent() throws Exception {
        PublicEventResponse slugEvent = new PublicEventResponse(
                1L, "Concert", "concert", "<p>Hi</p>", null, "Stage", "HN",
                null, null, EventStatus.OPEN, true, null, List.of(), null, null, List.of(), "Hi");
        when(eventsService.getBySlug("concert")).thenReturn(slugEvent);
        apiMvc.perform(get("/api/events/by-slug/concert"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.data.slug").value("concert"));
    }

    @Test
    void getInventory_existingEvent_returnsUncachedSnapshot() throws Exception {
        InventorySnapshot snap = new InventorySnapshot(1L, EventStatus.OPEN, true, "s", 1L, null, "POLL", List.of(), List.of());
        when(eventsService.getSnapshot(1L)).thenReturn(snap);
        apiMvc.perform(get("/api/events/1/inventory"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.data.eventId").value(1));
    }

    @Test
    void listAdminEvents_withoutShowingRead_returnsFilteredEvents() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        when(eventsService.listAdminEvents(false)).thenReturn(List.of(EventDto.builder().id(1L).title("Concert").build()));
        apiMvc.perform(get("/api/admin/events").principal(adminAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].title").value("Concert"));
    }

    @Test
    void uploadBanner_existingImage_returnsReusedBanner() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        MockMultipartFile file = new MockMultipartFile("file", "banner.png", "image/png", new byte[]{1, 2, 3});
        when(eventsService.uploadBanner(any(), eq("ticketbox_banners")))
                .thenReturn(BannerUploadDto.builder().url("https://cdn.example/b.png").publicId("b").reused(true).build());
        apiMvc.perform(multipart("/api/admin/events/banner").file(file).principal(adminAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.reused").value(true));
    }

    @Test
    void createEvent_validRequest_returnsCreatedEvent() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        when(eventsService.createEvent(any(EventReq.class), eq("admin@example.test"), eq(false)))
                .thenReturn(EventDto.builder().id(5L).title("New Event").build());
        apiMvc.perform(post("/api/admin/events")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(EventReq.builder().title("New Event").organizerName("Org").build())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.id").value(5));
    }

    @Test
    void updateEvent_validRequest_returnsUpdatedEvent() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        when(eventsService.updateEvent(eq(5L), any(EventReq.class), eq(adminAuth)))
                .thenReturn(EventDto.builder().id(5L).title("Updated").build());
        apiMvc.perform(put("/api/admin/events/5")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(EventReq.builder().title("Updated").build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.title").value("Updated"));
    }

    @Test
    void deleteEvent_existingId_delegatesDeletion() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        apiMvc.perform(delete("/api/admin/events/5").principal(adminAuth))
                .andExpect(status().isOk());
        verify(eventsService).deleteEvent(5L);
    }

    @Test
    void verifyTicket_validQr_returnsTicketCode() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        when(ticketsService.verify("qr.sig", 1L, 10L)).thenReturn(
                VerifyTicketResponse.builder().valid(true).code("TKT-1").buyer("An").ticketType("VIP").status("VALID").message("HỢP LỆ").build());
        apiMvc.perform(post("/api/tickets/verify")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(VerifyTicketRequest.builder().qrContent("qr.sig").eventId(1L).showingId(10L).build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.code").value("TKT-1"));
    }

    @Test
    void checkIn_validTicket_returnsUsedStatus() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        when(ticketsService.checkIn("TKT-1", 10L, "Gate A", "admin@example.test"))
                .thenReturn(CheckInResponse.builder().code("TKT-1").status("USED").gate("Gate A").build());
        apiMvc.perform(post("/api/tickets/TKT-1/check-in")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(CheckInRequest.builder().showingId(10L).gate("Gate A").build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("USED"));
    }

    @Test
    void listMyTickets_authenticatedUser_returnsTicketPage() throws Exception {
        var userAuth = new UsernamePasswordAuthenticationToken(
                "user@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        when(ticketsService.listMine(eq("user@example.test"), eq(null), eq(null), any()))
                .thenReturn(new PageImpl<>(
                        List.of(TicketItemResponse.builder().code("TKT-1").status("VALID").build()),
                        PageRequest.of(0, 10),
                        1));
        apiMvc.perform(get("/api/tickets/my").principal(userAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].code").value("TKT-1"));
    }

    @Test
    void getTicket_owner_returnsTicketDetails() throws Exception {
        var userAuth = new UsernamePasswordAuthenticationToken(
                "user@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        when(ticketsService.getDetail("TKT-1", "user@example.test", false))
                .thenReturn(TicketDetailResponse.builder().code("TKT-1").status("VALID").build());
        apiMvc.perform(get("/api/tickets/TKT-1").principal(userAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.code").value("TKT-1"));
    }

    @Test
    void getTicketPdf_readAllPermission_returnsPdfAttachment() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        byte[] pdfBytes = "%PDF-1.4\n".getBytes();
        when(ticketsService.getPdfBytes("TKT-1", "admin@example.test", true)).thenReturn(pdfBytes);
        apiMvc.perform(get("/api/tickets/TKT-1/pdf").principal(adminAuth))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"TKT-1.pdf\""))
                .andExpect(content().bytes(pdfBytes));
    }

    @Test
    void listPublicShowings_existingEvent_returnsShowings() throws Exception {
        when(ticketTypesService.listPublicShowings(1L)).thenReturn(List.of(ShowingDto.builder().id(10L).eventId(1L).build()));
        apiMvc.perform(get("/api/events/1/showings"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(10));
    }

    @Test
    void listAdminShowings_existingEvent_returnsOk() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        when(ticketTypesService.listShowings(1L)).thenReturn(List.of(ShowingDto.builder().id(10L).eventId(1L).build()));
        apiMvc.perform(get("/api/admin/events/1/showings").principal(adminAuth))
                .andExpect(status().isOk());
    }

    @Test
    void createShowing_validRequest_returnsCreatedShowing() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        when(ticketTypesService.createShowing(eq(1L), any(), eq(false))).thenReturn(ShowingDto.builder().id(11L).eventId(1L).build());
        apiMvc.perform(post("/api/admin/events/1/showings")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(ShowingReq.builder().startTime("2026-12-20T19:00").build())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.id").value(11));
    }

    @Test
    void updateShowing_validRequest_returnsOk() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        when(ticketTypesService.updateShowing(eq(11L), any(), eq(false))).thenReturn(ShowingDto.builder().id(11L).status("OPEN").build());
        apiMvc.perform(put("/api/admin/showings/11")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"OPEN\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void deleteShowing_existingId_delegatesDeletion() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        apiMvc.perform(delete("/api/admin/showings/11").principal(adminAuth))
                .andExpect(status().isOk());
        verify(ticketTypesService).deleteShowing(11L);
    }

    @Test
    void createTier_validShowing_returnsCreatedTier() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        TierDto tier = TierDto.builder().id(20L).showingId(10L).name("VIP").price(new BigDecimal("500000")).build();
        when(ticketTypesService.create(eq(10L), any(TierReq.class))).thenReturn(tier);
        apiMvc.perform(post("/api/admin/showings/10/ticket-types")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(TierReq.builder().name("VIP").price(new BigDecimal("500000")).totalQuantity(10).build())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.id").value(20));
    }

    @Test
    void createEventTier_validEvent_returnsCreated() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        TierDto tier = TierDto.builder().id(20L).showingId(10L).name("VIP").price(new BigDecimal("500000")).build();
        when(ticketTypesService.createForEvent(eq(1L), any(TierReq.class))).thenReturn(tier);
        apiMvc.perform(post("/api/admin/events/1/ticket-types")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"VIP\"}"))
                .andExpect(status().isCreated());
    }

    @Test
    void updateTier_validRequest_returnsOk() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        TierDto tier = TierDto.builder().id(20L).showingId(10L).name("VIP").price(new BigDecimal("500000")).build();
        when(ticketTypesService.update(eq(20L), any(TierReq.class))).thenReturn(tier);
        apiMvc.perform(put("/api/admin/ticket-types/20")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"VIP\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void deleteTier_existingId_delegatesDeletion() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@example.test", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("ticket.read.all")));
        apiMvc.perform(delete("/api/admin/ticket-types/20").principal(adminAuth))
                .andExpect(status().isOk());
        verify(ticketTypesService).delete(20L);
    }
}
