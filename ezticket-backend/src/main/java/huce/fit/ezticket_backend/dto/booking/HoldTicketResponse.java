package huce.fit.ezticket_backend.dto.booking;

import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record HoldTicketResponse(Long orderId, String orderCode, OrderStatus status,
                                 BigDecimal totalAmount, OffsetDateTime serverTime,
                                 OffsetDateTime expiresAt) { }
