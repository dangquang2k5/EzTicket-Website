package huce.fit.ezticket_backend.exception;

import huce.fit.ezticket_backend.controller.BookingController;
import huce.fit.ezticket_backend.controller.OrderController;
import huce.fit.ezticket_backend.controller.TicketsController;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.HashMap;
import java.util.Map;

/**
 * Envelope error mapper (Context Pack 7.1).
 * Shared validation and domain errors for all API controllers.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(PaymentException.class)
    public ResponseEntity<ApiResponse<?>> handlePayment(PaymentException ex, HttpServletRequest request) {
        return ResponseEntity.status(ex.getHttpStatus())
                .body(ApiResponse.fail(ex.getMessage(), ex.getErrorCode(), Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(org.springframework.dao.PessimisticLockingFailureException.class)
    public ResponseEntity<ApiResponse<?>> handleInventoryBusy(RuntimeException ex, HttpServletRequest request) {
        return handleBooking(BookingException.busy(), request);
    }

    @ExceptionHandler(org.springframework.http.converter.HttpMessageNotReadableException.class)
    public ResponseEntity<ApiResponse<?>> handleMalformedJson(RuntimeException ex, HttpServletRequest request) {
        return ResponseEntity.badRequest().body(ApiResponse.fail("Dữ liệu JSON không hợp lệ", "VALIDATION_ERROR", Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(AuthException.class)
    public ResponseEntity<ApiResponse<?>> handleAuth(AuthException ex, HttpServletRequest request) {
        return ResponseEntity.status(ex.getHttpStatus())
                .body(ApiResponse.fail(ex.getMessage(), ex.getErrorCode(), Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(TicketException.class)
    public ResponseEntity<ApiResponse<?>> handleTicket(TicketException ex, HttpServletRequest request) {
        Map<String, String> errors = Map.of("reason", ex.getErrorCode());
        return ResponseEntity.status(ex.getHttpStatus())
                .body(ApiResponse.fail(ex.getMessage(), ex.getErrorCode(), errors, request.getRequestURI()));
    }

    /** SCRUM-35: loi nghiep vu giu cho / thanh toan / huy don. */
    @ExceptionHandler(BookingException.class)
    public ResponseEntity<ApiResponse<?>> handleBooking(BookingException ex, HttpServletRequest request) {
        Map<String, String> errors = Map.of("reason", ex.getErrorCode());
        return ResponseEntity.status(ex.getHttpStatus())
                .body(ApiResponse.fail(ex.getMessage(), ex.getErrorCode(), errors, request.getRequestURI()));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiResponse<?>> handleDenied(AccessDeniedException ex, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(ApiResponse.fail("Bạn không có quyền truy cập Admin Portal.", "FORBIDDEN",
                        Map.of("reason", "FORBIDDEN"), request.getRequestURI()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse<?>> handleValidation(MethodArgumentNotValidException ex,
                                                           HttpServletRequest request) {
        Map<String, String> errors = new HashMap<>();
        ex.getBindingResult().getFieldErrors()
                .forEach(fe -> errors.put(fe.getField(), fe.getDefaultMessage()));
        return ResponseEntity.badRequest()
                .body(ApiResponse.fail("Dữ liệu không hợp lệ", "VALIDATION_ERROR", errors, request.getRequestURI()));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<?>> handleGeneric(Exception ex, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ApiResponse.fail("Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.",
                        "INTERNAL_SERVER_ERROR", Map.of(), request.getRequestURI()));
    }
}
