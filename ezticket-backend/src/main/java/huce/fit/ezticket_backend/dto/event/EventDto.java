package huce.fit.ezticket_backend.dto.event;

import huce.fit.ezticket_backend.dto.showing.ShowingDto;
import huce.fit.ezticket_backend.dto.ticket.TierDto;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;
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
public class EventDto {
    private Long id;
    private String title;
    private String slug;
    private String description;
    private String bannerUrl;
    private String venue;
    @Schema(nullable = true)
    private String city;
    private String address;
    @Schema(nullable = true)
    private String startTime;
    @Schema(nullable = true)
    private String endTime;
    private String status;
    @Schema(nullable = true)
    private Long categoryId;
    @Schema(nullable = true)
    private String categoryName;
    @Schema(nullable = true)
    private String categorySlug;
    @Schema(nullable = true)
    private Long organizerId;
    @Schema(nullable = true)
    private String organizerName;
    @Schema(nullable = true)
    private String organizerLogoUrl;
    @Schema(nullable = true)
    private String organizerDescription;
    @Schema(nullable = true)
    private String organizerContactEmail;
    @Schema(nullable = true)
    private String organizerContactPhone;
    private List<ShowingDto> showings;
    private List<TierDto> ticketTypes;
}
