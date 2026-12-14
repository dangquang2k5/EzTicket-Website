package huce.fit.ezticket_backend.dto.ticket;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** [GĐ2] POST /api/tickets/{code}/check-in body. Gate is optional. */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CheckInRequest {

    @Size(max = 50, message = "Tên cổng tối đa 50 ký tự")
    @Schema(example = "Cổng A")
    private String gate;

    @NotNull(message = "Vui lòng chọn suất diễn cần soát vé")
    @Positive
    @Schema(description = "ID của suất diễn đang soát vé", example = "1")
    private Long showingId;
}
