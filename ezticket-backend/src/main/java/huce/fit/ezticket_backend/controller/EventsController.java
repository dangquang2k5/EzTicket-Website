package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.config.ApiStatus;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.event.BannerUploadDto;
import huce.fit.ezticket_backend.dto.event.EventDto;
import huce.fit.ezticket_backend.dto.event.EventReq;
import huce.fit.ezticket_backend.dto.inventory.InventorySnapshot;
import huce.fit.ezticket_backend.dto.inventory.EventCard;
import huce.fit.ezticket_backend.dto.inventory.PublicEventResponse;
import huce.fit.ezticket_backend.security.Permissions;
import huce.fit.ezticket_backend.service.EventsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@Tag(name = "Sự kiện")
@RestController
@RequestMapping(produces = MediaType.APPLICATION_JSON_VALUE)
@RequiredArgsConstructor
public class EventsController {

    private final EventsService eventsService;

    @Operation(summary = "Danh sách sự kiện rút gọn cho trang chủ và tìm kiếm")
    @ApiStatus(errors = {400})
    @GetMapping("/api/events/cards")
    public ResponseEntity<ApiResponse<List<EventCard>>> cards(
            @Parameter(schema = @Schema(minimum = "0")) @RequestParam(defaultValue = "0") int page,
            @Parameter(schema = @Schema(minimum = "1", maximum = "100")) @RequestParam(defaultValue = "100") int size) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Danh sách sự kiện", eventsService.listCards(page, size)));
    }

    @Operation(summary = "Tìm sự kiện công khai",
            description = "Danh sách được phân trang từ 0 và không hiển thị sự kiện nháp.")
    @ApiStatus(errors = {400})
    @GetMapping("/api/events")
    public ResponseEntity<ApiResponse<List<PublicEventResponse>>> list(
            @Parameter(description = "Chỉ số trang, bắt đầu từ 0", schema = @Schema(type = "integer", format = "int32", minimum = "0", defaultValue = "0"))
            @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Số sự kiện tối đa trong một trang", schema = @Schema(type = "integer", format = "int32", minimum = "1", maximum = "100", defaultValue = "100"))
            @RequestParam(defaultValue = "100") int size) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Danh sách sự kiện", eventsService.listPublicEvents(page, size)));
    }

    @Operation(summary = "Xem sự kiện theo slug",
            description = "Dùng slug từ danh sách sự kiện công khai.")
    @ApiStatus(errors = {404})
    @GetMapping("/api/events/by-slug/{slug}")
    public ResponseEntity<ApiResponse<PublicEventResponse>> getBySlug(@PathVariable String slug) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Thông tin sự kiện", eventsService.getBySlug(slug)));
    }

    @Operation(summary = "Xem số vé còn lại",
            description = "Ảnh chụp tồn vé theo từng suất và hạng tại thời điểm gửi yêu cầu.")
    @ApiStatus(errors = {400, 404})
    @GetMapping("/api/events/{id}/inventory")
    public ResponseEntity<ApiResponse<InventorySnapshot>> getInventory(@PathVariable Long id) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Tồn vé hiện tại", eventsService.getSnapshot(id)));
    }

    @Operation(summary = "Liệt kê sự kiện cho quản trị viên",
            description = "ADMIN cần quyền event.read.all. Chi tiết suất phụ thuộc quyền showing.read.all.")
    @GetMapping("/api/admin/events")
    @PreAuthorize("hasAuthority('event.read.all')")
    public ResponseEntity<ApiResponse<List<EventDto>>> listAdminEvents(Authentication authentication) {
        List<EventDto> events = eventsService.listAdminEvents(Permissions.has(authentication, "showing.read.all"));
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách sự kiện thành công", events));
    }

    @Operation(summary = "Tải ảnh bìa sự kiện",
            description = "ADMIN cần quyền event.banner.upload. Gửi tệp ảnh bằng multipart/form-data, tối đa 10 MB.")
    @ApiStatus(errors = {400, 502, 503, 504})
    @PostMapping(value = "/api/admin/events/banner", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('event.banner.upload')")
    public ResponseEntity<ApiResponse<BannerUploadDto>> uploadBanner(
            @Parameter(description = "Tệp ảnh bìa")
            @RequestParam("file") MultipartFile file,
            @RequestParam(name = "folder", defaultValue = "ticketbox_banners") String folder) {
        BannerUploadDto data = eventsService.uploadBanner(file, folder);
        String msg = data.isReused()
                ? "Ảnh đã có sẵn trên Cloudinary, sử dụng lại đường dẫn hiện có"
                : "Đã tải ảnh lên Cloudinary thành công";
        return ResponseEntity.ok(ApiResponse.ok(msg, data));
    }

    @Operation(summary = "Tạo sự kiện",
            description = "ADMIN cần quyền event.create. Thêm suất cần showing.create, thêm hạng vé cần tier.create. Bản nháp có thể chưa có lịch.")
    @ApiStatus(success = 201, errors = {400, 404, 409})
    @PostMapping("/api/admin/events")
    @PreAuthorize("""
            hasAuthority('event.create')
            and ((#req.startTime == null and (#req.showings == null or #req.showings.isEmpty()))
                 or hasAuthority('showing.create'))
            and (#req.ticketTypes == null or #req.ticketTypes.isEmpty() or hasAuthority('tier.create'))
            """)
    public ResponseEntity<ApiResponse<EventDto>> create(
            @Valid @RequestBody EventReq req,
            Authentication authentication) {
        String creatorEmail = authentication != null ? authentication.getName() : null;
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo sự kiện thành công", eventsService.createEvent(req, creatorEmail,
                        Permissions.has(authentication, "showing.read.all"))));
    }

    @Operation(summary = "Cập nhật sự kiện",
            description = "ADMIN cần quyền event.update. Tạo hoặc sửa suất cần quyền tương ứng. Thay danh sách hạng vé yêu cầu đủ quyền tạo, sửa và xóa hạng.")
    @ApiStatus(errors = {400, 404, 409})
    @PutMapping("/api/admin/events/{id}")
    // The bulk editor can create a first showing or replace the existing tier list.
    @PreAuthorize("""
            hasAuthority('event.update')
            and (#req.ticketTypes == null
                 or (hasAuthority('tier.create') and hasAuthority('tier.update') and hasAuthority('tier.delete')))
            """)
    public ResponseEntity<ApiResponse<EventDto>> update(
            @PathVariable Long id,
            @Valid @RequestBody EventReq req, Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật sự kiện thành công", eventsService.updateEvent(id, req, authentication)));
    }

    @Operation(summary = "Xóa sự kiện",
            description = "ADMIN cần cả event.delete, showing.delete và tier.delete.")
    @ApiStatus(errors = {400, 404, 409})
    @DeleteMapping("/api/admin/events/{id}")
    @PreAuthorize("hasAuthority('event.delete') and hasAuthority('showing.delete') and hasAuthority('tier.delete')")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long id) {
        eventsService.deleteEvent(id);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa sự kiện thành công", null));
    }
}
