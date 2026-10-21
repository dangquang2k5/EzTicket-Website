package huce.fit.ezticket_backend.dto.payment;

import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import java.math.BigDecimal;

public record PaymentStatusResponse(Long orderId, String orderCode, OrderStatus orderStatus,
                                    PaymentStatus paymentStatus, BigDecimal totalAmount, String message) { }
