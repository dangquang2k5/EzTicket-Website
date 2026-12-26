package huce.fit.ezticket_backend.service;

import org.junit.jupiter.params.provider.CsvSource;

import org.junit.jupiter.params.ParameterizedTest;

import huce.fit.ezticket_backend.dto.ticket.CheckInResponse;
import huce.fit.ezticket_backend.dto.ticket.TicketDetailResponse;
import huce.fit.ezticket_backend.dto.ticket.VerifyTicketResponse;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.TicketStatus;
import huce.fit.ezticket_backend.entity.enums.UserRole;
import huce.fit.ezticket_backend.exception.TicketException;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import huce.fit.ezticket_backend.service.qr.QrPayloadCodec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.lang.reflect.Method;
import java.time.LocalDateTime;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

/**
 * SCRUM-29 unit tests (JUnit5 + Mockito, no real DB/Redis).
 * Covers: wrong signature, wrong event, used ticket, expired ticket,
 * atomic concurrent check-in (exactly 1 winner), and role guards.
 */
@ExtendWith(MockitoExtension.class)
class TicketsServiceTest {

    private static final String CODE = "11111111-1111-4111-8111-111111111111";

    @Mock
    private TicketRepository ticketRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private QrPayloadCodec qrPayloadCodec;
    @Mock
    private TicketPdfService ticketPdfService;

