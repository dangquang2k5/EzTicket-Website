package huce.fit.ezticket_backend.dto.inventory;

import huce.fit.ezticket_backend.entity.enums.EventStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.OffsetDateTime;
import java.util.List;

public record PublicEventResponse(Long id, String title, String slug, String description,
        @Schema(nullable = true) String bannerUrl, String venue, @Schema(nullable = true) String city,
        OffsetDateTime startTime,
        @Schema(nullable = true) OffsetDateTime endTime,
        EventStatus status, boolean salesOpen, CategoryInfo category,
        List<TicketInventoryItem> ticketTypes, @Schema(nullable = true) String address, OrganizerInfo organizer,
        List<ShowingInventory> showings, String descriptionText) {
    public record CategoryInfo(Long id, String name, String slug) { }
    @Schema(nullable = true, description = "Thông tin ban tổ chức nếu sự kiện đã gắn ban tổ chức")
    public record OrganizerInfo(Long id, String name,
                                @Schema(nullable = true) String logoUrl,
                                @Schema(nullable = true) String description,
                                @Schema(nullable = true) String contactEmail,
                                @Schema(nullable = true) String contactPhone) { }
}
