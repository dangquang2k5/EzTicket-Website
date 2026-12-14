package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.config.ApiStatus;
import huce.fit.ezticket_backend.dto.auth.AuthResponse;
import huce.fit.ezticket_backend.dto.auth.ChangePasswordRequest;
import huce.fit.ezticket_backend.dto.auth.UpdateProfileRequest;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.user.UserDto;
import huce.fit.ezticket_backend.service.UsersService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.media.SchemaProperty;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Tài khoản và quản trị")
@RestController
@RequestMapping(produces = MediaType.APPLICATION_JSON_VALUE)
@RequiredArgsConstructor
public class UsersController {

    private final UsersService usersService;

    @Operation(summary = "Xem hồ sơ của tôi",
            description = "Cần quyền profile.read. Có thể dùng cả /api/users/me và /api/auth/me.")
    @ApiStatus(errors = {404})
    @GetMapping({"/api/users/me", "/api/auth/me"})
    @PreAuthorize("hasAuthority('profile.read')")
    public ResponseEntity<AuthResponse> getMe(Authentication authentication) {
        return ResponseEntity.ok(usersService.getCurrentUser(authentication.getName()));
    }

    @Operation(summary = "Cập nhật hồ sơ của tôi",
            description = "Cần quyền profile.update.")
    @ApiStatus(errors = {400, 404})
    @PutMapping({"/api/users/profile", "/api/auth/profile"})
    @PreAuthorize("hasAuthority('profile.update')")
    public ResponseEntity<AuthResponse> updateProfile(
            @Valid @RequestBody UpdateProfileRequest req,
            Authentication authentication) {
        return ResponseEntity.ok(usersService.updateProfile(authentication.getName(), req));
    }

    @Operation(summary = "Đổi mật khẩu",
            description = "Cần quyền profile.password và mật khẩu hiện tại.",
            responses = @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
                    description = "Đổi mật khẩu thành công", content = @Content(mediaType = "text/plain",
                    schema = @Schema(type = "string"))))
    @ApiStatus(errors = {400, 404})
    @PutMapping(value = {"/api/users/change-password", "/api/auth/change-password"}, produces = MediaType.TEXT_PLAIN_VALUE)
    @PreAuthorize("hasAuthority('profile.password')")
    public ResponseEntity<String> changePassword(
            @Valid @RequestBody ChangePasswordRequest req,
            Authentication authentication) {
        usersService.changePassword(authentication.getName(), req);
        return ResponseEntity.ok("Đổi mật khẩu thành công");
    }

    @Operation(summary = "Liệt kê người dùng",
            description = "ADMIN cần quyền user.read.")
    @GetMapping("/api/admin/users")
    @PreAuthorize("hasAuthority('user.read')")
    public ResponseEntity<ApiResponse<List<UserDto>>> listUsers() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách người dùng thành công", usersService.listUsers()));
    }

    @Operation(summary = "Khóa hoặc mở khóa tài khoản",
            description = "ADMIN cần quyền user.status.update. Không thể thay đổi trạng thái của chính mình.",
            responses = @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
                    description = "Trạng thái sau khi cập nhật",
                    content = @Content(mediaType = "application/json", schema = @Schema(implementation = ApiResponse.class),
                            examples = @ExampleObject(value = """
                                {"success":true,"message":"Cập nhật trạng thái tài khoản thành công",
                                 "data":{"id":7,"email":"khach@example.test","status":"LOCKED"},"timestamp":"2026-08-01T09:00:00"}
                                """))),
            requestBody = @io.swagger.v3.oas.annotations.parameters.RequestBody(required = true,
                    content = @Content(mediaType = "application/json",
                            schema = @Schema(type = "object", requiredProperties = "status"),
                            schemaProperties = @SchemaProperty(name = "status",
                                    schema = @Schema(type = "string", allowableValues = {"ACTIVE", "LOCKED"})))))
    @ApiStatus(errors = {400, 404})
    @PutMapping("/api/admin/users/{id}/status")
    @PreAuthorize("hasAuthority('user.status.update')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateStatus(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body,
            Authentication authentication) {
        String rawStatus = body != null ? body.get("status") : null;
        String actorEmail = authentication != null ? authentication.getName() : null;
        return ResponseEntity.ok(ApiResponse.ok(
                "Cập nhật trạng thái tài khoản thành công",
                usersService.updateStatusFromRaw(id, rawStatus, actorEmail)
        ));
    }

    @Operation(summary = "Xem bảng điều khiển quản trị",
            description = "ADMIN cần quyền dashboard.read. Khách nhận 401, tài khoản USER nhận 403.",
            responses = @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
                    description = "Thông tin quản trị viên và quyền đang có",
                    content = @Content(mediaType = "application/json", schema = @Schema(type = "object"),
                            examples = @ExampleObject(value = """
                                {"status":"SUCCESS","message":"Truy cập thành công vào khu vực Quản trị viên!",
                                 "adminEmail":"admin@example.test","authorities":[{"authority":"ROLE_ADMIN"},{"authority":"dashboard.read"}]}
                                """))))
    @GetMapping("/api/admin/dashboard")
    @PreAuthorize("hasAuthority('dashboard.read')")
    public ResponseEntity<Map<String, Object>> getAdminDashboard(Authentication authentication) {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Truy cập thành công vào khu vực Quản trị viên!",
                "adminEmail", authentication != null ? authentication.getName() : "Unknown",
                "authorities", authentication != null ? authentication.getAuthorities() : "None"
        ));
    }

    @Operation(summary = "Xem thống kê hệ thống",
            description = "ADMIN cần quyền stats.read.",
            responses = @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
                    description = "Số lượng bản ghi và tình trạng hệ thống",
                    content = @Content(mediaType = "application/json", schema = @Schema(type = "object"),
                            examples = @ExampleObject(value = """
                                {"totalCategories":6,"totalUsers":12,"totalOrders":9,"totalEvents":5,"systemStatus":"OPERATIONAL"}
                                """))))
    @GetMapping("/api/admin/stats")
    @PreAuthorize("hasAuthority('stats.read')")
    public ResponseEntity<Map<String, Object>> getSystemStats() {
        return ResponseEntity.ok(usersService.getSystemStats());
    }

    @Operation(summary = "Xem cấu hình vận hành",
            description = "ADMIN cần quyền settings.read.",
            responses = @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200",
                    description = "Cấu hình và tình trạng hệ thống",
                    content = @Content(mediaType = "application/json", schema = @Schema(implementation = ApiResponse.class),
                            examples = @ExampleObject(value = """
                                {"success":true,"message":"Lấy cấu hình hệ thống thành công","timestamp":"2026-08-01T09:00:00",
                                 "data":{"holdTtlSeconds":600,"countdownMinutes":10,"timezone":"Asia/Ho_Chi_Minh (UTC+07:00)",
                                   "qrAlgorithm":"HMAC-SHA256","cloudinaryConfigured":false,
                                   "activePaymentGateways":["VietQR Ngân hàng","Xác nhận vé miễn phí (0₫)"],
                                   "totalCategories":6,"totalUsers":12,"totalOrders":9,"totalEvents":5,"systemStatus":"OPERATIONAL"}}
                                """))))
    @GetMapping("/api/admin/settings")
    @PreAuthorize("hasAuthority('settings.read')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getPortalSettings() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy cấu hình hệ thống thành công", usersService.getPortalSettings()));
    }
}
