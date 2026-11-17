package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.booking.*;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.service.booking.BookingService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Giữ chỗ tạm thời (API Spec 8.1, BR-01..BR-03).
 * Endpoint yêu cầu đăng nhập: SecurityConfig đã chặn mọi request chưa xác thực.
 */
@RestController
@RequestMapping({"/api/bookings", "/api/v1/bookings"})
@RequiredArgsConstructor
public class BookingController {
    private final BookingService bookings;

    @PostMapping("/hold")
    public ResponseEntity<ApiResponse<HoldTicketResponse>> hold(
            @Valid @RequestBody HoldTicketRequest request, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Giữ vé thành công", bookings.hold(authentication.getName(), request)));
    }
}
