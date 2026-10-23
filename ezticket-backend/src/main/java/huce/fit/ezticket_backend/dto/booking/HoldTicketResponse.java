package huce.fit.ezticket_backend.dto.booking;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** POST /api/v1/bookings/hold response (API Spec 8.1). */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class HoldTicketResponse {

    private Long orderId;
    private String orderCode;
    private String status;
    private BigDecimal totalAmount;
    private LocalDateTime expiresAt;
    private String holdKey;
}
