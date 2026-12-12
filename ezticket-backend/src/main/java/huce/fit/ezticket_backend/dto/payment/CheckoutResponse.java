package huce.fit.ezticket_backend.dto.payment;

import java.time.OffsetDateTime;

public record CheckoutResponse(Long orderId, String orderCode, String paymentRequestRef,
                               String paymentUrl, OffsetDateTime expiresAt) { }
