package huce.fit.ezticket_backend.dto.booking;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;

public record HoldTicketRequest(
        @NotEmpty @Size(max = 10) List<@NotNull @Valid Item> items) {
    public record Item(@NotNull @Positive Long ticketTypeId, @NotNull @Positive Integer quantity) { }
}
