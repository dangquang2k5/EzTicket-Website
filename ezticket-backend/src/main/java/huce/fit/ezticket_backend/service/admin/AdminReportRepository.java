package huce.fit.ezticket_backend.service.admin;

import huce.fit.ezticket_backend.dto.admin.AdminAttendeeResponse;
import huce.fit.ezticket_backend.dto.admin.AdminDashboardResponse.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.*;

/** Aggregate money, stock and issued tickets independently, avoiding join multiplication. */
@Repository
@RequiredArgsConstructor
public class AdminReportRepository {
    private final NamedParameterJdbcTemplate jdbc;
    private final Clock bookingClock;
    private static final String PAID = "o.status = 'PAID' AND (o.payment_status = 'SUCCEEDED' OR o.payment_status IS NULL)";
    private static final String PAID_TIME = "COALESCE(o.paid_at, o.created_at)";
    private static final String SALES_FROM = " FROM order_items i JOIN orders o ON o.id = i.order_id JOIN ticket_types tt ON tt.id = i.ticket_type_id ";
    private static final String ATTENDEE_FROM = """
             FROM tickets t JOIN orders o ON o.id = t.order_id
             JOIN ticket_types tt ON tt.id = t.ticket_type_id JOIN event_showings s ON s.id = tt.showing_id
             JOIN events e ON e.id = tt.event_id JOIN users u ON u.id = o.user_id
             LEFT JOIN order_items i ON i.id = t.order_item_id
            """;

    public record Revenue(BigDecimal amount, long orders, long tickets) { }
    public record Inventory(long sold, long capacity, long showings) { }
    public record Issuance(long issued, long checkedIn) { }

