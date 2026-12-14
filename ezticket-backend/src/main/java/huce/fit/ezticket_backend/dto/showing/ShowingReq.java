package huce.fit.ezticket_backend.dto.showing;

import huce.fit.ezticket_backend.entity.enums.ShowingStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Schema(example = """
        {"startTime":"2099-01-10T19:00:00","endTime":"2099-01-10T22:00:00","status":"OPEN"}
        """)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ShowingReq {
    @Schema(description = "Giờ Việt Nam", example = "2099-01-10T19:00:00")
    private String startTime;
    @Schema(description = "Giờ Việt Nam", example = "2099-01-10T22:00:00")
    private String endTime;
    @Schema(implementation = ShowingStatus.class, example = "OPEN")
    private String status;
}
