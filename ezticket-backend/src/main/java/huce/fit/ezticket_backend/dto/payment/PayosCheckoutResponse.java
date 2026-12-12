package huce.fit.ezticket_backend.dto.payment;

import java.io.Serializable;

public record PayosCheckoutResponse(
        Long orderId,
        String orderCode,
        long payosOrderCode,
        String paymentLinkId,
        String bin,
        String accountNumber,
        String accountName,
        long amount,
        String description,
        String checkoutUrl,
        String qrCode,
        String expiresAt
) implements Serializable {
}
