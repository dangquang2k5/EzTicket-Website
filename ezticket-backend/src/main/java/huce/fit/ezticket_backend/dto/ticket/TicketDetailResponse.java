package huce.fit.ezticket_backend.dto.ticket;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;

/** GET /api/tickets/{code} detail (US-KH-06 AC-02). No QR secret material is logged. */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TicketDetailResponse {

    private String code;
    private Long showingId;
    private String eventTitle;
    private OffsetDateTime eventTime;
    private String venue;
    private String ticketType;
    @Schema(nullable = true)
    private String holderName;
    private String buyerEmail;
    @Schema(nullable = true)
    private String categoryName;
    private String status;
    private String qrContent;
    private String qrSignature;
    @Schema(nullable = true)
    private OffsetDateTime checkedInAt;
}
