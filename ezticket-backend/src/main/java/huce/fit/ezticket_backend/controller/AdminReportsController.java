package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.admin.AdminAttendeeResponse;
import huce.fit.ezticket_backend.dto.admin.AdminDashboardResponse;
import huce.fit.ezticket_backend.dto.admin.AdminPageResponse;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.service.admin.AdminAttendeeExcelService;
import huce.fit.ezticket_backend.service.admin.AdminReportService;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import java.io.IOException;
import java.time.LocalDate;
import org.springframework.security.access.prepost.PreAuthorize;
import io.swagger.v3.oas.annotations.Operation;
import huce.fit.ezticket_backend.config.ApiStatus;


@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminReportsController {
    private final AdminReportService reports;
    private final AdminAttendeeExcelService excel;

    @Operation(summary = "Báo cáo doanh thu và sức chứa")
    @ApiStatus(errors = {400, 404})
    @PreAuthorize("hasAuthority('dashboard.read') and hasAuthority('event.read.all') and hasAuthority('showing.read.all')")
    @GetMapping("/reports/dashboard")
    public ResponseEntity<ApiResponse<AdminDashboardResponse>> dashboard(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long eventId, @RequestParam(required = false) Long showingId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Thống kê doanh thu", reports.dashboard(from, to, eventId, showingId)));
    }

    @Operation(summary = "Danh sách khách tham dự")
    @ApiStatus(errors = {400, 404})
    @PreAuthorize("hasAuthority('ticket.read.all') and hasAuthority('order.read.all')")
    @GetMapping("/attendees")
    public ResponseEntity<ApiResponse<AdminPageResponse<AdminAttendeeResponse>>> attendees(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long eventId, @RequestParam(required = false) Long showingId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok("Danh sách khách tham dự",
                reports.attendees(from, to, eventId, showingId, page, size)));
    }

    @Operation(summary = "Xuất Excel khách tham dự")
    @ApiStatus(errors = {400, 404})
    @PreAuthorize("hasAuthority('ticket.read.all') and hasAuthority('order.read.all')")
    @GetMapping("/attendees/export")
    public void export(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long eventId, @RequestParam(required = false) Long showingId,
            HttpServletResponse response) throws IOException {
        var filter = reports.filter(from, to, eventId, showingId);
        response.setContentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION,
                ContentDisposition.attachment().filename("ezticket-attendees.xlsx").build().toString());
        response.setHeader("X-Content-Type-Options", "nosniff");
        // Write in the authorized request's thread. SXSSF still streams to the response,
        // without buffering the complete file or starting a second ASYNC authorization pass.
        excel.write(filter, response.getOutputStream());
    }
}
