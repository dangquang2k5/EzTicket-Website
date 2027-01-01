package huce.fit.ezticket_backend.dto.inventory;

import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.entity.enums.ShowingStatus;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record EventCard(Long id, String title, String slug, String descriptionText, String bannerUrl,
                        String venue, String city, OffsetDateTime startTime, OffsetDateTime endTime,
                        EventStatus status, boolean salesOpen, PublicEventResponse.CategoryInfo category,
                        BigDecimal minPrice, int tierCount, long totalQuantity, long soldQuantity,
                        long availableQuantity, long heldQuantity, int openTierCount, List<Slot> showings) {
    public record Slot(Long id, OffsetDateTime startTime, boolean salesOpen, ShowingStatus status,
                       long availableQuantity, BigDecimal minPrice) {}
}
