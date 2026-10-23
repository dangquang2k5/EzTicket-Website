package huce.fit.ezticket_backend.dto.inventory;

import huce.fit.ezticket_backend.entity.enums.EventStatus;
import java.time.OffsetDateTime;
import java.util.List;

public record PublicEventResponse(Long id, String title, String slug, String description,
        String bannerUrl, String venue, String city, OffsetDateTime startTime,
        OffsetDateTime endTime, EventStatus status, boolean salesOpen, CategoryInfo category,
        List<TicketInventoryItem> ticketTypes, String address, OrganizerInfo organizer,
        List<ShowingInventory> showings, String descriptionText) {
    public record CategoryInfo(Long id, String name, String slug) { }
    public record OrganizerInfo(Long id, String name, String logoUrl, String description,
                                String contactEmail, String contactPhone) { }
}
