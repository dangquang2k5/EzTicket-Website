package huce.fit.ezticket_backend.service;

import huce.fit.ezticket_backend.dto.ticket.CheckInResponse;
import huce.fit.ezticket_backend.dto.ticket.TicketDetailResponse;
import huce.fit.ezticket_backend.dto.ticket.TicketItemResponse;
import huce.fit.ezticket_backend.dto.ticket.VerifyTicketResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.OrderItem;
import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.TicketStatus;
import huce.fit.ezticket_backend.exception.TicketException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import huce.fit.ezticket_backend.service.qr.QrPayloadCodec;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.Clock;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Ticket business logic (SCRUM-29, class diagram: TicketsService).
 * Controller -&gt; Service -&gt; Repository. No business logic in the controller.
 *
 * <p>Phat hanh ve (SCRUM-27): BR-08, BR-09, BR-12.
 * <p>C-04 default (DD format): QR verify is delegated to {@link QrPayloadCodec};
 * this class never re-implements signature logic.
 * BR-17: users only see their own tickets (others -&gt; 403), admins see everything.
 * BR-24: a ticket past {@code events.end_time} is EXPIRED.
 * BR-25 [GĐ2]: verify checks the HMAC signature FIRST, then existence/event/status,
 * and never changes state; check-in flips VALID -&gt; USED with one atomic UPDATE.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TicketsService {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm:ss");

    private final TicketRepository ticketRepository;
    private final UserRepository userRepository;
    private final QrPayloadCodec qrPayloadCodec;
    private final TicketPdfService ticketPdfService;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final Clock bookingClock;

    @Transactional(readOnly = true)
    public List<Ticket> findIssuedTickets(Long orderId) {
        return ticketRepository.findByOrderId(orderId);
    }

    /**
     * Sinh ve dien tu cho don da PAID (BR-08, BR-09, BR-12).
     * Moi don vi trong order_items sinh dung mot ve, ticketCode = UUID v4 (C-04 theo DD).
     * Idempotent: don da co ve thi tra lai danh sach cu, khong sinh lan hai.
     */
    @Transactional
    public List<Ticket> generateTickets(Long orderId) {
        return generateTickets(orderId, null, null);
    }

    @Transactional
    public List<Ticket> generateTickets(Long orderId, List<String> holderNames, String fallbackHolderName) {
        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new EntityNotFoundException("Khong tim thay don hang " + orderId));
        if (order.getStatus() != OrderStatus.PAID) {
            throw new IllegalStateException("Chi sinh ve cho don PAID, don " + orderId + " dang " + order.getStatus());
        }
        List<Ticket> existing = ticketRepository.findByOrderId(orderId);
        if (!existing.isEmpty()) {
            log.info("Don {} da co {} ve, bo qua sinh lan hai (BR-12)", orderId, existing.size());
            return existing;
        }
        String defaultHolder = (fallbackHolderName != null && !fallbackHolderName.isBlank())
                ? truncateHolderName(fallbackHolderName)
                : order.getUser().getFullName();

        List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
        List<Ticket> created = new ArrayList<>();
        int slotIndex = 0;
        for (OrderItem item : items) {
            Long eventId = item.getTicketType().getEvent().getId();
            for (int i = 0; i < item.getQuantity(); i++) {
                String customHolder = (holderNames != null && slotIndex < holderNames.size())
                        ? holderNames.get(slotIndex)
                        : null;
                slotIndex++;
                String resolvedHolder = (customHolder != null && !customHolder.isBlank())
                        ? truncateHolderName(customHolder)
                        : defaultHolder;

                String ticketCode = UUID.randomUUID().toString();
                QrPayloadCodec.SignedQr signed = qrPayloadCodec.sign(ticketCode, eventId);
                Ticket ticket = Ticket.builder()
                        .ticketCode(ticketCode)
                        .order(order)
                        .orderItem(item)
                        .ticketType(item.getTicketType())
                        .user(order.getUser())
                        .event(item.getTicketType().getEvent())
                        .holderName(resolvedHolder)
                        .qrPayload(signed.payload())
                        .qrSignature(signed.signature())
                        .status(TicketStatus.VALID)
                        .build();
                created.add(ticketRepository.save(ticket));
            }
        }
        log.info("Da sinh {} ve cho don {}", created.size(), orderId);
        return created;
    }

    private static String truncateHolderName(String raw) {
        String trimmed = raw.trim();
        return trimmed.length() > 100 ? trimmed.substring(0, 100) : trimmed;
    }

    /**
     * [GĐ2] POST /tickets/verify. Read-only: never changes ticket state.
     */
    @Transactional(readOnly = true)
    public VerifyTicketResponse verify(String qrContent, Long eventId, Long showingId) {
        // 1. Signature FIRST (BR-25). Never log full QR content.
        QrPayloadCodec.QrVerifyResult decoded = qrPayloadCodec.verify(qrContent);
        if (decoded == null || !decoded.signatureValid()) {
            throw TicketException.invalidSignature();
        }

        // 2. Ticket must exist (eagerly fetch associations in runtime, fallback for unit tests).
        Ticket ticket = ticketRepository.findDetailByTicketCode(decoded.ticketCode())
                .or(() -> ticketRepository.findByTicketCode(decoded.ticketCode()))
                .orElseThrow(TicketException::invalidSignature);

        // 3. Event must match (both the QR-embedded event and the explicit filter).
        if (decoded.eventId() != null
                && !decoded.eventId().equals(ticket.getEvent().getId())) {
            throw TicketException.wrongEvent();
        }
        if (eventId != null && !eventId.equals(ticket.getEvent().getId())) {
            throw TicketException.wrongEvent();
        }
        assertShowing(ticket, showingId);

        // 4. Status / expiry.
        assertUsable(ticket);

        String holder = (ticket.getHolderName() != null && !ticket.getHolderName().isBlank())
                ? ticket.getHolderName()
                : (ticket.getUser() != null ? ticket.getUser().getFullName() : "");

        return VerifyTicketResponse.builder()
                .valid(true)
                .code(ticket.getTicketCode())
                .buyer(holder)
                .ticketType(ticket.getTicketType().getName())
                .status(ticket.getStatus().name())
                .message("HỢP LỆ")
                .build();
    }

    /**
     * [GĐ2] POST /tickets/{code}/check-in. Atomic VALID -&gt; USED (BR-25).
     * A re-scan returns 409 ALREADY_USED with the original check-in time.
     */
    @Transactional
    public CheckInResponse checkIn(String code, Long showingId, String gate, String staffEmail) {
        Ticket ticket = ticketRepository.findByTicketCode(code)
                .orElseThrow(TicketException::notFound);
        assertShowing(ticket, showingId);
        assertUsable(ticket);

        Long staffId = userRepository.findByEmail(staffEmail)
                .map(User::getId).orElse(null);
        LocalDateTime now = LocalDateTime.now(bookingClock);
        // getReferenceById creates a proxy without a SELECT; the UPDATE stays atomic.
        int updated = (staffId == null)
                ? ticketRepository.checkInWithoutStaff(code, showingId, now, gate)
                : ticketRepository.checkIn(code, showingId, now, gate,
                        userRepository.getReferenceById(staffId));

        if (updated == 1) {
            return CheckInResponse.builder()
                    .code(code)
                    .status(TicketStatus.USED.name())
                    .checkInAt(now.atZone(bookingClock.getZone()).toOffsetDateTime())
                    .gate(gate)
                    .build();
        }
        // Lost the race or already used: reload and report the original state.
        Ticket current = ticketRepository.findByTicketCode(code)
                .orElseThrow(TicketException::notFound);
        assertShowing(current, showingId);
        assertUsable(current);
        throw toAlreadyUsed(current);
    }

    /** GET /tickets/my (US-KH-06 AC-01). */
    @Transactional(readOnly = true)
    public Page<TicketItemResponse> listMine(String email, TicketStatus status,
                                             Boolean upcoming, Pageable pageable) {
        // BUG-02 (SCRUM-35): khong truyen tham so LocalDateTime null vao JPQL vi PostgreSQL
        // bao "could not determine data type of parameter". Dung moc 1970 de giu nguyen
        // nghia "khong loc theo thoi gian" ma van co kieu du lieu hop le.
        Clock clock = bookingClock != null ? bookingClock : Clock.system(ZoneId.of("Asia/Ho_Chi_Minh"));
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDateTime upcomingAfter = Boolean.TRUE.equals(upcoming)
                ? now
                : LocalDateTime.of(1970, 1, 1, 0, 0);
        return ticketRepository.searchMine(email, status, now, upcomingAfter, pageable)
                .map(t -> TicketItemResponse.builder()
                        .code(t.getTicketCode())
                        .eventTitle(t.getEvent().getTitle())
                        .eventTime(t.getTicketType().getShowing().getStartTime().atZone(clock.getZone()).toOffsetDateTime())
                        .showingId(t.getTicketType().getShowing().getId())
                        .venue(t.getEvent().getVenue())
                        .ticketType(t.getTicketType().getName())
                        .holderName(t.getHolderName() != null ? t.getHolderName() : (t.getUser() != null ? t.getUser().getFullName() : null))
                        .categoryName(t.getEvent() != null && t.getEvent().getCategory() != null ? t.getEvent().getCategory().getName() : null)
                        .status(resolveStatus(t).name())
                        .qrUrl(null) // [CHƯA CÓ TRONG TÀI LIỆU] no qrUrl column/contract; FE renders qrContent from detail.
                        .build());
    }

    /** GET /tickets/{code} (US-KH-06 AC-02/AC-03, BR-17). */
    @Transactional(readOnly = true)
    public TicketDetailResponse getDetail(String code, String email, boolean isAdmin) {
        Ticket ticket = ticketRepository.findDetailByTicketCode(code)
                .orElseThrow(TicketException::notFound);
        if (!isAdmin && !ticket.getUser().getEmail().equals(email)) {
            throw TicketException.forbidden();
        }
        return TicketDetailResponse.builder()
                .code(ticket.getTicketCode())
                .eventTitle(ticket.getEvent().getTitle())
                .eventTime(ticket.getTicketType().getShowing().getStartTime().atZone(bookingClock.getZone()).toOffsetDateTime())
                .showingId(ticket.getTicketType().getShowing().getId())
                .venue(ticket.getEvent().getVenue())
                .ticketType(ticket.getTicketType().getName())
                .holderName(ticket.getHolderName() != null ? ticket.getHolderName() : ticket.getUser().getFullName())
                .buyerEmail(ticket.getUser().getEmail())
                .categoryName(ticket.getEvent() != null && ticket.getEvent().getCategory() != null ? ticket.getEvent().getCategory().getName() : null)
                .status(resolveStatus(ticket).name())
                .qrContent(ticket.getQrPayload() + "." + ticket.getQrSignature())
                .qrSignature(ticket.getQrSignature())
                .checkedInAt(ticket.getCheckedInAt() == null ? null
                        : ticket.getCheckedInAt().atZone(bookingClock.getZone()).toOffsetDateTime())
                .build();
    }

    /** GET /tickets/{code}/pdf (US-KH-06 AC-02, BR-17, H-NEW-03: không giữ DB transaction trong lúc sinh PDF). */
    public byte[] getPdfBytes(String code, String email, boolean isAdmin) {
        Ticket ticket = ticketRepository.findDetailByTicketCode(code)
                .or(() -> ticketRepository.findByTicketCode(code))
                .orElseThrow(TicketException::notFound);
        if (!isAdmin && !ticket.getUser().getEmail().equals(email)) {
            throw TicketException.forbidden();
        }
        return ticketPdfService.getPdfBytes(ticket.getId());
    }

    private void assertShowing(Ticket ticket, Long showingId) {
        if (showingId == null || !showingId.equals(ticket.getTicketType().getShowing().getId())) {
            throw TicketException.wrongShowing();
        }
    }

    private void assertUsable(Ticket ticket) {
        if (ticket.getStatus() == TicketStatus.USED) {
            throw toAlreadyUsed(ticket);
        }
        if (ticket.getStatus() == TicketStatus.CANCELLED
                || ticket.getTicketType().getShowing().getStatus() == huce.fit.ezticket_backend.entity.enums.ShowingStatus.CANCELLED) {
            throw TicketException.cancelled();
        }
        if (ticket.getStatus() == TicketStatus.EXPIRED || isPastEvent(ticket)) {
            throw TicketException.expired();
        }
    }

    private boolean isPastEvent(Ticket ticket) {
        var showing = ticket.getTicketType().getShowing();
        var effectiveEnd = showing.getEndTime() != null ? showing.getEndTime() : showing.getStartTime();
        return effectiveEnd != null && LocalDateTime.now(bookingClock).isAfter(effectiveEnd);
    }

    private TicketStatus resolveStatus(Ticket ticket) {
        if (ticket.getStatus() == TicketStatus.VALID
                && ticket.getTicketType().getShowing().getStatus() == huce.fit.ezticket_backend.entity.enums.ShowingStatus.CANCELLED) {
            return TicketStatus.CANCELLED;
        }
        if (ticket.getStatus() == TicketStatus.VALID && isPastEvent(ticket)) {
            return TicketStatus.EXPIRED;
        }
        return ticket.getStatus();
    }

    private TicketException toAlreadyUsed(Ticket ticket) {
        String at = ticket.getCheckedInAt() == null
                ? "--:--:--" : ticket.getCheckedInAt().format(TIME_FMT);
        return TicketException.alreadyUsed(at);
    }
}
