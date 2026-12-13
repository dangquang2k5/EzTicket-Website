package huce.fit.ezticket_backend.dto.event;

import huce.fit.ezticket_backend.dto.showing.ShowingDto;
import huce.fit.ezticket_backend.dto.ticket.TierDto;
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
    private String city;
    private String address;
    private String startTime;
    private String endTime;
    private String status;
    private Long categoryId;
    private String categoryName;
    private String categorySlug;
    private Long organizerId;
    private String organizerName;
    private String organizerLogoUrl;
    private String organizerDescription;
    private String organizerContactEmail;
    private String organizerContactPhone;
    private List<ShowingDto> showings;
    private List<TierDto> ticketTypes;
}
