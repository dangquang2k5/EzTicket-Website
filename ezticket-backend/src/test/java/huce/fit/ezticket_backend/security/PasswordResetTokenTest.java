package huce.fit.ezticket_backend.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class PasswordResetTokenTest {

    private JwtUtils jwtUtils;

    @BeforeEach
    void setUp() {
        jwtUtils = new JwtUtils();
        String base64Secret = Base64.getEncoder()
                .encodeToString("0123456789abcdef0123456789abcdef0123456789abcdef".getBytes(StandardCharsets.UTF_8));
        ReflectionTestUtils.setField(jwtUtils, "jwtSecret", base64Secret);
        ReflectionTestUtils.setField(jwtUtils, "accessTokenExpiration", 900000L);
        ReflectionTestUtils.setField(jwtUtils, "refreshTokenExpiration", 604800000L);
    }

    @Test
    void verifyPasswordResetToken_matchingPasswordHash_acceptsToken() throws Exception {
        String oldHash = "$2a$10$oldPasswordHashValue1234567890";
        String resetToken = jwtUtils.generatePasswordResetToken("user@ezticket.vn", oldHash);

        assertEquals("user@ezticket.vn", jwtUtils.getEmailFromToken(resetToken));
        assertTrue(jwtUtils.verifyPasswordResetToken(resetToken, oldHash));
    }

    @Test
    void isTokenType_resetToken_rejectsAccessType() throws Exception {
        String oldHash = "$2a$10$oldPasswordHashValue1234567890";
        String resetToken = jwtUtils.generatePasswordResetToken("user@ezticket.vn", oldHash);
        assertFalse(jwtUtils.isTokenType(resetToken, "access"));
    }

    @Test
    void isTokenType_resetToken_rejectsRefreshType() throws Exception {
        String oldHash = "$2a$10$oldPasswordHashValue1234567890";
        String resetToken = jwtUtils.generatePasswordResetToken("user@ezticket.vn", oldHash);
        assertFalse(jwtUtils.isTokenType(resetToken, "refresh"));
    }

    @Test
    void verifyPasswordResetToken_passwordChanged_rejectsOldToken() throws Exception {
        String oldHash = "$2a$10$oldPasswordHashValue1234567890";
        String newHash = "$2a$10$newPasswordHashValue0987654321";

        String resetToken = jwtUtils.generatePasswordResetToken("user@ezticket.vn", oldHash);
        assertFalse(jwtUtils.verifyPasswordResetToken(resetToken, newHash));
    }

    @Test
    void verifyRefreshToken_matchingFingerprint_acceptsToken() throws Exception {
        String oldHash = "$2a$10$oldPasswordHashValue1234567890";
        String refreshToken = jwtUtils.generateRefreshToken("user@ezticket.vn", oldHash);

        assertTrue(jwtUtils.isTokenType(refreshToken, "refresh"));
        assertTrue(jwtUtils.verifyRefreshToken(refreshToken, oldHash));
    }

    @Test
    void verifyRefreshToken_passwordChanged_rejectsOldToken() throws Exception {
        String oldHash = "$2a$10$oldPasswordHashValue1234567890";
        String newHash = "$2a$10$newPasswordHashValue0987654321";

        String refreshToken = jwtUtils.generateRefreshToken("user@ezticket.vn", oldHash);
        assertFalse(jwtUtils.verifyRefreshToken(refreshToken, newHash));
    }
}
