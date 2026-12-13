package huce.fit.ezticket_backend.dto.ticket;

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
    private String zone;
    private String description;
    private String status;
}
