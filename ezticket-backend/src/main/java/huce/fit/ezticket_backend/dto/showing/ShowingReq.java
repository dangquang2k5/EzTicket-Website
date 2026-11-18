package huce.fit.ezticket_backend.dto.showing;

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
public class ShowingReq {
    private String startTime;
    private String endTime;
    private String status;
}
