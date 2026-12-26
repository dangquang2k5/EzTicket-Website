package huce.fit.ezticket_backend.service.admin;

import huce.fit.ezticket_backend.dto.admin.AdminAttendeeResponse;
import huce.fit.ezticket_backend.dto.admin.AdminDashboardResponse;
import huce.fit.ezticket_backend.dto.admin.AdminDashboardResponse.*;
import huce.fit.ezticket_backend.dto.admin.AdminPageResponse;
import huce.fit.ezticket_backend.exception.BookingException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AdminReportService {
    private final AdminReportRepository reports;
    private final Clock bookingClock;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AdminDashboardResponse dashboard(LocalDate from, LocalDate to, Long eventId, Long showingId) {
        LocalDate today = LocalDate.now(bookingClock);
        LocalDate end = to == null ? today : to;
        AdminReportFilter filter = filter(from == null ? end.minusDays(29) : from, end, eventId, showingId);
        var options = reports.catalog();
        var money = reports.revenueByEvent(filter);
        var inventory = reports.inventoryByEvent(filter);
        var issued = reports.issuanceByEvent(filter);
        var days = reports.revenueByDay(filter);
        var totals = reports.revenueSummary(filter);
        List<EventMetrics> eventRows = new ArrayList<>();
        long sold = 0, capacity = 0, ticketCount = 0, checkedIn = 0;
        for (EventOption option : options) {
            if (filter.eventId() != null && option.id() != filter.eventId()) continue;
            var sales = money.getOrDefault(option.id(), new AdminReportRepository.Revenue(BigDecimal.ZERO, 0, 0));
            var stock = inventory.getOrDefault(option.id(), new AdminReportRepository.Inventory(0, 0, 0));
            var tickets = issued.getOrDefault(option.id(), new AdminReportRepository.Issuance(0, 0));
            sold += stock.sold(); capacity += stock.capacity();
            ticketCount += tickets.issued(); checkedIn += tickets.checkedIn();
            eventRows.add(new EventMetrics(option.id(), option.title(), option.slug(), option.bannerUrl(),
                    option.venue(), option.city(), option.status(), sales.amount(), sales.orders(), stock.sold(),
                    stock.capacity(), percentage(stock.sold(), stock.capacity()), tickets.issued(), tickets.checkedIn(), stock.showings()));
        }
        List<DailyRevenue> daily = new ArrayList<>();
        for (LocalDate day = filter.from(); !day.isAfter(filter.to()); day = day.plusDays(1)) {
            daily.add(days.getOrDefault(day, new DailyRevenue(day, BigDecimal.ZERO, 0, 0)));
        }
        return new AdminDashboardResponse(OffsetDateTime.now(bookingClock), filter.from(), filter.to(),
                new Summary(totals.amount(), totals.orders(), sold, capacity, percentage(sold, capacity),
                        ticketCount, checkedIn, reports.reviewRequired(filter)), daily, eventRows, options);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AdminPageResponse<AdminAttendeeResponse> attendees(LocalDate from, LocalDate to,
                                                             Long eventId, Long showingId, int page, int size) {
        if (page < 0 || size < 1 || size > 100) throw invalid("Trang phải từ 0 và kích thước từ 1 đến 100.");
        AdminReportFilter filter = filter(from, to, eventId, showingId);
        long total = reports.attendeeCount(filter);
        return new AdminPageResponse<>(reports.attendeePage(filter, (long) page * size, size),
                total, (total + size - 1) / size, page, size);
    }

    /** Export dates are optional: no dates means every attendee, not just the dashboard's 30 days. */
    @Transactional(readOnly = true)
    public AdminReportFilter filter(LocalDate from, LocalDate to, Long eventId, Long showingId) {
        if ((eventId != null && eventId <= 0) || (showingId != null && showingId <= 0)) throw invalid("ID phải là số dương.");
        if ((from != null && (from.getYear() < 1 || from.getYear() > 9999))
                || (to != null && (to.getYear() < 1 || to.getYear() > 9999))) throw invalid("Ngày không hợp lệ.");
        if (from != null && to != null && (to.isBefore(from) || ChronoUnit.DAYS.between(from, to) >= 366)) {
            throw invalid("Khoảng thời gian phải tăng dần và không quá 366 ngày.");
        }
        if (eventId != null && !reports.eventExists(eventId)) {
            throw new BookingException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Không tìm thấy sự kiện.");
        }
        if (showingId != null) {
            Long owner = reports.showingEvent(showingId).orElseThrow(() ->
                    new BookingException(HttpStatus.NOT_FOUND, "SHOWING_NOT_FOUND", "Không tìm thấy suất diễn."));
            if (eventId != null && !owner.equals(eventId)) throw invalid("Suất diễn không thuộc sự kiện đã chọn.");
            eventId = owner;
        }
        return new AdminReportFilter(from, to, eventId, showingId);
    }

    private static BigDecimal percentage(long numerator, long denominator) {
        return denominator == 0 ? BigDecimal.ZERO : BigDecimal.valueOf(numerator).multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(denominator), 2, RoundingMode.HALF_UP);
    }
    private static BookingException invalid(String message) { return BookingException.invalid("INVALID_REPORT_FILTER", message); }
}
