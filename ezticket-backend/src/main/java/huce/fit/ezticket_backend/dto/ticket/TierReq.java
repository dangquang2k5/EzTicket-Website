package huce.fit.ezticket_backend.dto.ticket;

import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Schema(example = """
        {"name":"Tiêu chuẩn","price":150000,"totalQuantity":100,"maxPerOrder":4,"status":"OPEN"}
        """)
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
    @Schema(example = "Tiêu chuẩn")
    private String name;

    @DecimalMin(value = "0", message = "Giá vé không được âm")
    @Schema(description = "Giá bằng VND", example = "150000")
    private BigDecimal price;

    @Min(value = 1, message = "Tổng số lượng vé phải lớn hơn 0")
    @Schema(example = "100")
    private Integer totalQuantity;

    @Min(value = 1, message = "Giới hạn vé mỗi đơn phải lớn hơn 0")
    @Schema(example = "4")
    private Integer maxPerOrder;

    @Size(max = 100, message = "Tên phân khu tối đa 100 ký tự")
    private String zone;

    private String description;
    @Schema(implementation = TicketTypeStatus.class, example = "OPEN")
    private String status;
}
