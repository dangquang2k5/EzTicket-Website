package huce.fit.ezticket_backend.dto.auth;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ResetPasswordRequest {
    @NotBlank(message = "Mã xác thực đặt lại mật khẩu không được để trống")
    @Schema(description = "Mã nhận qua email", accessMode = Schema.AccessMode.WRITE_ONLY)
    private String token;

    @NotBlank(message = "Mật khẩu mới không được để trống")
    @Size(min = 8, max = 72, message = "Mật khẩu mới phải từ 8 đến 72 ký tự")
    @Schema(format = "password", accessMode = Schema.AccessMode.WRITE_ONLY)
    private String newPassword;
}
