package huce.fit.ezticket_backend.dto.order;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** POST /api/v1/orders/{id}/cancel request (API Spec 8.5). */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class CancelOrderRequest {

    @Size(max = 255, message = "Lý do hủy tối đa 255 ký tự")
    private String reason;
}
