package huce.fit.ezticket_backend.dto.admin;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/** One row per issued ticket. QR payloads, signatures and payment secrets are never exported. */
public record AdminAttendeeResponse(long id, String ticketCode, String holderName, String buyerName,
                                    String buyerEmail, String buyerPhone, long eventId, String eventTitle,
                                    long showingId, OffsetDateTime showingStartTime, String ticketTypeName,
                                    String orderCode, BigDecimal unitPrice, String status,
                                    OffsetDateTime checkedInAt, OffsetDateTime paidAt) { }
