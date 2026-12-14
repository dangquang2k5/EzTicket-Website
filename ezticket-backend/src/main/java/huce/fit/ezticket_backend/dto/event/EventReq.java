package huce.fit.ezticket_backend.dto.event;

import huce.fit.ezticket_backend.dto.showing.ShowingReq;
import huce.fit.ezticket_backend.dto.ticket.TierReq;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Schema(example = """
        {"title":"Đêm nhạc mùa hè","slug":"dem-nhac-mua-he","categoryId":1,
         "organizerName":"Ban tổ chức EzTicket","venue":"Nhà hát","city":"Hà Nội","status":"DRAFT"}
        """)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EventReq {
    @Size(max = 255, message = "Tên sự kiện tối đa 255 ký tự")
    @Schema(example = "Đêm nhạc mùa hè")
    private String title;
    @Size(max = 255, message = "Slug tối đa 255 ký tự")
    @Schema(example = "dem-nhac-mua-he")
    private String slug;
    @Schema(description = "Chọn ID có thật từ GET /api/categories", example = "1")
    private Long categoryId;
    @Size(max = 150, message = "Slug danh mục tối đa 150 ký tự")
    private String categorySlug;
    @Size(max = 100, message = "Tên danh mục tối đa 100 ký tự")
    private String categoryName;
    private Long organizerId;
    @Size(max = 150, message = "Tên ban tổ chức tối đa 150 ký tự")
    @Schema(example = "Ban tổ chức EzTicket")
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
    @Schema(description = "Thời điểm mở màn theo giờ Việt Nam", example = "2099-01-10T19:00:00")
    private String startTime;
    @Schema(description = "Thời điểm kết thúc theo giờ Việt Nam", example = "2099-01-10T22:00:00")
    private String endTime;
    @Schema(implementation = EventStatus.class, example = "DRAFT")
    private String status;
    private Boolean reconcileAllShowings;
    @Valid
    private List<ShowingReq> showings;
    @Valid
    private List<TierReq> ticketTypes;
}
