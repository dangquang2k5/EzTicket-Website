package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.booking.HoldTicketRequest;
import huce.fit.ezticket_backend.dto.booking.HoldTicketResponse;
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
@RequestMapping("/api/v1/bookings")
@RequiredArgsConstructor
public class BookingController {

    private final BookingService bookingService;

    /** POST /api/v1/bookings/hold — giữ vé 10 phút, trả orderId + holdKey. */
    @PostMapping("/hold")
    public ResponseEntity<ApiResponse<HoldTicketResponse>> hold(
            @Valid @RequestBody HoldTicketRequest request,
            Authentication authentication) {
        HoldTicketResponse data = bookingService.hold(authentication.getName(), request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Giữ chỗ thành công", data));
    }
}
