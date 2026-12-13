package huce.fit.ezticket_backend.dto.ticket;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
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
public class TierReq {
    private Long id;
    private Long showingId;
    private Integer showingIndex;

    @Size(max = 100, message = "Tên hạng vé tối đa 100 ký tự")
    private String name;

    @DecimalMin(value = "0", message = "Giá vé không được âm")
    private BigDecimal price;

    @Min(value = 1, message = "Tổng số lượng vé phải lớn hơn 0")
    private Integer totalQuantity;

    @Min(value = 1, message = "Giới hạn vé mỗi đơn phải lớn hơn 0")
    private Integer maxPerOrder;

    @Size(max = 100, message = "Tên phân khu tối đa 100 ký tự")
    private String zone;

    private String description;
    private String status;
}
