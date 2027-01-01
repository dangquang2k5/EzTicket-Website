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
import org.springframework.util.ConcurrentLruCache;
import org.springframework.transaction.annotation.Transactional;
import java.time.*;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class InventoryQueryService {
    private final EventRepository events;
    private final JdbcTemplate jdbc;
    private final Clock bookingClock;
    // Key by exact HTML, so a description edit is visible even across multiple instances.
    private final ConcurrentLruCache<String, String> descriptions = new ConcurrentLruCache<>(128, PublicHtml::text);

    private String descriptionText(Event event) {
        String html = event.getDescription();
        if (html == null || html.isBlank()) return "";
        return html.length() <= 8192 ? descriptions.get(html) : PublicHtml.text(html);
    }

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
        return page(page, size, false, this::view);
    }

    public List<EventCard> listCards(int page, int size) {
        return page(page, size, true, this::card);
    }

    private <T> List<T> page(int page, int size, boolean compact,
                             java.util.function.BiFunction<Event, List<ShowingInventory>, T> render) {
        if (page < 0 || size < 1 || size > 100) {
            throw BookingException.invalid("INVALID_PAGE", "Trang phải không âm, số sự kiện mỗi trang từ 1 đến 100.");
        }
        var now = LocalDateTime.now(bookingClock);
        var rows = events.findPublicEvents(now, PageRequest.of(page, size));
        if (rows.isEmpty()) return List.of();
        var inventory = inventoryBatch(rows, now, compact);
        return rows.stream().map(e -> render.apply(e, inventory.getOrDefault(e.getId(), List.of()))).toList();
    }

    private EventCard card(Event event, List<ShowingInventory> showings) {
        var category = event.getCategory();
        var tiers = flatten(showings);
        var sellingTiers = showings.stream().filter(ShowingInventory::salesOpen)
                .flatMap(s -> s.ticketTypes().stream()).filter(t -> t.status() != TicketTypeStatus.CLOSED).toList();
        var slots = showings.stream().map(s -> new EventCard.Slot(s.id(), s.startTime(), s.salesOpen(), s.status(),
                s.ticketTypes().stream().mapToLong(TicketInventoryItem::availableQuantity).sum(),
                s.ticketTypes().stream().filter(t -> t.availableQuantity() > 0)
                        .map(TicketInventoryItem::price).min(BigDecimal::compareTo).orElse(BigDecimal.ZERO))).toList();
        return new EventCard(event.getId(), event.getTitle(), event.getSlug(), descriptionText(event),
                event.getBannerUrl(), event.getVenue(), event.getCity(), offset(event.getStartTime()), offset(event.getEndTime()),
                event.getStatus(), salesOpen(showings),
                new PublicEventResponse.CategoryInfo(category.getId(), category.getName(), category.getSlug()),
                slots.stream().filter(s -> s.availableQuantity() > 0)
                        .map(EventCard.Slot::minPrice).min(BigDecimal::compareTo).orElse(BigDecimal.ZERO),
                tiers.size(), tiers.stream().mapToLong(TicketInventoryItem::totalQuantity).sum(),
                tiers.stream().mapToLong(TicketInventoryItem::soldQuantity).sum(),
                tiers.stream().mapToLong(TicketInventoryItem::availableQuantity).sum(),
                sellingTiers.stream().mapToLong(TicketInventoryItem::heldQuantity).sum(), sellingTiers.size(),
                slots);
    }

    public PublicEventResponse eventBySlug(String slug) {
        return events.findBySlug(slug).filter(e -> e.getStatus() != EventStatus.DRAFT && e.getCategory().isActive())
                .map(event -> view(event, inventory(event, LocalDateTime.now(bookingClock))))
                .orElseThrow(InventoryQueryService::notFound);
    }

    private PublicEventResponse view(Event event, List<ShowingInventory> showings) {
        var category = event.getCategory();
        var org = event.getOrganizer();
        return new PublicEventResponse(event.getId(), event.getTitle(), event.getSlug(),
                PublicHtml.clean(event.getDescription()), event.getBannerUrl(), event.getVenue(), event.getCity(),
                offset(event.getStartTime()), offset(event.getEndTime()), event.getStatus(), salesOpen(showings),
                new PublicEventResponse.CategoryInfo(category.getId(), category.getName(), category.getSlug()),
                flatten(showings), event.getAddress(), org == null ? null : new PublicEventResponse.OrganizerInfo(
                        org.getId(), org.getName(), org.getLogoUrl(), PublicHtml.clean(org.getDescription()),
                        org.getContactEmail(), org.getContactPhone()), showings, descriptionText(event));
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
        return inventoryBatch(List.of(event), now, false).getOrDefault(event.getId(), List.of());
    }

    private Map<Long, List<ShowingInventory>> inventoryBatch(List<Event> page, LocalDateTime now, boolean compact) {
        // Bind IDs rather than interpolating values. The page size is capped at 100.
        Map<Long, EventStatus> statuses = new LinkedHashMap<>();
        page.forEach(e -> statuses.put(e.getId(), e.getStatus()));
        List<Object> params = new ArrayList<>();
        params.add(Timestamp.valueOf(now));
        params.addAll(statuses.keySet());
        String placeholders = String.join(",", Collections.nCopies(statuses.size(), "?"));
        return jdbc.query("""
                select s.event_id, s.id showing_id, s.start_time, s.end_time, s.status showing_status,
                       t.id, t.price, t.total_quantity, t.sold_quantity, t.status, %s
                       coalesce(sum(case when o.status = 'HOLDING' and o.hold_expires_at > ?
                                         then i.quantity else 0 end), 0) as held_quantity
                from event_showings s
                left join ticket_types t on t.showing_id = s.id
                left join order_items i on i.ticket_type_id = t.id
                left join orders o on o.id = i.order_id
                where s.event_id in (%s)
                group by s.id, t.id
                order by s.event_id, s.start_time, s.id, t.id
                """.formatted(compact ? "" : "t.name, t.max_per_order, t.zone, t.description,", placeholders), rs -> {
            Map<Long, Map<Long, ShowingInventory>> byEvent = new HashMap<>();
            while (rs.next()) {
                long eventId = rs.getLong("event_id");
                var grouped = byEvent.computeIfAbsent(eventId, ignored -> new LinkedHashMap<>());
                long showingId = rs.getLong("showing_id");
                var showing = grouped.get(showingId);
                if (showing == null) {
                    var start = rs.getTimestamp("start_time").toLocalDateTime();
                    var end = rs.getTimestamp("end_time");
                    var persisted = ShowingStatus.valueOf(rs.getString("showing_status"));
                    boolean inFuture = statuses.get(eventId) == EventStatus.OPEN && start.isAfter(now);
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
                Integer max = compact ? null : rs.getObject("max_per_order", Integer.class);
                showing.ticketTypes().add(new TicketInventoryItem(typeId, compact ? null : rs.getString("name"), rs.getBigDecimal("price"),
                        total, sold, held, available, max == null ? 4 : max, status, showingId,
                        compact ? null : rs.getString("zone"), compact ? null : PublicHtml.clean(rs.getString("description"))));
            }
            Map<Long, List<ShowingInventory>> result = new HashMap<>();
            byEvent.forEach((id, grouped) -> result.put(id, grouped.values().stream().map(s -> new ShowingInventory(s.id(), s.startTime(), s.endTime(),
                    s.salesOpen() && !s.ticketTypes().isEmpty() && s.ticketTypes().stream().allMatch(t -> t.availableQuantity() == 0)
                            ? ShowingStatus.SOLD_OUT : s.status(), s.salesOpen(), List.copyOf(s.ticketTypes()))).toList()));
            return result;
        }, params.toArray());
    }
}
