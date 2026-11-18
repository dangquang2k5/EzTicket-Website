package huce.fit.ezticket_backend.dto.event;

import huce.fit.ezticket_backend.dto.ticket.TierReq;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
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
public class EventReq {
    @Size(max = 255, message = "Tên sự kiện tối đa 255 ký tự")
    private String title;
    @Size(max = 255, message = "Slug tối đa 255 ký tự")
    private String slug;
    private Long categoryId;
    private String categorySlug;
    private String categoryName;
    private Long organizerId;
    private String organizerName;
    private String organizerLogoUrl;
    private String description;
    private String bannerUrl;
    @Size(max = 255, message = "Địa điểm tối đa 255 ký tự")
    private String venue;
    @Size(max = 100, message = "Tỉnh/Thành phố tối đa 100 ký tự")
    private String city;
    private String address;
    private String startTime;
    private String endTime;
    private String status;
    private Boolean reconcileAllShowings;
    @Valid
    private List<TierReq> ticketTypes;
}
