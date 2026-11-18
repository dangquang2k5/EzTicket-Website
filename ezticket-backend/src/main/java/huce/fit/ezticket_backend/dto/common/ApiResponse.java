package huce.fit.ezticket_backend.dto.common;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Map;

/**
 * Standard API envelope (Context Pack 7.1).
 * [GĐ2] endpoints created by SUBAGENT-29 (SCRUM-29) use this envelope.
 * Existing controllers (e.g. AuthController) are intentionally NOT migrated.
 */
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ApiResponse<T> {

    private boolean success;
    private String message;
    private T data;
    private String errorCode;
    private Map<String, String> errors;
    private LocalDateTime timestamp;
    private String path;

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    public static <T> ApiResponse<T> ok(String message, T data) {
        return ApiResponse.<T>builder()
                .success(true)
                .message(message)
                .data(data)
                .timestamp(LocalDateTime.now(VN_ZONE))
                .build();
    }

    public static <T> ApiResponse<T> fail(String message, String errorCode,
                                          Map<String, String> errors, String path) {
        return ApiResponse.<T>builder()
                .success(false)
                .message(message)
                .errorCode(errorCode)
                .errors(errors)
                .timestamp(LocalDateTime.now(VN_ZONE))
                .path(path)
                .build();
    }
}
