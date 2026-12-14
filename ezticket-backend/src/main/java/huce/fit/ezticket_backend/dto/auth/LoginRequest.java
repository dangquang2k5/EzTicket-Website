package huce.fit.ezticket_backend.dto.auth;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class LoginRequest {
    @NotBlank(message = "Email không được để trống")
    @Schema(format = "email", example = "khach@example.test")
    private String email;

    @NotBlank(message = "Mật khẩu không được để trống")
    @Schema(format = "password", accessMode = Schema.AccessMode.WRITE_ONLY, example = "MatKhauThu-123")
    private String password;
}
