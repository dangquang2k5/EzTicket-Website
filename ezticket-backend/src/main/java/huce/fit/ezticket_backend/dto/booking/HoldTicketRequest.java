package huce.fit.ezticket_backend.dto.booking;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

/**
 * POST /api/v1/bookings/hold request (API Spec 8.1).
 * items: 1-10 dong, moi dong {ticketTypeId, quantity}.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class HoldTicketRequest {

    @NotEmpty(message = "Giỏ vé không được để trống")
    @Size(max = 10, message = "Mỗi đơn tối đa 10 dòng hạng vé")
    @Valid
    private List<Item> items;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Item {

        @NotNull(message = "ticketTypeId không được để trống")
        private Long ticketTypeId;

        @NotNull(message = "quantity không được để trống")
        @Min(value = 1, message = "quantity phải lớn hơn 0")
        private Integer quantity;
    }
}
