package huce.fit.ezticket_backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.controller.AuthController;
import huce.fit.ezticket_backend.dto.auth.ForgotPasswordRequest;
import huce.fit.ezticket_backend.dto.auth.LoginRequest;
import huce.fit.ezticket_backend.dto.auth.RegisterRequest;
import huce.fit.ezticket_backend.dto.auth.ResetPasswordRequest;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.UserRole;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.exception.GlobalExceptionHandler;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.security.JwtUtils;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AuthServiceAndControllerTest {

    @Mock UserRepository userRepository;
    @Mock JavaMailSender mailSender;

    private final ObjectMapper mapper = new ObjectMapper();
    private PasswordEncoder passwordEncoder;
    private JwtUtils jwtUtils;
    private AuthService authService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        jwtUtils = new JwtUtils();
        String base64Secret = Base64.getEncoder()
                .encodeToString("0123456789abcdef0123456789abcdef0123456789abcdef".getBytes(StandardCharsets.UTF_8));
        ReflectionTestUtils.setField(jwtUtils, "jwtSecret", base64Secret);
        ReflectionTestUtils.setField(jwtUtils, "accessTokenExpiration", 900000L);
        ReflectionTestUtils.setField(jwtUtils, "refreshTokenExpiration", 604800000L);

        authService = new AuthService(userRepository, passwordEncoder, jwtUtils, mailSender);
        ReflectionTestUtils.setField(authService, "mailFrom", "no-reply@ezticket.vn");
        ReflectionTestUtils.setField(authService, "frontendUrl", "http://localhost:3000/");
        ReflectionTestUtils.setField(authService, "cookieSecure", false);
        ReflectionTestUtils.setField(authService, "refreshTokenExpirationMs", 604800000L);

        mockMvc = MockMvcBuilders.standaloneSetup(new AuthController(authService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void register_validRequest_persistsNormalizedActiveUser() throws Exception {
        RegisterRequest req = new RegisterRequest();
        req.setFullName("  Nguyen Van A  ");
        req.setEmail("USER@Example.COM");
        req.setPassword("Secret1234");
        req.setPhone(" 0901234567 ");
        req.setAddress("   ");

        when(userRepository.existsByEmail("user@example.com")).thenReturn(false);

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated());

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(userCaptor.capture());
        User saved = userCaptor.getValue();
        assertThat(saved.getEmail()).isEqualTo("user@example.com");
        assertThat(saved.getFullName()).isEqualTo("Nguyen Van A");
        assertThat(saved.getPhone()).isEqualTo("0901234567");
        assertThat(saved.getAddress()).isNull();
        assertThat(saved.getRole()).isEqualTo(UserRole.USER);
        assertThat(saved.getStatus()).isEqualTo(UserStatus.ACTIVE);
        assertThat(passwordEncoder.matches("Secret1234", saved.getPasswordHash())).isTrue();
    }

    @Test
    void register_duplicateEmail_returnsConflict() throws Exception {
        RegisterRequest req = new RegisterRequest();
        req.setFullName("  Nguyen Van A  ");
        req.setEmail("USER@Example.COM");
        req.setPassword("Secret1234");
        req.setPhone(" 0901234567 ");
        req.setAddress("   ");
        when(userRepository.existsByEmail("user@example.com")).thenReturn(true);
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(req)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("EMAIL_EXISTS"));
        verify(userRepository, never()).save(any());
    }

    @Test
    void register_emailWithSpaces_persistsTrimmedEmail() throws Exception {
        RegisterRequest trimmedReq = new RegisterRequest();
        trimmedReq.setFullName("  Le Thi B  ");
        trimmedReq.setEmail("  TRIMMED@Example.COM ");
        trimmedReq.setPassword("Secret1234");
        when(userRepository.existsByEmail("trimmed@example.com")).thenReturn(false);
        authService.register(trimmedReq);
        ArgumentCaptor<User> secondCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(secondCaptor.capture());
        assertThat(secondCaptor.getValue().getEmail()).isEqualTo("trimmed@example.com");
    }

    @Test
    void login_validCredentials_returnsAccessTokenAndHttpOnlyCookie() throws Exception {
        String rawPw = "Password123";
        User activeUser = activeBuyer(rawPw);

        when(userRepository.findByEmail("buyer@ezticket.vn")).thenReturn(Optional.of(activeUser));

        LoginRequest loginReq = new LoginRequest();
        loginReq.setEmail(" BUYER@EzTicket.vn ");
        loginReq.setPassword(rawPw);

        var loginResult = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(loginReq)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, org.hamcrest.Matchers.containsString("HttpOnly")))
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.email").value("buyer@ezticket.vn"))
                .andReturn();
    }

    @Test
    void refresh_validCookie_returnsNewAccessToken() throws Exception {
        String rawPw = "Password123";
        User activeUser = activeBuyer(rawPw);

        when(userRepository.findByEmail("buyer@ezticket.vn")).thenReturn(Optional.of(activeUser));
        String refreshToken = jwtUtils.generateRefreshToken(activeUser.getEmail(), activeUser.getPasswordHash());
        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(new Cookie("refreshToken", refreshToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.email").value("buyer@ezticket.vn"));
    }

    @Test
    void login_missingRole_returnsForbidden() throws Exception {
        String rawPw = "Password123";
        User activeUser = activeBuyer(rawPw);

        when(userRepository.findByEmail("buyer@ezticket.vn")).thenReturn(Optional.of(activeUser));

        LoginRequest loginReq = new LoginRequest();
        loginReq.setEmail(" BUYER@EzTicket.vn ");
        loginReq.setPassword(rawPw);
        activeUser.setRole(null);
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(loginReq)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ROLE_REQUIRED"));
    }

    @Test
    void refresh_missingRole_returnsForbidden() throws Exception {
        String rawPw = "Password123";
        User activeUser = activeBuyer(rawPw);

        when(userRepository.findByEmail("buyer@ezticket.vn")).thenReturn(Optional.of(activeUser));
        String refreshToken = jwtUtils.generateRefreshToken(activeUser.getEmail(), activeUser.getPasswordHash());
        activeUser.setRole(null);
        mockMvc.perform(post("/api/auth/refresh").cookie(new Cookie("refreshToken", refreshToken)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ROLE_REQUIRED"));
    }

    @Test
    void refresh_passwordChanged_returnsInvalidRefreshToken() throws Exception {
        String rawPw = "Password123";
        User activeUser = activeBuyer(rawPw);

        when(userRepository.findByEmail("buyer@ezticket.vn")).thenReturn(Optional.of(activeUser));
        String refreshToken = jwtUtils.generateRefreshToken(activeUser.getEmail(), activeUser.getPasswordHash());
        activeUser.setPasswordHash(passwordEncoder.encode("NewPassword999"));
        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(new Cookie("refreshToken", refreshToken)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("INVALID_REFRESH_TOKEN"));
    }

    @Test
    void login_wrongPassword_returnsUnauthorized() throws Exception {
        String rawPw = "Password123";
        User activeUser = activeBuyer(rawPw);

        when(userRepository.findByEmail("buyer@ezticket.vn")).thenReturn(Optional.of(activeUser));

        LoginRequest loginReq = new LoginRequest();
        loginReq.setEmail(" BUYER@EzTicket.vn ");
        loginReq.setPassword(rawPw);
        loginReq.setPassword("WrongPass123");
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(loginReq)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void login_lockedAccount_returnsForbidden() throws Exception {
        String rawPw = "Password123";
        User activeUser = activeBuyer(rawPw);

        when(userRepository.findByEmail("buyer@ezticket.vn")).thenReturn(Optional.of(activeUser));

        LoginRequest loginReq = new LoginRequest();
        loginReq.setEmail(" BUYER@EzTicket.vn ");
        loginReq.setPassword(rawPw);
        activeUser.setStatus(UserStatus.LOCKED);
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(loginReq)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ACCOUNT_LOCKED"));
    }

    @Test
    void logout_existingSession_expiresRefreshCookie() throws Exception {
        mockMvc.perform(post("/api/auth/logout"))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, org.hamcrest.Matchers.containsString("Max-Age=0")));
    }

    @Test
    void forgotPassword_unknownEmail_returnsOkWithoutSendingMail() throws Exception {
        when(userRepository.findByEmail("missing@ezticket.vn")).thenReturn(Optional.empty());
        mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new ForgotPasswordRequest("missing@ezticket.vn"))))
                .andExpect(status().isOk());
        verify(mailSender, never()).send(any(SimpleMailMessage.class));
    }

    @Test
    void forgotPassword_activeUser_sendsResetLink() throws Exception {
        String oldHash = passwordEncoder.encode("OldSecret123");
        User activeUser = User.builder()
                .id(7L)
                .fullName("Reset User")
                .email("reset@ezticket.vn")
                .passwordHash(oldHash)
                .role(UserRole.USER)
                .status(UserStatus.ACTIVE)
                .build();
        when(userRepository.findByEmail("reset@ezticket.vn")).thenReturn(Optional.of(activeUser));
        mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new ForgotPasswordRequest("RESET@ezticket.vn"))))
                .andExpect(status().isOk());
        ArgumentCaptor<SimpleMailMessage> mailCaptor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(mailCaptor.capture());
        assertThat(mailCaptor.getValue().getText()).contains("http://localhost:3000/reset-password?token=");
    }

    @Test
    void forgotPassword_mailFailure_doesNotPropagate() throws Exception {
        String oldHash = passwordEncoder.encode("OldSecret123");
        User activeUser = User.builder()
                .id(7L)
                .fullName("Reset User")
                .email("reset@ezticket.vn")
                .passwordHash(oldHash)
                .role(UserRole.USER)
                .status(UserStatus.ACTIVE)
                .build();
        when(userRepository.findByEmail("reset@ezticket.vn")).thenReturn(Optional.of(activeUser));
        doThrow(new MailSendException("SMTP down")).when(mailSender).send(any(SimpleMailMessage.class));
        authService.forgotPassword(new ForgotPasswordRequest("reset@ezticket.vn"));
    }

    @Test
    void resetPassword_validToken_changesPassword() throws Exception {
        String oldHash = passwordEncoder.encode("OldSecret123");
        User activeUser = User.builder()
                .id(7L)
                .fullName("Reset User")
                .email("reset@ezticket.vn")
                .passwordHash(oldHash)
                .role(UserRole.USER)
                .status(UserStatus.ACTIVE)
                .build();
        when(userRepository.findByEmail("reset@ezticket.vn")).thenReturn(Optional.of(activeUser));
        String token = jwtUtils.generatePasswordResetToken("reset@ezticket.vn", oldHash);
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new ResetPasswordRequest(token, "NewPass1234"))))
                .andExpect(status().isOk());
        assertThat(passwordEncoder.matches("NewPass1234", activeUser.getPasswordHash())).isTrue();
    }

    @Test
    void resetPassword_reusedToken_throwsInvalidResetToken() throws Exception {
        String oldHash = passwordEncoder.encode("OldSecret123");
        User activeUser = User.builder()
                .id(7L)
                .fullName("Reset User")
                .email("reset@ezticket.vn")
                .passwordHash(oldHash)
                .role(UserRole.USER)
                .status(UserStatus.ACTIVE)
                .build();
        when(userRepository.findByEmail("reset@ezticket.vn")).thenReturn(Optional.of(activeUser));
        String token = jwtUtils.generatePasswordResetToken("reset@ezticket.vn", oldHash);
        authService.resetPassword(new ResetPasswordRequest(token, "NewPass1234"));
        assertThatThrownBy(() -> authService.resetPassword(new ResetPasswordRequest(token, "AnotherPass123")))
                .isInstanceOf(AuthException.class)
                .extracting("errorCode").isEqualTo("INVALID_RESET_TOKEN");
    }

    @Test
    void resetPassword_malformedToken_throwsAuthException() throws Exception {
        assertThatThrownBy(() -> authService.resetPassword(new ResetPasswordRequest("not.a.jwt", "AnotherPass123")))
                .isInstanceOf(AuthException.class);
    }

    private User activeBuyer(String rawPassword) {
        return User.builder().id(1L).fullName("Buyer One").email("buyer@ezticket.vn")
                .passwordHash(passwordEncoder.encode(rawPassword))
                .role(UserRole.USER).status(UserStatus.ACTIVE).build();
    }
}
