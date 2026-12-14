package huce.fit.ezticket_backend.dto.booking;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;

public record HoldTicketRequest(
        @NotEmpty(message = "Giỏ vé không được để trống")
        @Size(max = 10, message = "Mỗi đơn tối đa 10 dòng hạng vé")
        List<@NotNull @Valid Item> items) {
    public List<Item> getItems() { return items; }
    @Schema(name = "HoldTicketItem")
    public record Item(
            @NotNull(message = "ticketTypeId không được để trống")
            @Positive(message = "ticketTypeId phải là số dương")
            @Schema(description = "ID hạng vé từ API tồn vé", minimum = "1", example = "1")
            Long ticketTypeId,
            @NotNull(message = "quantity không được để trống")
            @Positive(message = "quantity phải lớn hơn 0")
            @Schema(description = "Số vé cần giữ", minimum = "1", example = "1")
            Integer quantity) {
        public Long getTicketTypeId() { return ticketTypeId; }
        public Integer getQuantity() { return quantity; }
    }
}
