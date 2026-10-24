package huce.fit.ezticket_backend.dto.admin;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record AdminOrderPageResponse(List<Row> content, long totalElements, int totalPages, int number, int size) {
    public record Row(Long id, String orderCode, String customerName, String customerEmail,
                      Long eventId, String eventTitle, Long showingId, OffsetDateTime showingStartTime,
                      String status, String paymentStatus, String paymentMethod, BigDecimal totalAmount,
                      long quantity, OffsetDateTime createdAt, OffsetDateTime paidAt,
                      OffsetDateTime holdExpiresAt, long issuedTickets) { }
}
