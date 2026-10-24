package huce.fit.ezticket_backend.service.admin;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;

import java.time.LocalDate;

public record AdminReportFilter(LocalDate from, LocalDate to, Long eventId, Long showingId) {
    public String scope(String ticketAlias) {
        return (eventId == null ? "" : " AND " + ticketAlias + ".event_id = :eventId")
                + (showingId == null ? "" : " AND " + ticketAlias + ".showing_id = :showingId");
    }

    public String dates(String timestampExpression) {
        return (from == null ? "" : " AND " + timestampExpression + " >= :fromTime")
                + (to == null ? "" : " AND " + timestampExpression + " < :untilTime");
    }

    public MapSqlParameterSource parameters() {
        MapSqlParameterSource p = new MapSqlParameterSource();
        if (eventId != null) p.addValue("eventId", eventId);
        if (showingId != null) p.addValue("showingId", showingId);
        if (from != null) p.addValue("fromTime", from.atStartOfDay());
        if (to != null) p.addValue("untilTime", to.plusDays(1).atStartOfDay());
        return p;
    }
}
