package huce.fit.ezticket_backend.dto.payment;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** POST /api/v1/orders/{id}/payment request (API Spec 8.4). */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class PaymentRequest {

    @NotBlank(message = "paymentMethod không được để trống")
    private String paymentMethod;

    private String returnUrl;
}
