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
import java.util.Map;

/** Both admin route prefixes are protected by the existing ADMIN guard. */
@RestController
@RequestMapping({"/api/admin", "/api/v1/admin"})
@RequiredArgsConstructor
public class AdminController {
    private final AdminReportService reports;
    private final AdminAttendeeExcelService excel;

    @GetMapping("/dashboard")
    public ResponseEntity<ApiResponse<AdminDashboardResponse>> dashboard(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long eventId, @RequestParam(required = false) Long showingId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Thống kê doanh thu", reports.dashboard(from, to, eventId, showingId)));
    }

    @GetMapping("/attendees")
    public ResponseEntity<ApiResponse<AdminPageResponse<AdminAttendeeResponse>>> attendees(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long eventId, @RequestParam(required = false) Long showingId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok("Danh sách khách tham dự",
                reports.attendees(from, to, eventId, showingId, page, size)));
    }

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

    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> stats() {
        var dashboard = reports.dashboard(null, null, null, null);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of(
                "totalEvents", dashboard.eventOptions().size(), "totalTicketsSold", dashboard.summary().ticketsSold(),
                "totalRevenue", dashboard.summary().totalRevenue(), "systemStatus", "OPERATIONAL"));
    }
}
