package huce.fit.ezticket_backend.service.admin;

import huce.fit.ezticket_backend.dto.admin.AdminOrderPageResponse;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.exception.BookingException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class AdminOrderQueryService {
    private final NamedParameterJdbcTemplate jdbc;
    private final Clock bookingClock;

    private static final String FROM = " FROM orders o JOIN users u ON u.id = o.user_id ";
    private static final String FILTER = """
            WHERE (:status = '' OR o.status = :status)
              AND (:search = '' OR LOWER(o.order_code) LIKE :pattern
                   OR LOWER(u.full_name) LIKE :pattern OR LOWER(u.email) LIKE :pattern
                   OR EXISTS (SELECT 1 FROM order_items si JOIN ticket_types st ON st.id = si.ticket_type_id
                              JOIN events se ON se.id = st.event_id
                              WHERE si.order_id = o.id AND LOWER(se.title) LIKE :pattern))
            """;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AdminOrderPageResponse list(String q, String status, int page, int size) {
        if (page < 0 || size < 1 || size > 100 || (q != null && q.length() > 200)) {
            throw BookingException.invalid("INVALID_FILTER", "Trang phải không âm, mỗi trang từ 1 đến 100 đơn; từ khóa tối đa 200 ký tự.");
        }
        String normalized = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);
        if ("ALL".equals(normalized)) normalized = "";
        if (!normalized.isEmpty()) {
            try { OrderStatus.valueOf(normalized); }
            catch (IllegalArgumentException ex) { throw BookingException.invalid("INVALID_FILTER", "Trạng thái đơn hàng không hợp lệ."); }
        }
        String search = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        var parameters = new HashMap<String, Object>();
        parameters.put("status", normalized);
        parameters.put("search", search);
        parameters.put("pattern", "%" + search + "%");
        parameters.put("limit", size);
        parameters.put("offset", (long) page * size);
        Long total = jdbc.queryForObject("SELECT COUNT(*) " + FROM + FILTER, parameters, Long.class);
        var rows = jdbc.query("""
                SELECT o.*, u.full_name customer_name, u.email customer_email,
                       line.quantity, line.showing_id, s.start_time showing_start_time,
                       e.id event_id, e.title event_title,
                       (SELECT COUNT(*) FROM tickets it WHERE it.order_id = o.id) issued_tickets
                """ + FROM + """
                LEFT JOIN LATERAL (
                    SELECT COALESCE(SUM(i.quantity), 0) quantity, MIN(tt.showing_id) showing_id
                    FROM order_items i JOIN ticket_types tt ON tt.id = i.ticket_type_id
                    WHERE i.order_id = o.id
                ) line ON TRUE
                LEFT JOIN event_showings s ON s.id = line.showing_id
                LEFT JOIN events e ON e.id = s.event_id
                """ + FILTER + " ORDER BY o.created_at DESC, o.id DESC LIMIT :limit OFFSET :offset", parameters,
                (rs, index) -> new AdminOrderPageResponse.Row(rs.getLong("id"), rs.getString("order_code"),
                        rs.getString("customer_name"), rs.getString("customer_email"),
                        rs.getObject("event_id", Long.class), rs.getString("event_title"),
                        rs.getObject("showing_id", Long.class), timestamp(rs, "showing_start_time"),
                        rs.getString("status"), rs.getString("payment_status"), rs.getString("payment_method"),
                        rs.getBigDecimal("total_amount"), rs.getLong("quantity"), timestamp(rs, "created_at"),
                        timestamp(rs, "paid_at"), timestamp(rs, "hold_expires_at"), rs.getLong("issued_tickets")));
        long count = total == null ? 0 : total;
        return new AdminOrderPageResponse(rows, count, (int) Math.ceil((double) count / size), page, size);
    }

    private OffsetDateTime timestamp(ResultSet rs, String name) throws SQLException {
        var value = rs.getTimestamp(name);
        return value == null ? null : value.toLocalDateTime().atZone(bookingClock.getZone()).toOffsetDateTime();
    }
}
