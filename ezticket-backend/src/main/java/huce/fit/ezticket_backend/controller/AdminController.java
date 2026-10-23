package huce.fit.ezticket_backend.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Controller dành riêng cho các chức năng Quản trị viên (Admin).
 * Tất cả các endpoints bắt đầu bằng /api/admin/** đều được bảo vệ bởi Guard (hasRole("ADMIN"))
 * trong SecurityConfig. Tài khoản USER thông thường truy cập sẽ bị trả về mã lỗi 403 Forbidden.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    @GetMapping("/dashboard")
    public ResponseEntity<Map<String, Object>> getAdminDashboard(Authentication authentication) {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Truy cập thành công vào khu vực Quản trị viên!",
                "adminEmail", authentication != null ? authentication.getName() : "Unknown",
                "authorities", authentication != null ? authentication.getAuthorities() : "None"
        ));
    }

    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> getSystemStats() {
        return ResponseEntity.ok(Map.of(
                "totalEvents", 0,
                "totalTicketsSold", 0,
                "systemStatus", "OPERATIONAL"
        ));
    }
}
