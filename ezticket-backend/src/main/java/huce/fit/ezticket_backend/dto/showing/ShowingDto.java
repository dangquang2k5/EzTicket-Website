package huce.fit.ezticket_backend.dto.showing;

import com.fasterxml.jackson.annotation.JsonInclude;
import huce.fit.ezticket_backend.dto.ticket.TierDto;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ShowingDto {
    private Long id;
    private Long eventId;
    private String startTime;
    @Schema(nullable = true)
    private String endTime;
    private String status;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Long checkedInCount;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private List<TierDto> ticketTypes;
}
