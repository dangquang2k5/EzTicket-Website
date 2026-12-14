package huce.fit.ezticket_backend.dto.auth;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.*;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuthResponse {
    @Schema(nullable = true, description = "JWT dùng cho Authorize, chỉ cấp khi đăng nhập hoặc làm mới token")
    private String accessToken;
    @Schema(nullable = true, example = "Bearer")
    private String tokenType;
    @Schema(nullable = true, description = "Thời hạn của access token, tính bằng giây")
    private Long expiresIn;
    @Schema(format = "email", example = "khach@example.test")
    private String email;
    @Schema(allowableValues = {"USER", "ADMIN"})
    private String role;
    // Profile fields - trả về khi đăng nhập để frontend cập nhật AuthContext
    @Schema(example = "Nguyễn Minh Anh")
    private String fullName;
    @Schema(nullable = true)
    private String phone;
    @Schema(nullable = true)
    private String address;
}
