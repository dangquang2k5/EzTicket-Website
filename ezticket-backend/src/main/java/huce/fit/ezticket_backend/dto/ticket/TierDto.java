package huce.fit.ezticket_backend.dto.ticket;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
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
public class TierDto {
    private Long id;
    private Long showingId;
    private String name;
    private BigDecimal price;
    private Integer totalQuantity;
    private Integer soldQuantity;
    private long heldQuantity;
    private long availableQuantity;
    private Integer maxPerOrder;
    @Schema(nullable = true)
    private String zone;
    @Schema(nullable = true)
    private String description;
    private String status;
}
