package huce.fit.ezticket_backend.service;

import huce.fit.ezticket_backend.dto.auth.AuthResponse;
import huce.fit.ezticket_backend.dto.auth.ForgotPasswordRequest;
import huce.fit.ezticket_backend.dto.auth.LoginRequest;
import huce.fit.ezticket_backend.dto.auth.RegisterRequest;
import huce.fit.ezticket_backend.dto.auth.ResetPasswordRequest;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.UserRole;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.security.JwtUtils;
import io.jsonwebtoken.JwtException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Locale;
import java.util.concurrent.Executor;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtils jwtUtils;
    private final JavaMailSender mailSender;

    @Autowired(required = false)
    @Qualifier("ticketTaskExecutor")
    private Executor mailExecutor;

    @Value("${app.mail.from:no-reply@ezticket.vn}")
    private String mailFrom;

    @Value("${app.mail.enabled:true}")
    private boolean mailEnabled = true;

    @Value("${app.frontend-url:http://localhost:3000}")
    private String frontendUrl;

    @Value("${app.cookie.secure:false}")
    private boolean cookieSecure;

    @Value("${jwt.refresh-token-expiration:604800000}")
    private long refreshTokenExpirationMs = 604800000L;

    // Tiêu chuẩn 1: Đăng ký & mã hóa bcrypt
    @Transactional
    public void register(RegisterRequest request) {
        String normalizedEmail = normalizeEmail(request.getEmail());
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new AuthException(HttpStatus.CONFLICT, "EMAIL_EXISTS", "Email đã được sử dụng");
        }

        String normalizedPhone = (request.getPhone() != null && !request.getPhone().isBlank())
                ? request.getPhone().trim()
                : null;
        String normalizedAddress = (request.getAddress() != null && !request.getAddress().isBlank())
                ? request.getAddress().trim()
                : null;

        User user = User.builder()
                .fullName(request.getFullName() != null ? request.getFullName().trim() : "")
                .email(normalizedEmail)
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .phone(normalizedPhone)
                .address(normalizedAddress)
                .role(UserRole.USER)
                .status(UserStatus.ACTIVE)
                .build();

        userRepository.save(user);
    }

    // Tiêu chuẩn 2: Đăng nhập cấp Access Token và lưu Refresh Token trong HttpOnly Cookie
    @Transactional(readOnly = true)
    public ResponseEntity<AuthResponse> login(LoginRequest request) {
        String normalizedEmail = normalizeEmail(request.getEmail());
        User user = userRepository.findByEmail(normalizedEmail)
                .or(() -> request.getEmail() != null ? userRepository.findByEmail(request.getEmail().trim()) : java.util.Optional.empty())
                .orElseThrow(() -> new AuthException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không chính xác"));

        if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            throw new AuthException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không chính xác");
        }

        if (user.getStatus() == UserStatus.LOCKED) {
            throw new AuthException(HttpStatus.FORBIDDEN, "ACCOUNT_LOCKED", "Tài khoản của bạn đã bị khóa");
        }

        String role = requireRole(user);
        String accessToken = jwtUtils.generateAccessToken(user.getEmail(), role);
        String refreshToken = jwtUtils.generateRefreshToken(user.getEmail(), user.getPasswordHash());

        ResponseCookie cookie = ResponseCookie.from("refreshToken", refreshToken)
                .httpOnly(true)
                .secure(cookieSecure)
                .path("/api/auth/refresh")
                .maxAge(Duration.ofMillis(Math.max(60_000L, refreshTokenExpirationMs)))
                .sameSite("Strict")
                .build();

        AuthResponse body = AuthResponse.builder()
                .accessToken(accessToken)
                .tokenType("Bearer")
                .expiresIn(jwtUtils.getAccessTokenExpiration() / 1000)
                .email(user.getEmail())
                .role(role)
                .fullName(user.getFullName())
                .phone(user.getPhone())
                .address(user.getAddress())
                .build();

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(body);
    }

    private String requireRole(User user) {
        if (user.getRole() == null) {
            throw new AuthException(HttpStatus.FORBIDDEN, "ROLE_REQUIRED", "Tài khoản chưa được gán vai trò");
        }
        return user.getRole().name();
    }

    // Tiêu chuẩn 3: Endpoint /api/auth/refresh cấp Access Token mới (kiểm tra cả vân tay mật khẩu pwd_fp)
    @Transactional(readOnly = true)
    public ResponseEntity<AuthResponse> refreshToken(String refreshToken) {
        if (refreshToken == null || !jwtUtils.isTokenType(refreshToken, "refresh")) {
            throw new AuthException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN", "Refresh Token không hợp lệ hoặc đã hết hạn");
        }

        String email = jwtUtils.getEmailFromToken(refreshToken);
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new AuthException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN", "Người dùng không tồn tại"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new AuthException(HttpStatus.FORBIDDEN, "ACCOUNT_LOCKED", "Tài khoản của bạn đã bị khóa");
        }

        if (!jwtUtils.verifyRefreshToken(refreshToken, user.getPasswordHash())) {
            throw new AuthException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN",
                    "Phiên đăng nhập đã hết hiệu lực do mật khẩu thay đổi. Vui lòng đăng nhập lại.");
        }

        String role = requireRole(user);
        String newAccessToken = jwtUtils.generateAccessToken(user.getEmail(), role);

        AuthResponse body = AuthResponse.builder()
                .accessToken(newAccessToken)
                .tokenType("Bearer")
                .expiresIn(jwtUtils.getAccessTokenExpiration() / 1000)
                .email(user.getEmail())
                .role(role)
                .fullName(user.getFullName())
                .phone(user.getPhone())
                .address(user.getAddress())
                .build();

        return ResponseEntity.ok(body);
    }

    // Đăng xuất: thu hồi HttpOnly Refresh Token cookie
    public ResponseEntity<Void> logout() {
        ResponseCookie expiredCookie = ResponseCookie.from("refreshToken", "")
                .httpOnly(true)
                .secure(cookieSecure)
                .path("/api/auth/refresh")
                .maxAge(Duration.ZERO)
                .sameSite("Strict")
                .build();

        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, expiredCookie.toString())
                .build();
    }

    // Quên mật khẩu: phát hành Reset Token 15 phút dùng 1 lần và gửi bất đồng bộ qua Email để chống dò tài khoản
    public void forgotPassword(ForgotPasswordRequest req) {
        if (!mailEnabled) {
            log.info("Password reset email skipped because email delivery is disabled");
            return;
        }
        String normalizedEmail = normalizeEmail(req.getEmail());
        User user = userRepository.findByEmail(normalizedEmail)
                .or(() -> req.getEmail() != null ? userRepository.findByEmail(req.getEmail().trim()) : java.util.Optional.empty())
                .orElse(null);
        if (user == null || user.getStatus() != UserStatus.ACTIVE) {
            return;
        }

        String resetToken = jwtUtils.generatePasswordResetToken(user.getEmail(), user.getPasswordHash());
        String base = (frontendUrl != null ? frontendUrl : "http://localhost:3000").replaceAll("/+$", "");
        String resetLink = base + "/reset-password?token=" + URLEncoder.encode(resetToken, StandardCharsets.UTF_8);

        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(mailFrom);
        msg.setTo(user.getEmail());
        msg.setSubject("[EzTicket] Yêu cầu đặt lại mật khẩu tài khoản");
        msg.setText("Xin chào " + user.getFullName() + ",\n\n"
                + "Hệ thống EzTicket nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.\n"
                + "Vui lòng nhấn vào liên kết dưới đây để tạo mật khẩu mới (hiệu lực trong 15 phút và chỉ dùng 1 lần):\n\n"
                + resetLink + "\n\n"
                + "Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này.\n"
                + "Trân trọng,\nĐội ngũ EzTicket");

        Runnable sendTask = () -> {
            try {
                mailSender.send(msg);
            } catch (MailException ex) {
                log.warn("Khong gui duoc email dat lai mat khau: {}", ex.getMessage());
            }
        };
        if (mailExecutor != null) {
            mailExecutor.execute(sendTask);
        } else {
            sendTask.run();
        }
    }

    private static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    // Đặt lại mật khẩu từ Reset Token hợp lệ (dùng 1 lần duy nhất)
    @Transactional
    public void resetPassword(ResetPasswordRequest req) {
        String email;
        try {
            email = jwtUtils.getEmailFromToken(req.getToken());
        } catch (JwtException | IllegalArgumentException ex) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_RESET_TOKEN",
                    "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
        }

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new AuthException(HttpStatus.BAD_REQUEST, "INVALID_RESET_TOKEN",
                        "Liên kết đặt lại mật khẩu không hợp lệ."));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new AuthException(HttpStatus.FORBIDDEN, "ACCOUNT_LOCKED", "Tài khoản của bạn hiện đang bị khóa.");
        }

        if (!jwtUtils.verifyPasswordResetToken(req.getToken(), user.getPasswordHash())) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_RESET_TOKEN",
                    "Liên kết đặt lại mật khẩu không hợp lệ, đã hết hạn hoặc đã được sử dụng.");
        }

        user.setPasswordHash(passwordEncoder.encode(req.getNewPassword()));
        userRepository.save(user);
    }
}
