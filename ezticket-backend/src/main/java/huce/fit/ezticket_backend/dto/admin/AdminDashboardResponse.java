package huce.fit.ezticket_backend.dto.admin;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

public record AdminDashboardResponse(OffsetDateTime generatedAt, LocalDate from, LocalDate to,
                                     Summary summary, List<DailyRevenue> dailyRevenue,
                                     List<EventMetrics> events, List<EventOption> eventOptions) {
    public record Summary(BigDecimal totalRevenue, long paidOrders, long ticketsSold, long totalCapacity,
                          BigDecimal occupancyRate, long issuedTickets, long checkedInTickets,
                          long reviewRequiredOrders) { }
    public record DailyRevenue(LocalDate date, BigDecimal revenue, long paidOrders, long tickets) { }
    public record EventMetrics(long eventId, String title, String slug, String bannerUrl, String venue,
                               String city, String status, BigDecimal revenue, long paidOrders,
                               long ticketsSold, long totalCapacity, BigDecimal occupancyRate,
                               long issuedTickets, long checkedInTickets, long showingCount) { }
    public record EventOption(long id, String title, String slug, String status, String bannerUrl,
                              String venue, String city, String organizerName, List<ShowingOption> showings) { }
    public record ShowingOption(long id, OffsetDateTime startTime, OffsetDateTime endTime, String status,
                                List<TierOption> ticketTypes) { }
    public record TierOption(long id, String name, BigDecimal price, int totalQuantity, int soldQuantity,
                             long heldQuantity, long availableQuantity, Integer maxPerOrder, String status) { }
}
