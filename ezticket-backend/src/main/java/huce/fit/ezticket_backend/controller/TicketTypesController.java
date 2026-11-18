package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.showing.ShowingDto;
import huce.fit.ezticket_backend.dto.showing.ShowingReq;
import huce.fit.ezticket_backend.dto.ticket.TierDto;
import huce.fit.ezticket_backend.dto.ticket.TierReq;
import huce.fit.ezticket_backend.service.TicketTypesService;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class TicketTypesController {

    private final TicketTypesService ticketTypesService;

    @GetMapping("/api/events/{eventId}/showings")
    public ResponseEntity<ApiResponse<List<ShowingDto>>> listPublicShowings(@PathVariable Long eventId) {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách suất diễn thành công", ticketTypesService.listPublicShowings(eventId)));
    }

    @GetMapping("/api/admin/events/{eventId}/showings")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<ShowingDto>>> listAdminShowings(@PathVariable Long eventId) {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách suất diễn thành công", ticketTypesService.listShowings(eventId)));
    }

    @PostMapping("/api/admin/events/{eventId}/showings")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<ShowingDto>> createShowing(
            @PathVariable Long eventId,
            @RequestBody(required = false) ShowingReq req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo suất diễn thành công", ticketTypesService.createShowing(eventId, req)));
    }

    @PutMapping("/api/admin/showings/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<ShowingDto>> updateShowing(
            @PathVariable Long id,
            @RequestBody ShowingReq req) {
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật suất diễn thành công", ticketTypesService.updateShowing(id, req)));
    }

    @DeleteMapping("/api/admin/showings/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteShowing(@PathVariable Long id) {
        ticketTypesService.deleteShowing(id);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa suất diễn thành công", null));
    }

    @PostMapping("/api/admin/showings/{showingId}/ticket-types")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<TierDto>> create(
            @PathVariable Long showingId,
            @Valid @RequestBody TierReq req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo hạng vé thành công", ticketTypesService.create(showingId, req)));
    }

    @PostMapping("/api/admin/events/{eventId}/ticket-types")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<TierDto>> createForEvent(
            @PathVariable Long eventId,
            @Valid @RequestBody TierReq req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo hạng vé thành công", ticketTypesService.createForEvent(eventId, req)));
    }

    @PutMapping("/api/admin/ticket-types/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<TierDto>> update(
            @PathVariable Long id,
            @Valid @RequestBody TierReq req) {
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật hạng vé thành công", ticketTypesService.update(id, req)));
    }

    @DeleteMapping("/api/admin/ticket-types/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long id) {
        ticketTypesService.delete(id);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa hạng vé thành công", null));
    }
}
