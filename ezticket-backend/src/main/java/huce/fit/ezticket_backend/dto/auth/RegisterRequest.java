package huce.fit.ezticket_backend.dto.auth;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class RegisterRequest {
    @NotBlank(message = "Họ và tên không được để trống")
    @Size(max = 100, message = "Họ và tên tối đa 100 ký tự")
    @Schema(example = "Nguyễn Minh Anh")
    private String fullName;

    @NotBlank(message = "Email không được để trống")
    @Email(message = "Email không đúng định dạng")
    @Size(max = 255, message = "Email tối đa 255 ký tự")
    @Schema(format = "email", example = "khach@example.test")
    private String email;

    @NotBlank(message = "Mật khẩu không được để trống")
    @Size(min = 8, max = 72, message = "Mật khẩu phải từ 8 đến 72 ký tự")
    @Schema(format = "password", accessMode = Schema.AccessMode.WRITE_ONLY, example = "MatKhauThu-123")
    private String password;

    @Size(max = 20, message = "Số điện thoại tối đa 20 ký tự")
    @Schema(example = "0900000000")
    private String phone;

    @Size(max = 255, message = "Địa chỉ tối đa 255 ký tự")
    @Schema(example = "Hà Nội")
    private String address;
}