    public boolean eventExists(long id) {
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM events WHERE id = :id)", Map.of("id", id), Boolean.class));
    }

    public Optional<Long> showingEvent(long id) {
        return jdbc.query("SELECT event_id FROM event_showings WHERE id = :id", Map.of("id", id),
                (rs, n) -> rs.getLong(1)).stream().findFirst();
    }

    private String paidWhere(AdminReportFilter f) {
        return " WHERE " + PAID + f.scope("tt") + f.dates(PAID_TIME);
    }

    public Revenue revenueSummary(AdminReportFilter filter) {
        return jdbc.queryForObject("SELECT COALESCE(SUM(i.subtotal), 0), COUNT(DISTINCT o.id), COALESCE(SUM(i.quantity), 0)"
                        + SALES_FROM + paidWhere(filter), filter.parameters(),
                (rs, n) -> new Revenue(rs.getBigDecimal(1), rs.getLong(2), rs.getLong(3)));
    }

    public Map<Long, Revenue> revenueByEvent(AdminReportFilter filter) {
        Map<Long, Revenue> rows = new HashMap<>();
        jdbc.query("SELECT tt.event_id, COALESCE(SUM(i.subtotal), 0), COUNT(DISTINCT o.id), COALESCE(SUM(i.quantity), 0)"
                        + SALES_FROM + paidWhere(filter) + " GROUP BY tt.event_id", filter.parameters(),
                (RowCallbackHandler) rs -> rows.put(rs.getLong(1), new Revenue(rs.getBigDecimal(2), rs.getLong(3), rs.getLong(4))));
        return rows;
    }

    public Map<LocalDate, DailyRevenue> revenueByDay(AdminReportFilter filter) {
        Map<LocalDate, DailyRevenue> rows = new HashMap<>();
        jdbc.query("SELECT CAST(" + PAID_TIME + " AS date), COALESCE(SUM(i.subtotal), 0), COUNT(DISTINCT o.id), COALESCE(SUM(i.quantity), 0)"
                        + SALES_FROM + paidWhere(filter) + " GROUP BY CAST(" + PAID_TIME + " AS date)", filter.parameters(),
                (RowCallbackHandler) rs -> {
                    LocalDate date = rs.getDate(1).toLocalDate();
                    rows.put(date, new DailyRevenue(date, rs.getBigDecimal(2), rs.getLong(3), rs.getLong(4)));
                });
        return rows;
    }

    public Map<Long, Inventory> inventoryByEvent(AdminReportFilter filter) {
        Map<Long, Inventory> rows = new HashMap<>();
        String scope = (filter.eventId() == null ? "" : " AND e.id = :eventId")
                + (filter.showingId() == null ? "" : " AND s.id = :showingId");
        jdbc.query("""
                SELECT e.id,
                  COALESCE(SUM(CASE WHEN s.status <> 'CANCELLED' THEN tt.sold_quantity ELSE 0 END), 0),
                  COALESCE(SUM(CASE WHEN s.status <> 'CANCELLED' THEN tt.total_quantity ELSE 0 END), 0),
                  COUNT(DISTINCT s.id)
                FROM events e LEFT JOIN event_showings s ON s.event_id = e.id
                LEFT JOIN ticket_types tt ON tt.showing_id = s.id
                WHERE 1=1
                """ + scope + " GROUP BY e.id", filter.parameters(),
                (RowCallbackHandler) rs -> rows.put(rs.getLong(1), new Inventory(rs.getLong(2), rs.getLong(3), rs.getLong(4))));
        return rows;
    }

    public Map<Long, Issuance> issuanceByEvent(AdminReportFilter filter) {
        Map<Long, Issuance> rows = new HashMap<>();
        jdbc.query("SELECT tt.event_id, COUNT(*), COUNT(*) FILTER (WHERE t.status = 'USED')"
                        + ATTENDEE_FROM + paidWhere(filter) + " GROUP BY tt.event_id", filter.parameters(),
                (RowCallbackHandler) rs -> rows.put(rs.getLong(1), new Issuance(rs.getLong(2), rs.getLong(3))));
        return rows;
    }

    public long reviewRequired(AdminReportFilter filter) {
        return Objects.requireNonNull(jdbc.queryForObject("""
                SELECT COUNT(*) FROM orders o WHERE o.payment_status = 'REVIEW_REQUIRED'
                """ + filter.dates("COALESCE(o.paid_at, o.payment_requested_at, o.created_at)")
                        + " AND EXISTS (SELECT 1 FROM order_items i JOIN ticket_types tt ON tt.id = i.ticket_type_id WHERE i.order_id = o.id"
                        + filter.scope("tt") + ")", filter.parameters(), Long.class));
    }

    public List<EventOption> catalog() {
        Map<Long, EventOption> events = new LinkedHashMap<>();
        Map<Long, ShowingOption> showings = new HashMap<>();
        String sql = """
                SELECT e.id eid, e.title, e.slug, e.status event_status, e.banner_url, e.venue, e.city,
                  org.name organizer_name, s.id sid, s.start_time, s.end_time, s.status showing_status,
                  tt.id tid, tt.name tier_name, tt.price, tt.total_quantity, tt.sold_quantity,
                  tt.max_per_order, tt.status tier_status, COALESCE(h.held, 0) held
                FROM events e LEFT JOIN organizers org ON org.id = e.organizer_id
                LEFT JOIN event_showings s ON s.event_id = e.id LEFT JOIN ticket_types tt ON tt.showing_id = s.id
                LEFT JOIN (SELECT i.ticket_type_id, SUM(i.quantity) held FROM order_items i
                  JOIN orders o ON o.id = i.order_id WHERE o.status = 'HOLDING' AND o.hold_expires_at > :now
                  GROUP BY i.ticket_type_id) h ON h.ticket_type_id = tt.id
                ORDER BY e.id DESC, s.start_time, s.id, tt.id
                """;
        jdbc.query(sql, Map.of("now", LocalDateTime.now(bookingClock)), (RowCallbackHandler) rs -> {
            long eventId = rs.getLong("eid");
            EventOption event = events.get(eventId);
            if (event == null) {
                event = new EventOption(eventId, rs.getString("title"), rs.getString("slug"),
                        rs.getString("event_status"), rs.getString("banner_url"), rs.getString("venue"),
                        Objects.requireNonNullElse(rs.getString("city"), ""), rs.getString("organizer_name"), new ArrayList<>());
                events.put(eventId, event);
            }
            Long showingId = rs.getObject("sid", Long.class);
            if (showingId == null) return;
            ShowingOption showing = showings.get(showingId);
            if (showing == null) {
                showing = new ShowingOption(showingId, timestamp(rs, "start_time"), timestamp(rs, "end_time"),
                        rs.getString("showing_status"), new ArrayList<>());
                showings.put(showingId, showing);
                event.showings().add(showing);
            }
            Long typeId = rs.getObject("tid", Long.class);
            if (typeId != null) {
                int total = rs.getInt("total_quantity"), sold = rs.getInt("sold_quantity");
                long held = rs.getLong("held");
                showing.ticketTypes().add(new TierOption(typeId, rs.getString("tier_name"), rs.getBigDecimal("price"),
                        total, sold, held, Math.max(0, total - sold - held), rs.getObject("max_per_order", Integer.class), rs.getString("tier_status")));
            }
        });
        return List.copyOf(events.values());
    }

    public long attendeeCount(AdminReportFilter filter) {
        return Objects.requireNonNull(jdbc.queryForObject("SELECT COUNT(*)" + ATTENDEE_FROM + paidWhere(filter), filter.parameters(), Long.class));
    }

    public List<AdminAttendeeResponse> attendeePage(AdminReportFilter filter, long offset, int size) {
        return jdbc.query(attendeeSelect() + paidWhere(filter) + " ORDER BY t.id LIMIT :limit OFFSET :offset",
                filter.parameters().addValue("limit", size).addValue("offset", offset).addValue("now", LocalDateTime.now(bookingClock)),
                (rs, n) -> attendee(rs));
    }

    public List<AdminAttendeeResponse> attendeeBatch(AdminReportFilter filter, long afterId, int size) {
        return jdbc.query(attendeeSelect() + paidWhere(filter) + " AND t.id > :afterId ORDER BY t.id LIMIT :limit",
                filter.parameters().addValue("limit", size).addValue("afterId", afterId).addValue("now", LocalDateTime.now(bookingClock)),
                (rs, n) -> attendee(rs));
    }

    private String attendeeSelect() {
        return """
                SELECT t.id, t.ticket_code, t.holder_name, u.full_name buyer_name, u.email, u.phone,
                  e.id event_id, e.title event_title, s.id showing_id, s.start_time showing_start_time,
                  tt.name ticket_type_name, o.order_code, i.unit_price,
                  CASE WHEN t.status = 'VALID' AND s.status = 'CANCELLED' THEN 'CANCELLED'
                       WHEN t.status = 'VALID' AND s.end_time < :now THEN 'EXPIRED' ELSE t.status END ticket_status,
                  t.checked_in_at, o.paid_at
                """ + ATTENDEE_FROM;
    }

    private AdminAttendeeResponse attendee(ResultSet rs) throws SQLException {
        return new AdminAttendeeResponse(rs.getLong("id"), rs.getString("ticket_code"), rs.getString("holder_name"),
                rs.getString("buyer_name"), rs.getString("email"), rs.getString("phone"), rs.getLong("event_id"),
                rs.getString("event_title"), rs.getLong("showing_id"), timestamp(rs, "showing_start_time"),
                rs.getString("ticket_type_name"), rs.getString("order_code"), rs.getBigDecimal("unit_price"),
                rs.getString("ticket_status"), timestamp(rs, "checked_in_at"), timestamp(rs, "paid_at"));
    }

    private OffsetDateTime timestamp(ResultSet rs, String column) throws SQLException {
        var value = rs.getTimestamp(column);
        return value == null ? null : value.toLocalDateTime().atZone(bookingClock.getZone()).toOffsetDateTime();
    }
}
