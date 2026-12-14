package huce.fit.ezticket_backend.exception;

import huce.fit.ezticket_backend.dto.common.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.util.HashMap;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Envelope error mapper (Context Pack 7.1).
 * Shared validation, HTTP routing/parameter and domain errors for all API controllers.
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    // Swagger requests the success media type (text/plain or application/pdf) even when an API fails.
    // Explicit JSON keeps the real error status and envelope available to clients.
    private static ResponseEntity.BodyBuilder jsonError(HttpStatus status) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON);
    }

    @ExceptionHandler(PaymentException.class)
    public ResponseEntity<ApiResponse<?>> handlePayment(PaymentException ex, HttpServletRequest request) {
        return jsonError(ex.getHttpStatus())
                .body(ApiResponse.fail(ex.getMessage(), ex.getErrorCode(), Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(PessimisticLockingFailureException.class)
    public ResponseEntity<ApiResponse<?>> handleInventoryBusy(RuntimeException ex, HttpServletRequest request) {
        return handleBooking(BookingException.busy(), request);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiResponse<?>> handleMalformedJson(RuntimeException ex, HttpServletRequest request) {
        return jsonError(HttpStatus.BAD_REQUEST)
                .body(ApiResponse.fail("Dữ liệu JSON không hợp lệ", "VALIDATION_ERROR", Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(AuthException.class)
    public ResponseEntity<ApiResponse<?>> handleAuth(AuthException ex, HttpServletRequest request) {
        return jsonError(ex.getHttpStatus())
                .body(ApiResponse.fail(ex.getMessage(), ex.getErrorCode(), Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(TicketException.class)
    public ResponseEntity<ApiResponse<?>> handleTicket(TicketException ex, HttpServletRequest request) {
        Map<String, String> errors = Map.of("reason", ex.getErrorCode());
        return jsonError(ex.getHttpStatus())
                .body(ApiResponse.fail(ex.getMessage(), ex.getErrorCode(), errors, request.getRequestURI()));
    }

    /** SCRUM-35: loi nghiep vu giu cho / thanh toan / huy don. */
    @ExceptionHandler(BookingException.class)
    public ResponseEntity<ApiResponse<?>> handleBooking(BookingException ex, HttpServletRequest request) {
        Map<String, String> errors = Map.of("reason", ex.getErrorCode());
        return jsonError(ex.getHttpStatus())
                .body(ApiResponse.fail(ex.getMessage(), ex.getErrorCode(), errors, request.getRequestURI()));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiResponse<?>> handleDenied(AccessDeniedException ex, HttpServletRequest request) {
        return jsonError(HttpStatus.FORBIDDEN)
                .body(ApiResponse.fail("Bạn không có quyền thực hiện thao tác này.", "FORBIDDEN",
                        Map.of("reason", "FORBIDDEN"), request.getRequestURI()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiResponse<?>> handleValidation(MethodArgumentNotValidException ex,
                                                           HttpServletRequest request) {
        Map<String, String> errors = new HashMap<>();
        ex.getBindingResult().getFieldErrors()
                .forEach(fe -> errors.put(fe.getField(), fe.getDefaultMessage()));
        return jsonError(HttpStatus.BAD_REQUEST)
                .body(ApiResponse.fail("Dữ liệu không hợp lệ", "VALIDATION_ERROR", errors, request.getRequestURI()));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ApiResponse<?>> handleNoResource(NoResourceFoundException ex, HttpServletRequest request) {
        return jsonError(HttpStatus.NOT_FOUND)
                .body(ApiResponse.fail("Không tìm thấy đường dẫn tài nguyên yêu cầu.", "RESOURCE_NOT_FOUND",
                        Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiResponse<?>> handleMethodNotSupported(HttpRequestMethodNotSupportedException ex,
                                                                   HttpServletRequest request) {
        return jsonError(HttpStatus.METHOD_NOT_ALLOWED)
                .body(ApiResponse.fail("Phương thức HTTP không được hỗ trợ.", "METHOD_NOT_ALLOWED",
                        Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(HttpMediaTypeNotAcceptableException.class)
    public ResponseEntity<Void> handleNotAcceptable() {
        // No response format matched Accept, including our usual JSON error envelope.
        return ResponseEntity.status(HttpStatus.NOT_ACCEPTABLE).build();
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ApiResponse<?>> handleUnsupportedMediaType(HttpMediaTypeNotSupportedException ex,
                                                                      HttpServletRequest request) {
        return jsonError(HttpStatus.UNSUPPORTED_MEDIA_TYPE).headers(ex.getHeaders())
                .body(ApiResponse.fail("Kiểu nội dung yêu cầu không được hỗ trợ.", "UNSUPPORTED_MEDIA_TYPE",
                        Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    public ResponseEntity<ApiResponse<?>> handleMissingPart(MissingServletRequestPartException ex,
                                                             HttpServletRequest request) {
        return jsonError(HttpStatus.BAD_REQUEST)
                .body(ApiResponse.fail("Thiếu dữ liệu tải lên.", "VALIDATION_ERROR",
                        Map.of(ex.getRequestPartName(), "Trường này là bắt buộc."), request.getRequestURI()));
    }

    @ExceptionHandler({MethodArgumentTypeMismatchException.class, MissingServletRequestParameterException.class})
    public ResponseEntity<ApiResponse<?>> handleBadRequestParameters(Exception ex, HttpServletRequest request) {
        return jsonError(HttpStatus.BAD_REQUEST)
                .body(ApiResponse.fail("Tham số truy vấn hoặc đường dẫn không hợp lệ.", "BAD_REQUEST",
                        Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiResponse<?>> handleMaxUploadSize(MaxUploadSizeExceededException ex,
                                                              HttpServletRequest request) {
        return jsonError(HttpStatus.BAD_REQUEST)
                .body(ApiResponse.fail("Kích thước tệp tải lên vượt quá giới hạn 10MB.", "FILE_TOO_LARGE",
                        Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiResponse<?>> handleDataIntegrity(DataIntegrityViolationException ex,
                                                              HttpServletRequest request) {
        log.warn("Data integrity violation at {} {}: {}", request.getMethod(), request.getRequestURI(), ex.getMessage());
        return jsonError(HttpStatus.CONFLICT)
                .body(ApiResponse.fail("Dữ liệu vi phạm ràng buộc toàn vẹn hoặc đã tồn tại.", "DATA_INTEGRITY_VIOLATION",
                        Map.of(), request.getRequestURI()));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<?>> handleGeneric(Exception ex, HttpServletRequest request) {
        log.error("Unhandled exception at {} {}", request.getMethod(), request.getRequestURI(), ex);
        return jsonError(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ApiResponse.fail("Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.",
                        "INTERNAL_SERVER_ERROR", Map.of(), request.getRequestURI()));
    }
}
