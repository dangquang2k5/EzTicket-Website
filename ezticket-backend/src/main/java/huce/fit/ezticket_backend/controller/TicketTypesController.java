package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.config.ApiStatus;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.showing.ShowingDto;
import huce.fit.ezticket_backend.dto.showing.ShowingReq;
import huce.fit.ezticket_backend.dto.ticket.TierDto;
import huce.fit.ezticket_backend.dto.ticket.TierReq;
import huce.fit.ezticket_backend.security.Permissions;
import huce.fit.ezticket_backend.service.TicketTypesService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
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
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Suất diễn và hạng vé")
@RestController
@RequestMapping(produces = MediaType.APPLICATION_JSON_VALUE)
@RequiredArgsConstructor
public class TicketTypesController {

    private final TicketTypesService ticketTypesService;

    @Operation(summary = "Xem lịch diễn công khai",
            description = "Lấy các suất của sự kiện theo ID.")
    @ApiStatus(errors = {400, 404})
    @GetMapping("/api/events/{eventId}/showings")
    public ResponseEntity<ApiResponse<List<ShowingDto>>> listPublicShowings(@PathVariable Long eventId) {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách suất diễn thành công", ticketTypesService.listPublicShowings(eventId)));
    }

    @Operation(summary = "Quản trị danh sách suất diễn",
            description = "ADMIN cần quyền showing.read.all.")
    @ApiStatus(errors = {400, 404})
    @GetMapping("/api/admin/events/{eventId}/showings")
    @PreAuthorize("hasAuthority('showing.read.all')")
    public ResponseEntity<ApiResponse<List<ShowingDto>>> listAdminShowings(@PathVariable Long eventId) {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách suất diễn thành công", ticketTypesService.listShowings(eventId)));
    }

    @Operation(summary = "Tạo suất diễn",
            description = "ADMIN cần quyền showing.create. Thời gian được hiểu theo giờ Việt Nam.")
    @ApiStatus(success = 201, errors = {400, 404, 409})
    @PostMapping("/api/admin/events/{eventId}/showings")
    @PreAuthorize("hasAuthority('showing.create')")
    public ResponseEntity<ApiResponse<ShowingDto>> createShowing(
            @PathVariable Long eventId,
            @RequestBody(required = false) ShowingReq req, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo suất diễn thành công", ticketTypesService.createShowing(eventId, req,
                        Permissions.has(authentication, "showing.read.all"))));
    }

    @Operation(summary = "Cập nhật suất diễn",
            description = "ADMIN cần quyền showing.update. Khi thiếu showing.read.all, phản hồi lược bỏ dữ liệu soát vé và các hạng vé.")
    @ApiStatus(errors = {400, 404, 409})
    @PutMapping("/api/admin/showings/{id}")
    @PreAuthorize("hasAuthority('showing.update')")
    public ResponseEntity<ApiResponse<ShowingDto>> updateShowing(
            @PathVariable Long id,
            @RequestBody ShowingReq req, Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật suất diễn thành công", ticketTypesService.updateShowing(id, req,
                Permissions.has(authentication, "showing.read.all"))));
    }

    @Operation(summary = "Xóa suất diễn",
            description = "ADMIN cần cả showing.delete và tier.delete. Suất đã có giao dịch hoặc suất cuối của sự kiện mở bán có thể bị từ chối.")
    @ApiStatus(errors = {400, 404, 409})
    @DeleteMapping("/api/admin/showings/{id}")
    @PreAuthorize("hasAuthority('showing.delete') and hasAuthority('tier.delete')")
    public ResponseEntity<ApiResponse<Void>> deleteShowing(@PathVariable Long id) {
        ticketTypesService.deleteShowing(id);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa suất diễn thành công", null));
    }

    @Operation(summary = "Thêm hạng vé vào suất diễn",
            description = "ADMIN cần quyền tier.create. Giá tính bằng đồng Việt Nam, giá 0 là vé miễn phí.")
    @ApiStatus(success = 201, errors = {400, 404, 409})
    @PostMapping("/api/admin/showings/{showingId}/ticket-types")
    @PreAuthorize("hasAuthority('tier.create')")
    public ResponseEntity<ApiResponse<TierDto>> create(
            @PathVariable Long showingId,
            @Valid @RequestBody TierReq req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo hạng vé thành công", ticketTypesService.create(showingId, req)));
    }

    @Operation(summary = "Thêm hạng vé theo sự kiện",
            description = "ADMIN cần quyền tier.create. Nếu bỏ trống showingId thì cần thêm quyền showing.create.")
    @ApiStatus(success = 201, errors = {400, 404, 409})
    @PostMapping("/api/admin/events/{eventId}/ticket-types")
    @PreAuthorize("hasAuthority('tier.create') and (#req.showingId != null or hasAuthority('showing.create'))")
    public ResponseEntity<ApiResponse<TierDto>> createForEvent(
            @PathVariable Long eventId,
            @Valid @RequestBody TierReq req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo hạng vé thành công", ticketTypesService.createForEvent(eventId, req)));
    }

    @Operation(summary = "Cập nhật hạng vé",
            description = "ADMIN cần quyền tier.update.")
    @ApiStatus(errors = {400, 404, 409})
    @PutMapping("/api/admin/ticket-types/{id}")
    @PreAuthorize("hasAuthority('tier.update')")
    public ResponseEntity<ApiResponse<TierDto>> update(
            @PathVariable Long id,
            @Valid @RequestBody TierReq req) {
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật hạng vé thành công", ticketTypesService.update(id, req)));
    }

    @Operation(summary = "Xóa hạng vé",
            description = "ADMIN cần quyền tier.delete.")
    @ApiStatus(errors = {400, 404, 409})
    @DeleteMapping("/api/admin/ticket-types/{id}")
    @PreAuthorize("hasAuthority('tier.delete')")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long id) {
        ticketTypesService.delete(id);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa hạng vé thành công", null));
    }
}
