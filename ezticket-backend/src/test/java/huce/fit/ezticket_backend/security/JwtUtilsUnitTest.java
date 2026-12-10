package huce.fit.ezticket_backend.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

class JwtUtilsUnitTest {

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
    void generatesAndValidatesAccessRefreshAndResetTokens() {
        String access = jwtUtils.generateAccessToken("alice@ezticket.vn", "ADMIN");
        assertThat(jwtUtils.validateToken(access)).isTrue();
        assertThat(jwtUtils.getEmailFromToken(access)).isEqualTo("alice@ezticket.vn");
        assertThat(jwtUtils.getRoleFromToken(access)).isEqualTo("ADMIN");
        assertThat(jwtUtils.isTokenType(access, "access")).isTrue();
        assertThat(jwtUtils.isTokenType(access, "refresh")).isFalse();
        assertThat(jwtUtils.verifyRefreshToken(access, "hash")).isFalse();
        assertThat(jwtUtils.verifyPasswordResetToken(access, "hash")).isFalse();
        assertThat(jwtUtils.getAccessTokenExpiration()).isEqualTo(900000L);

        String legacyRefresh = jwtUtils.generateRefreshToken("alice@ezticket.vn");
        assertThat(jwtUtils.verifyRefreshToken(legacyRefresh, null)).isTrue();

        String fpRefresh = jwtUtils.generateRefreshToken("alice@ezticket.vn", "$2a$hash");
        assertThat(jwtUtils.verifyRefreshToken(fpRefresh, "")).isFalse();
        assertThat(jwtUtils.verifyRefreshToken(fpRefresh, "$2a$hash")).isTrue();

        assertThat(jwtUtils.validateToken("invalid.jwt.token")).isFalse();
        assertThat(jwtUtils.isTokenType("invalid.jwt.token", "access")).isFalse();
        assertThat(jwtUtils.verifyRefreshToken("invalid.jwt.token", "$2a$hash")).isFalse();
        assertThat(jwtUtils.verifyPasswordResetToken("invalid.jwt.token", "$2a$hash")).isFalse();
    }
}
