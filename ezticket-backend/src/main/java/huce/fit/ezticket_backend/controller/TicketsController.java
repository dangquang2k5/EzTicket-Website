package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.config.ApiStatus;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.ticket.CheckInRequest;
import huce.fit.ezticket_backend.dto.ticket.CheckInResponse;
import huce.fit.ezticket_backend.dto.ticket.TicketDetailResponse;
import huce.fit.ezticket_backend.dto.ticket.TicketItemResponse;
import huce.fit.ezticket_backend.dto.ticket.VerifyTicketRequest;
import huce.fit.ezticket_backend.dto.ticket.VerifyTicketResponse;
import huce.fit.ezticket_backend.entity.enums.TicketStatus;
import huce.fit.ezticket_backend.exception.TicketException;
import huce.fit.ezticket_backend.security.Permissions;
import huce.fit.ezticket_backend.service.TicketsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Ticket endpoints (SCRUM-29, class diagram: TicketsController).
 * Verify / check-in are [GĐ2] and ADMIN-only on Web Admin (C-06, C-13).
 */
@Tag(name = "Vé điện tử và soát vé")
@RestController
@RequestMapping("/api/tickets")
@RequiredArgsConstructor
public class TicketsController {

    private static final Set<String> SORT_FIELDS = Set.of(
            "id", "createdAt", "ticketCode", "holderName", "status", "checkedInAt");

    private final TicketsService ticketsService;

    /** [GĐ2] POST /api/tickets/verify — ADMIN only, read-only (BR-25). */
    @Operation(summary = "Kiểm tra nội dung QR",
            description = "ADMIN cần quyền ticket.verify. Dùng nội dung quét từ QR và ID suất diễn. Trạng thái vé được giữ nguyên.")
    @ApiStatus(errors = {400, 404, 409})
    @PostMapping(value = "/verify", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('ticket.verify')")
    public ResponseEntity<ApiResponse<VerifyTicketResponse>> verify(
            @Valid @RequestBody VerifyTicketRequest request) {
        VerifyTicketResponse data = ticketsService.verify(request.getQrContent(), request.getEventId(), request.getShowingId());
        return ResponseEntity.ok(ApiResponse.ok("HỢP LỆ", data));
    }

    /** [GĐ2] POST /api/tickets/{code}/check-in — ADMIN only (BR-25). */
    @Operation(summary = "Soát vé tại cổng",
            description = "ADMIN cần quyền ticket.checkin. Mã vé hợp lệ chuyển sang USED. Quét lại trả về ALREADY_USED.")
    @ApiStatus(errors = {400, 404, 409})
    @PostMapping(value = "/{code}/check-in", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('ticket.checkin')")
    public ResponseEntity<ApiResponse<CheckInResponse>> checkIn(
            @PathVariable String code,
            @Valid @RequestBody CheckInRequest request,
            Authentication authentication) {
        String gate = request.getGate();
        String staffEmail = authentication == null ? null : authentication.getName();
        CheckInResponse data = ticketsService.checkIn(code, request.getShowingId(), gate, staffEmail);
        return ResponseEntity.ok(ApiResponse.ok("HỢP LỆ", data));
    }

    /** GET /api/tickets/my — owner only (US-KH-06 AC-01, BR-17). */
    @Operation(summary = "Xem vé của tôi",
            description = "Cần quyền ticket.read.own. Lọc theo trạng thái vé hoặc thời gian diễn ra sự kiện. Ví dụ sort=id,desc. Dùng asc hoặc desc để chọn hướng.")
    @ApiStatus(errors = {400})
    @GetMapping("/my")
    @PreAuthorize("hasAuthority('ticket.read.own')")
    public ResponseEntity<ApiResponse<Page<TicketItemResponse>>> listMine(
            @RequestParam(required = false) TicketStatus status,
            @RequestParam(required = false) Boolean upcoming,
            @ParameterObject @PageableDefault(size = 10) Pageable pageable,
            Authentication authentication) {
        if (pageable.getSort().stream()
                .anyMatch(order -> order.isIgnoreCase() || !SORT_FIELDS.contains(order.getProperty()))) {
            throw new TicketException("INVALID_SORT", HttpStatus.BAD_REQUEST, "Tiêu chí sắp xếp vé không hợp lệ.");
        }
        Page<TicketItemResponse> data =
                ticketsService.listMine(authentication.getName(), status, upcoming, pageable);
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách vé thành công", data));
    }

    /** GET /api/tickets/{code} — owner or ADMIN (US-KH-06 AC-03, BR-17). */
    @Operation(summary = "Xem chi tiết vé",
            description = "Dùng trường code của vé. Chủ vé cần ticket.read.own, người xem vé khác cần ticket.read.all.")
    @ApiStatus(errors = {404})
    @GetMapping("/{code}")
    @PreAuthorize("hasAnyAuthority('ticket.read.own', 'ticket.read.all')")
    public ResponseEntity<ApiResponse<TicketDetailResponse>> getDetail(
            @PathVariable String code, Authentication authentication) {
        TicketDetailResponse data = ticketsService.getDetail(
                code, authentication.getName(), Permissions.has(authentication, "ticket.read.all"));
        return ResponseEntity.ok(ApiResponse.ok("Lấy chi tiết vé thành công", data));
    }

    /** GET /api/tickets/{code}/pdf — owner or ADMIN (US-KH-06 AC-02). */
    @Operation(summary = "Tải vé PDF",
            description = "Chủ vé cần ticket.read.own, người tải vé khác cần ticket.read.all.",
            responses = @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
                    description = "Tệp PDF đính kèm", content = @Content(mediaType = "application/pdf",
                    schema = @Schema(type = "string", format = "binary"))))
    @ApiStatus(errors = {404})
    @GetMapping("/{code}/pdf")
    @PreAuthorize("hasAnyAuthority('ticket.read.own', 'ticket.read.all')")
    public ResponseEntity<byte[]> downloadPdf(
            @PathVariable String code, Authentication authentication) {
        byte[] pdf = ticketsService.getPdfBytes(
                code, authentication.getName(), Permissions.has(authentication, "ticket.read.all"));
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition
                        .attachment()
                        .filename(code + ".pdf")
                        .build().toString())
                .body(pdf);
    }
}