    @Spy
    private Clock bookingClock = Clock.fixed(Instant.parse("2026-10-23T11:30:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));

    @InjectMocks
    private TicketsService ticketsService;

    private User owner;
    private Event futureEvent;
    private Ticket validTicket;

    @BeforeEach
    void setUp() {
        owner = User.builder().id(7L).fullName("Nguyen Van A")
                .email("a@example.com").role(UserRole.USER).build();
        futureEvent = Event.builder().id(101L).title("Show X")
                .venue("Hall 1")
                .startTime(LocalDateTime.now(bookingClock).plusDays(1))
                .endTime(LocalDateTime.now(bookingClock).plusDays(2))
                .build();
        TicketType type = TicketType.builder().id(11L).name("VIP").showing(huce.fit.ezticket_backend.entity.EventShowing.builder().id(21L).event(futureEvent).startTime(futureEvent.getStartTime()).endTime(futureEvent.getEndTime()).build()).build();
        validTicket = Ticket.builder().id(1L).ticketCode(CODE)
                .user(owner).event(futureEvent).ticketType(type)
                .qrPayload(CODE + ".101.1700000000").qrSignature("sig")
                .status(TicketStatus.VALID).build();
    }

    private void stubValidQr() {
        when(qrPayloadCodec.verify(anyString())).thenReturn(
                new QrPayloadCodec.QrVerifyResult(true, CODE, 101L, 1700000000L));
        when(ticketRepository.findByTicketCode(CODE)).thenReturn(Optional.of(validTicket));
    }

    @Test
    void verify_validTicket_returnsHopLe() {
        stubValidQr();

        VerifyTicketResponse res = ticketsService.verify("qr", 101L, 21L);

        assertTrue(res.isValid());
        assertEquals("HỢP LỆ", res.getMessage());
        assertEquals(CODE, res.getCode());
        assertEquals(TicketStatus.VALID, validTicket.getStatus());
        org.mockito.Mockito.verify(ticketRepository).findDetailByTicketCode(CODE);
        org.mockito.Mockito.verify(ticketRepository).findByTicketCode(CODE);
        org.mockito.Mockito.verifyNoMoreInteractions(ticketRepository);
    }

    @Test
    void verify_badSignature_throws400() {
        when(qrPayloadCodec.verify(anyString())).thenReturn(
                new QrPayloadCodec.QrVerifyResult(false, null, null, null));

        TicketException ex = assertThrows(TicketException.class,
                () -> ticketsService.verify("fake", null, 21L));

        org.mockito.Mockito.verifyNoInteractions(ticketRepository);
        assertEquals("INVALID_SIGNATURE", ex.getErrorCode());
        assertEquals(HttpStatus.BAD_REQUEST, ex.getHttpStatus());
        assertEquals("VÉ KHÔNG HỢP LỆ", ex.getMessage());
    }

    @Test
    void verify_wrongEventParam_throws400() {
        stubValidQr();

        TicketException ex = assertThrows(TicketException.class,
                () -> ticketsService.verify("qr", 999L, 21L));

        assertEquals("WRONG_EVENT", ex.getErrorCode());
        assertEquals(HttpStatus.BAD_REQUEST, ex.getHttpStatus());
    }

    @Test
    void verify_qrEmbeddedEventMismatch_throws400() {
        when(qrPayloadCodec.verify(anyString())).thenReturn(
                new QrPayloadCodec.QrVerifyResult(true, CODE, 555L, 1700000000L));
        when(ticketRepository.findByTicketCode(CODE)).thenReturn(Optional.of(validTicket));

        TicketException ex = assertThrows(TicketException.class,
                () -> ticketsService.verify("qr", null, 21L));

        assertEquals("WRONG_EVENT", ex.getErrorCode());
    }

    @Test
    void verify_usedTicket_throws409WithTimestamp() {
        Ticket used = Ticket.builder().ticketCode(CODE).user(owner)
                .event(futureEvent).ticketType(validTicket.getTicketType())
                .qrPayload("p").qrSignature("s").status(TicketStatus.USED)
                .checkedInAt(LocalDateTime.of(2026, 8, 15, 20, 30, 45))
                .build();
        when(qrPayloadCodec.verify(anyString())).thenReturn(
                new QrPayloadCodec.QrVerifyResult(true, CODE, 101L, 1700000000L));
        when(ticketRepository.findByTicketCode(CODE)).thenReturn(Optional.of(used));

        TicketException ex = assertThrows(TicketException.class,
                () -> ticketsService.verify("qr", 101L, 21L));

        assertEquals("ALREADY_USED", ex.getErrorCode());
        assertEquals(HttpStatus.CONFLICT, ex.getHttpStatus());
        assertEquals("CẢNH BÁO: VÉ ĐÃ SỬ DỤNG LÚC [20:30:45]", ex.getMessage());
    }

    @Test
    void verify_pastEvent_throwsExpired409() {
        Event past = Event.builder().id(101L).title("Old")
                .startTime(LocalDateTime.now(bookingClock).minusDays(2))
                .endTime(LocalDateTime.now(bookingClock).minusDays(1)).build();
        validTicket.getTicketType().getShowing().setEndTime(past.getEndTime());
        Ticket t = Ticket.builder().ticketCode(CODE).user(owner).event(past)
                .ticketType(validTicket.getTicketType())
                .qrPayload("p").qrSignature("s").status(TicketStatus.VALID).build();
        when(qrPayloadCodec.verify(anyString())).thenReturn(
                new QrPayloadCodec.QrVerifyResult(true, CODE, 101L, 1700000000L));
        when(ticketRepository.findByTicketCode(CODE)).thenReturn(Optional.of(t));

        TicketException ex = assertThrows(TicketException.class,
                () -> ticketsService.verify("qr", 101L, 21L));

        assertEquals("EXPIRED", ex.getErrorCode());
        assertEquals(HttpStatus.CONFLICT, ex.getHttpStatus());
    }

    @Test
    void checkIn_validTicket_flipsToUsed() {
        when(ticketRepository.findByTicketCode(CODE)).thenReturn(Optional.of(validTicket));
        when(userRepository.findByEmail("admin@ezticket.vn")).thenReturn(Optional.empty());
        when(ticketRepository.checkInWithoutStaff(eq(CODE), eq(21L), any(), eq("A1"))).thenReturn(1);

        CheckInResponse res = ticketsService.checkIn(CODE, 21L, "A1", "admin@ezticket.vn");

        assertEquals("USED", res.getStatus());
        assertEquals("A1", res.getGate());
    }

    @Test
    void checkIn_knownStaff_linksStaffAtomically() {
        User admin = User.builder().id(9L).email("admin@ezticket.vn").role(UserRole.ADMIN).build();
        when(ticketRepository.findByTicketCode(CODE)).thenReturn(Optional.of(validTicket));
        when(userRepository.findByEmail("admin@ezticket.vn")).thenReturn(Optional.of(admin));
        when(userRepository.getReferenceById(9L)).thenReturn(admin);
        when(ticketRepository.checkIn(eq(CODE), eq(21L), any(), eq("A"), eq(admin))).thenReturn(1);

        CheckInResponse res = ticketsService.checkIn(CODE, 21L, "A", "admin@ezticket.vn");

        assertEquals("USED", res.getStatus());
        org.mockito.Mockito.verify(ticketRepository).checkIn(CODE, 21L,
                LocalDateTime.of(2026, 10, 23, 18, 30), "A", admin);
    }

    @Test
    void checkIn_rescan_throws409WithOldTime() {
        Ticket used = Ticket.builder().ticketCode(CODE).user(owner)
                .event(futureEvent).ticketType(validTicket.getTicketType())
                .status(TicketStatus.USED)
                .checkInGate("B").checkedInAt(LocalDateTime.of(2026, 8, 15, 18, 20, 0))
                .build();
        // First lookup sees VALID, atomic UPDATE loses (0 rows), reload sees USED.
        when(ticketRepository.findByTicketCode(CODE))
                .thenReturn(Optional.of(validTicket), Optional.of(used));
        when(userRepository.findByEmail("admin@ezticket.vn")).thenReturn(Optional.empty());
        when(ticketRepository.checkInWithoutStaff(eq(CODE), eq(21L), any(), eq("A1"))).thenReturn(0);

        TicketException ex = assertThrows(TicketException.class,
                () -> ticketsService.checkIn(CODE, 21L, "A1", "admin@ezticket.vn"));

        assertEquals("ALREADY_USED", ex.getErrorCode());
        assertEquals("B", used.getCheckInGate());
        assertEquals("CẢNH BÁO: VÉ ĐÃ SỬ DỤNG LÚC [18:20:00]", ex.getMessage());
    }

    @Test
    void checkIn_twoConcurrentRequests_onlyOneSucceeds() throws Exception {
        when(ticketRepository.findByTicketCode(CODE)).thenReturn(Optional.of(validTicket));
        when(userRepository.findByEmail("staff@ezticket.vn")).thenReturn(Optional.empty());
        // Simulate atomic UPDATE ... WHERE status='VALID': exactly one caller gets row-count 1.
        AtomicInteger winners = new AtomicInteger(0);
        when(ticketRepository.checkInWithoutStaff(eq(CODE), eq(21L), any(), eq("A1")))
                .thenAnswer(inv -> winners.getAndIncrement() == 0 ? 1 : 0);
        // After losing the race the reload still reports ALREADY_USED (BR-25).
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            Future<String> f1 = pool.submit(() -> {
                start.await();
                try {
                    ticketsService.checkIn(CODE, 21L, "A1", "staff@ezticket.vn");
                    return "OK";
                } catch (TicketException e) {
                    return e.getErrorCode();
                }
            });
            Future<String> f2 = pool.submit(() -> {
                start.await();
                try {
                    ticketsService.checkIn(CODE, 21L, "A1", "staff@ezticket.vn");
                    return "OK";
                } catch (TicketException e) {
                    return e.getErrorCode();
                }
            });
            start.countDown();
            String r1 = f1.get();
            String r2 = f2.get();
            int ok = (r1.equals("OK") ? 1 : 0) + (r2.equals("OK") ? 1 : 0);
            assertEquals(1, ok, "exactly one concurrent check-in must succeed, got " + r1 + "/" + r2);
            assertTrue(r1.equals("ALREADY_USED") || r2.equals("ALREADY_USED"));
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void getDetail_nonOwnerNonAdmin_throws403() {
        when(ticketRepository.findDetailByTicketCode(CODE)).thenReturn(Optional.of(validTicket));

        TicketException ex = assertThrows(TicketException.class,
                () -> ticketsService.getDetail(CODE, "other@example.com", false));

        assertEquals(HttpStatus.FORBIDDEN, ex.getHttpStatus());
    }

    @Test
    void getDetail_readAllAccess_returnsAnotherUsersTicket() {
        when(ticketRepository.findDetailByTicketCode(CODE)).thenReturn(Optional.of(validTicket));

        TicketDetailResponse res = ticketsService.getDetail(CODE, "admin@ezticket.vn", true);

        assertEquals(CODE, res.getCode());
    }

    @Test
    void getPdfBytes_owner_returnsPdfFromPdfService() {
        when(ticketRepository.findByTicketCode(CODE)).thenReturn(Optional.of(validTicket));
        when(ticketPdfService.getPdfBytes(1L)).thenReturn(new byte[]{1, 2, 3});

        byte[] pdf = ticketsService.getPdfBytes(CODE, "a@example.com", false);

        assertEquals(3, pdf.length);
    }

    @ParameterizedTest
    @CsvSource({"verify,ticket.verify", "checkIn,ticket.checkin"})
    void authorizeTicketAction_controllerMethod_declaresRequiredPermission(String method, String permission) {
        Method m = findControllerMethod(method);
        org.springframework.security.access.prepost.PreAuthorize annotation =
                m.getAnnotation(org.springframework.security.access.prepost.PreAuthorize.class);
        org.junit.jupiter.api.Assertions.assertNotNull(annotation);
        assertEquals("hasAuthority('" + permission + "')", annotation.value());
    }

    private Method findControllerMethod(String name) {
        for (Method m : huce.fit.ezticket_backend.controller.TicketsController.class.getDeclaredMethods()) {
            if (m.getName().equals(name)) {
                return m;
            }
        }
        throw new IllegalStateException("method not found: " + name);
    }

    @Test
    void listMine_owner_returnsOnlyPersonalTickets() {
        var page = org.springframework.data.domain.PageRequest.of(0, 10);
        var second = Ticket.builder().ticketCode("V2").user(owner).ticketType(validTicket.getTicketType())
                .event(futureEvent).status(TicketStatus.VALID).build();
        when(ticketRepository.searchMine(eq(owner.getEmail()), eq(null), any(), any(), eq(page)))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(java.util.List.of(validTicket, second)));
        var result = ticketsService.listMine(owner.getEmail(), null, null, page);
        assertEquals(java.util.List.of(CODE, "V2"), result.stream().map(t -> t.getCode()).toList());
    }

    @Test
    void getDetail_owner_returnsTicketQr() {
        when(ticketRepository.findDetailByTicketCode(CODE)).thenReturn(Optional.of(validTicket));
        var result = ticketsService.getDetail(CODE, owner.getEmail(), false);
        assertEquals(CODE, result.getCode());
        assertEquals(futureEvent.getTitle(), result.getEventTitle());
        assertEquals(validTicket.getQrPayload() + ".sig", result.getQrContent());
    }

    @Test
    void getPdfBytes_nonOwner_deniesAccessBeforeRendering() {
        when(ticketRepository.findDetailByTicketCode(CODE)).thenReturn(Optional.of(validTicket));
        assertEquals("FORBIDDEN", assertThrows(TicketException.class,
                () -> ticketsService.getPdfBytes(CODE, "other@example.test", false)).getErrorCode());
        org.mockito.Mockito.verifyNoInteractions(ticketPdfService);
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({"CANCELLED,TICKET_CANCELLED", "EXPIRED,EXPIRED"})
    void checkIn_unusableTicket_preservesStatus(TicketStatus status, String error) {
        validTicket.setStatus(status);
        when(ticketRepository.findByTicketCode(CODE)).thenReturn(Optional.of(validTicket));
        assertEquals(error, assertThrows(TicketException.class,
                () -> ticketsService.checkIn(CODE, 21L, "A", "staff")).getErrorCode());
        assertEquals(status, validTicket.getStatus());
        org.junit.jupiter.api.Assertions.assertNull(validTicket.getCheckedInAt());
        org.mockito.Mockito.verify(ticketRepository).findByTicketCode(CODE);
        org.mockito.Mockito.verifyNoMoreInteractions(ticketRepository);
    }

    @Test
    void checkIn_unknownCode_rejectsWithoutWrite() {
        assertEquals("TICKET_NOT_FOUND", assertThrows(TicketException.class,
                () -> ticketsService.checkIn(CODE, 21L, "A", "staff")).getErrorCode());
        org.mockito.Mockito.verify(ticketRepository).findByTicketCode(CODE);
        org.mockito.Mockito.verifyNoMoreInteractions(ticketRepository);
    }
}
