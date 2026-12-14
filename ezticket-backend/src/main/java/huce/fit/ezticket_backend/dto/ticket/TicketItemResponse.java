package huce.fit.ezticket_backend.dto.ticket;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;

/** GET /api/tickets/my item (US-KH-06 AC-01). */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TicketItemResponse {

    private String code;
    private Long showingId;
    private String eventTitle;
    private OffsetDateTime eventTime;
    private String venue;
    private String ticketType;
    @Schema(nullable = true)
    private String holderName;
    @Schema(nullable = true)
    private String categoryName;
    private String status;
    @Schema(nullable = true)
    private String qrUrl;
}
