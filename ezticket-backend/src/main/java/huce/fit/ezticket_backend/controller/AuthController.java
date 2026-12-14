package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.config.ApiStatus;
import huce.fit.ezticket_backend.dto.auth.AuthResponse;
import huce.fit.ezticket_backend.dto.auth.ForgotPasswordRequest;
import huce.fit.ezticket_backend.dto.auth.LoginRequest;
import huce.fit.ezticket_backend.dto.auth.RegisterRequest;
import huce.fit.ezticket_backend.dto.auth.ResetPasswordRequest;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Xác thực")
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @Operation(summary = "Đăng ký tài khoản",
            description = "Tạo tài khoản USER. Email đã được sử dụng sẽ trả về EMAIL_EXISTS.",
            responses = @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "201",
                    description = "Đăng ký thành công", content = @Content(mediaType = "text/plain",
                    schema = @Schema(type = "string"))))
    @ApiStatus(errors = {400, 409})
    @PostMapping(value = "/register", produces = MediaType.TEXT_PLAIN_VALUE)
    public ResponseEntity<String> register(@Valid @RequestBody RegisterRequest req) {
        authService.register(req);
        return ResponseEntity.status(HttpStatus.CREATED).body("Đăng ký tài khoản thành công");
    }

    @Operation(summary = "Đăng nhập",
            description = "Sao chép accessToken trong kết quả rồi chọn Authorize. Trình duyệt tự nhận cookie refreshToken dạng HttpOnly.")
    @ApiStatus(errors = {400, 401, 403})
    @PostMapping(value = "/login", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest req) {
        return authService.login(req);
    }

    @Operation(summary = "Cấp lại access token",
            description = "Dùng cookie refreshToken mà trình duyệt nhận khi đăng nhập trên cùng máy chủ.")
    @ApiStatus(errors = {401, 403})
    @PostMapping(value = "/refresh", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AuthResponse> refreshToken(
            @Parameter(description = "Để trống khi dùng Swagger UI. Trình duyệt tự gửi cookie HttpOnly sau khi đăng nhập.")
            @CookieValue(name = "refreshToken", required = false) String token) {
        return authService.refreshToken(token);
    }

    @Operation(summary = "Đăng xuất",
            description = "Xóa cookie refreshToken. Chọn Logout trong Authorize để xóa JWT đang dùng trong Swagger UI.")
    @ApiStatus(success = 204)
    @PostMapping("/logout")
    public ResponseEntity<Void> logout() {
        return authService.logout();
    }

    @Operation(summary = "Yêu cầu đặt lại mật khẩu",
            description = "Gửi liên kết qua email nếu tài khoản đủ điều kiện. Nội dung phản hồi giống nhau cho mọi email hợp lệ.")
    @ApiStatus(errors = {400})
    @PostMapping(value = "/forgot-password", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ApiResponse<Void>> forgotPassword(@Valid @RequestBody ForgotPasswordRequest req) {
        authService.forgotPassword(req);
        return ResponseEntity.ok(ApiResponse.ok("Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi.", null));
    }

    @Operation(summary = "Đặt mật khẩu mới",
            description = "Dùng mã đặt lại mật khẩu từ email. Mã hết hạn hoặc không hợp lệ trả về INVALID_RESET_TOKEN.")
    @ApiStatus(errors = {400, 403})
    @PostMapping(value = "/reset-password", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ApiResponse<Void>> resetPassword(@Valid @RequestBody ResetPasswordRequest req) {
        authService.resetPassword(req);
        return ResponseEntity.ok(ApiResponse.ok("Đặt lại mật khẩu thành công.", null));
    }
}
