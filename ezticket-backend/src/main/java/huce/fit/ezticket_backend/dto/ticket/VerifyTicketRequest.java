package huce.fit.ezticket_backend.dto.ticket;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** [GĐ2] POST /api/tickets/verify body (API Spec 9.4, group 6). */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class VerifyTicketRequest {

    @NotBlank(message = "qrContent không được để trống")
    @Schema(description = "Nội dung đầy đủ đọc từ mã QR của vé")
    private String qrContent;

    @Positive
    private Long eventId;

    @NotNull(message = "Vui lòng chọn suất diễn cần soát vé")
    @Positive
    @Schema(description = "ID suất cần kiểm tra", example = "1")
    private Long showingId;
}
