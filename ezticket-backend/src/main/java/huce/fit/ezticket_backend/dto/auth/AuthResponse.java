package huce.fit.ezticket_backend.dto.auth;

import lombok.*;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuthResponse {
    private String accessToken;
    private String tokenType;
    private Long expiresIn;
    private String email;
    private String role;
    // Profile fields - trả về khi đăng nhập để frontend cập nhật AuthContext
    private String fullName;
    private String phone;
    private String address;
}
