package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.auth.AuthResponse;
import huce.fit.ezticket_backend.dto.auth.ChangePasswordRequest;
import huce.fit.ezticket_backend.dto.auth.UpdateProfileRequest;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.user.UserDto;
import huce.fit.ezticket_backend.service.UsersService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class UsersController {

    private final UsersService usersService;

    @GetMapping({"/api/users/me", "/api/auth/me"})
    @PreAuthorize("hasAuthority('profile.read')")
    public ResponseEntity<AuthResponse> getMe(Authentication authentication) {
        return ResponseEntity.ok(usersService.getCurrentUser(authentication.getName()));
    }

    @PutMapping({"/api/users/profile", "/api/auth/profile"})
    @PreAuthorize("hasAuthority('profile.update')")
    public ResponseEntity<AuthResponse> updateProfile(
            @Valid @RequestBody UpdateProfileRequest req,
            Authentication authentication) {
        return ResponseEntity.ok(usersService.updateProfile(authentication.getName(), req));
    }

    @PutMapping({"/api/users/change-password", "/api/auth/change-password"})
    @PreAuthorize("hasAuthority('profile.password')")
    public ResponseEntity<String> changePassword(
            @Valid @RequestBody ChangePasswordRequest req,
            Authentication authentication) {
        usersService.changePassword(authentication.getName(), req);
        return ResponseEntity.ok("Đổi mật khẩu thành công");
    }

    @GetMapping("/api/admin/users")
    @PreAuthorize("hasAuthority('user.read')")
    public ResponseEntity<ApiResponse<List<UserDto>>> listUsers() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách người dùng thành công", usersService.listUsers()));
    }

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

    @GetMapping("/api/admin/stats")
    @PreAuthorize("hasAuthority('stats.read')")
    public ResponseEntity<Map<String, Object>> getSystemStats() {
        return ResponseEntity.ok(usersService.getSystemStats());
    }

    @GetMapping("/api/admin/settings")
    @PreAuthorize("hasAuthority('settings.read')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getPortalSettings() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy cấu hình hệ thống thành công", usersService.getPortalSettings()));
    }
}
