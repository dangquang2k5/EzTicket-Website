package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.event.BannerUploadDto;
import huce.fit.ezticket_backend.dto.event.EventDto;
import huce.fit.ezticket_backend.dto.event.EventReq;
import huce.fit.ezticket_backend.dto.inventory.InventorySnapshot;
import huce.fit.ezticket_backend.dto.inventory.PublicEventResponse;
import huce.fit.ezticket_backend.service.EventsService;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequiredArgsConstructor
public class EventsController {

    private final EventsService eventsService;

    @GetMapping("/api/events")
    public ResponseEntity<ApiResponse<List<PublicEventResponse>>> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "100") int size) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Danh sách sự kiện", eventsService.listPublicEvents(page, size)));
    }

    @GetMapping("/api/events/by-slug/{slug}")
    public ResponseEntity<ApiResponse<PublicEventResponse>> getBySlug(@PathVariable String slug) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Thông tin sự kiện", eventsService.getBySlug(slug)));
    }

    @GetMapping("/api/events/{id}/inventory")
    public ResponseEntity<ApiResponse<InventorySnapshot>> getInventory(@PathVariable Long id) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Tồn vé hiện tại", eventsService.getSnapshot(id)));
    }

    @GetMapping("/api/admin/events")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<EventDto>>> listAdminEvents() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách sự kiện thành công", eventsService.listAdminEvents()));
    }

    @PostMapping(value = "/api/admin/events/banner", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<BannerUploadDto>> uploadBanner(
            @RequestParam("file") MultipartFile file,
            @RequestParam(name = "folder", defaultValue = "ticketbox_banners") String folder) {
        BannerUploadDto data = eventsService.uploadBanner(file, folder);
        String msg = data.isReused()
                ? "Ảnh đã có sẵn trên Cloudinary, sử dụng lại đường dẫn hiện có"
                : "Đã tải ảnh lên Cloudinary thành công";
        return ResponseEntity.ok(ApiResponse.ok(msg, data));
    }

    @PostMapping("/api/admin/events")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<EventDto>> create(
            @Valid @RequestBody EventReq req,
            Authentication authentication) {
        String creatorEmail = authentication != null ? authentication.getName() : null;
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo sự kiện thành công", eventsService.createEvent(req, creatorEmail)));
    }

    @PutMapping("/api/admin/events/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<EventDto>> update(
            @PathVariable Long id,
            @Valid @RequestBody EventReq req) {
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật sự kiện thành công", eventsService.updateEvent(id, req)));
    }

    @DeleteMapping("/api/admin/events/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long id) {
        eventsService.deleteEvent(id);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa sự kiện thành công", null));
    }
}
