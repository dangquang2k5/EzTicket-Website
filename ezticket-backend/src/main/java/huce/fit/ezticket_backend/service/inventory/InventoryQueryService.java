package huce.fit.ezticket_backend.service.inventory;

import huce.fit.ezticket_backend.dto.inventory.*;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.service.content.PublicHtml;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.*;
import java.sql.Timestamp;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class InventoryQueryService {
    private final EventRepository events;
    private final JdbcTemplate jdbc;
    private final Clock bookingClock;

    public Event publicEvent(Long id) {
        return events.findById(id).filter(e -> e.getStatus() != EventStatus.DRAFT && e.getCategory().isActive())
                .orElseThrow(InventoryQueryService::notFound);
    }

    public static BookingException notFound() {
        return new BookingException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Không tìm thấy sự kiện.");
    }

    public boolean isPublicEvent(Long id) {
        return events.findById(id).filter(e -> e.getStatus() != EventStatus.DRAFT && e.getCategory().isActive()).isPresent();
    }

    public InventorySnapshot snapshot(Long id, String streamId, long revision, String reason) {
        Event event = publicEvent(id);
        LocalDateTime now = LocalDateTime.now(bookingClock);
        var showings = inventory(event, now);
        return new InventorySnapshot(id, event.getStatus(), salesOpen(showings), streamId,
                revision, offset(now), reason, flatten(showings), showings);
    }

    public InventorySnapshot closedSnapshot(Long id, String streamId, long revision, String reason) {
        OffsetDateTime now = offset(LocalDateTime.now(bookingClock));
        return new InventorySnapshot(id, EventStatus.CLOSED, false, streamId,
                revision, now, reason, List.of(), List.of());
    }

    public List<PublicEventResponse> listEvents(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw BookingException.invalid("INVALID_PAGE", "Trang phải không âm, số sự kiện mỗi trang từ 1 đến 100.");
        }
        return events.findPublicEvents(LocalDateTime.now(bookingClock), PageRequest.of(page, size))
                .stream().map(this::view).toList();
    }

    public PublicEventResponse eventBySlug(String slug) {
        return events.findBySlug(slug).filter(e -> e.getStatus() != EventStatus.DRAFT && e.getCategory().isActive())
                .map(this::view).orElseThrow(InventoryQueryService::notFound);
    }

    private PublicEventResponse view(Event event) {
        var showings = inventory(event, LocalDateTime.now(bookingClock));
        var category = event.getCategory();
        var org = event.getOrganizer();
        return new PublicEventResponse(event.getId(), event.getTitle(), event.getSlug(),
                PublicHtml.clean(event.getDescription()), event.getBannerUrl(), event.getVenue(), event.getCity(),
                offset(event.getStartTime()), offset(event.getEndTime()), event.getStatus(), salesOpen(showings),
                new PublicEventResponse.CategoryInfo(category.getId(), category.getName(), category.getSlug()),
                flatten(showings), event.getAddress(), org == null ? null : new PublicEventResponse.OrganizerInfo(
                        org.getId(), org.getName(), org.getLogoUrl(), PublicHtml.clean(org.getDescription()),
                        org.getContactEmail(), org.getContactPhone()), showings, PublicHtml.text(event.getDescription()));
    }

    private OffsetDateTime offset(LocalDateTime date) {
        return date == null ? null : date.atZone(bookingClock.getZone()).toOffsetDateTime();
    }

    private boolean salesOpen(List<ShowingInventory> showings) {
        return showings.stream().anyMatch(ShowingInventory::salesOpen);
    }

    private List<TicketInventoryItem> flatten(List<ShowingInventory> showings) {
        return showings.stream().flatMap(s -> s.ticketTypes().stream()).toList();
    }

    private List<ShowingInventory> inventory(Event event, LocalDateTime now) {
        // One SQL/MVCC snapshot for all showings and holds, including showings without tiers.
        return jdbc.query("""
                select s.id showing_id, s.start_time, s.end_time, s.status showing_status,
                       t.id, t.name, t.price, t.total_quantity, t.sold_quantity,
                       t.max_per_order, t.status, t.zone, t.description,
                       coalesce(sum(case when o.status = 'HOLDING' and o.hold_expires_at > ?
                                         then i.quantity else 0 end), 0) as held_quantity
                from event_showings s
                left join ticket_types t on t.showing_id = s.id
                left join order_items i on i.ticket_type_id = t.id
                left join orders o on o.id = i.order_id
                where s.event_id = ?
                group by s.id, t.id
                order by s.start_time, s.id, t.id
                """, rs -> {
            Map<Long, ShowingInventory> grouped = new LinkedHashMap<>();
            while (rs.next()) {
                long showingId = rs.getLong("showing_id");
                var showing = grouped.get(showingId);
                if (showing == null) {
                    var start = rs.getTimestamp("start_time").toLocalDateTime();
                    var end = rs.getTimestamp("end_time");
                    var persisted = ShowingStatus.valueOf(rs.getString("showing_status"));
                    boolean inFuture = event.getStatus() == EventStatus.OPEN && start.isAfter(now);
                    var status = persisted == ShowingStatus.CANCELLED ? persisted
                            : !inFuture ? ShowingStatus.CLOSED : persisted;
                    showing = new ShowingInventory(showingId, offset(start), end == null ? null : offset(end.toLocalDateTime()),
                            status, inFuture && persisted == ShowingStatus.OPEN, new ArrayList<>());
                    grouped.put(showingId, showing);
                }
                Long typeId = rs.getObject("id", Long.class);
                if (typeId == null) continue;
                long held = rs.getLong("held_quantity");
                int total = rs.getInt("total_quantity"), sold = rs.getInt("sold_quantity");
                var persisted = TicketTypeStatus.valueOf(rs.getString("status"));
                long available = showing.salesOpen() && persisted == TicketTypeStatus.OPEN
                        ? Math.max(0, (long) total - sold - held) : 0;
                boolean closed = showing.status() == ShowingStatus.CLOSED || showing.status() == ShowingStatus.CANCELLED
                        || persisted == TicketTypeStatus.CLOSED;
                var status = closed ? TicketTypeStatus.CLOSED : available == 0 ? TicketTypeStatus.SOLD_OUT : TicketTypeStatus.OPEN;
                Integer max = rs.getObject("max_per_order", Integer.class);
                showing.ticketTypes().add(new TicketInventoryItem(typeId, rs.getString("name"), rs.getBigDecimal("price"),
                        total, sold, held, available, max == null ? 4 : max, status, showingId,
                        rs.getString("zone"), PublicHtml.clean(rs.getString("description"))));
            }
            return grouped.values().stream().map(s -> new ShowingInventory(s.id(), s.startTime(), s.endTime(),
                    s.salesOpen() && !s.ticketTypes().isEmpty() && s.ticketTypes().stream().allMatch(t -> t.availableQuantity() == 0)
                            ? ShowingStatus.SOLD_OUT : s.status(), s.salesOpen(), List.copyOf(s.ticketTypes()))).toList();
        }, Timestamp.valueOf(now), event.getId());
    }
}
