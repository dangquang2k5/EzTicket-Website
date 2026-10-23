package huce.fit.ezticket_backend.dto.payment;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** POST /api/v1/orders/{id}/payment response (API Spec 8.4). */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaymentResponse {

    private Long orderId;
    private String orderCode;
    private String status;
    private BigDecimal totalAmount;
    private String transactionId;
    private LocalDateTime paidAt;
    private List<TicketSummary> tickets;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class TicketSummary {
        private String code;
        private String qrContent;
        private String status;
    }
}
