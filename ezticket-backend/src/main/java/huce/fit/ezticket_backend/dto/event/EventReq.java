package huce.fit.ezticket_backend.dto.event;

import huce.fit.ezticket_backend.dto.showing.ShowingReq;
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
    @Size(max = 150, message = "Slug danh mục tối đa 150 ký tự")
    private String categorySlug;
    @Size(max = 100, message = "Tên danh mục tối đa 100 ký tự")
    private String categoryName;
    private Long organizerId;
    @Size(max = 150, message = "Tên ban tổ chức tối đa 150 ký tự")
    private String organizerName;
    @Size(max = 500, message = "URL logo ban tổ chức tối đa 500 ký tự")
    private String organizerLogoUrl;
    @Size(max = 2000, message = "Mô tả ban tổ chức tối đa 2000 ký tự")
    private String organizerDescription;
    @Size(max = 100, message = "Email ban tổ chức tối đa 100 ký tự")
    private String organizerContactEmail;
    @Size(max = 20, message = "Số điện thoại ban tổ chức tối đa 20 ký tự")
    private String organizerContactPhone;
    private String description;
    @Size(max = 500, message = "URL ảnh bìa tối đa 500 ký tự")
    private String bannerUrl;
    @Size(max = 255, message = "Địa điểm tối đa 255 ký tự")
    private String venue;
    @Size(max = 100, message = "Tỉnh/Thành phố tối đa 100 ký tự")
    private String city;
    @Size(max = 500, message = "Địa chỉ tổ chức tối đa 500 ký tự")
    private String address;
    private String startTime;
    private String endTime;
    private String status;
    private Boolean reconcileAllShowings;
    @Valid
    private List<ShowingReq> showings;
    @Valid
    private List<TierReq> ticketTypes;
}
