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
    void generateAccessToken_validClaims_returnsValidAccessToken() throws Exception {
        String access = jwtUtils.generateAccessToken("alice@ezticket.vn", "ADMIN");
        assertThat(jwtUtils.validateToken(access)).isTrue();
        assertThat(jwtUtils.getEmailFromToken(access)).isEqualTo("alice@ezticket.vn");
        assertThat(jwtUtils.getRoleFromToken(access)).isEqualTo("ADMIN");
        assertThat(jwtUtils.isTokenType(access, "access")).isTrue();
        assertThat(jwtUtils.isTokenType(access, "refresh")).isFalse();
    }

    @Test
    void verifyRefreshToken_accessToken_returnsFalse() throws Exception {
        String access = jwtUtils.generateAccessToken("alice@ezticket.vn", "ADMIN");
        assertThat(jwtUtils.verifyRefreshToken(access, "hash")).isFalse();
    }

    @Test
    void verifyPasswordResetToken_accessToken_returnsFalse() throws Exception {
        String access = jwtUtils.generateAccessToken("alice@ezticket.vn", "ADMIN");
        assertThat(jwtUtils.verifyPasswordResetToken(access, "hash")).isFalse();
    }

    @Test
    void getAccessTokenExpiration_configuredDuration_returnsDuration() throws Exception {
        assertThat(jwtUtils.getAccessTokenExpiration()).isEqualTo(900000L);
    }

    @Test
    void verifyRefreshToken_legacyTokenWithoutFingerprint_returnsTrue() throws Exception {
        String legacyRefresh = jwtUtils.generateRefreshToken("alice@ezticket.vn");
        assertThat(jwtUtils.verifyRefreshToken(legacyRefresh, null)).isTrue();
    }

    @Test
    void verifyRefreshToken_missingPasswordHash_returnsFalse() throws Exception {
        String fpRefresh = jwtUtils.generateRefreshToken("alice@ezticket.vn", "$2a$hash");
        assertThat(jwtUtils.verifyRefreshToken(fpRefresh, "")).isFalse();
    }

    @Test
    void verifyRefreshToken_matchingPasswordHash_returnsTrue() throws Exception {
        String fpRefresh = jwtUtils.generateRefreshToken("alice@ezticket.vn", "$2a$hash");
        assertThat(jwtUtils.verifyRefreshToken(fpRefresh, "$2a$hash")).isTrue();
    }

    @Test
    void validateToken_malformedToken_returnsFalse() throws Exception {
        assertThat(jwtUtils.validateToken("invalid.jwt.token")).isFalse();
    }

    @Test
    void isTokenType_malformedToken_returnsFalse() throws Exception {
        assertThat(jwtUtils.isTokenType("invalid.jwt.token", "access")).isFalse();
    }

    @Test
    void verifyRefreshToken_malformedToken_returnsFalse() throws Exception {
        assertThat(jwtUtils.verifyRefreshToken("invalid.jwt.token", "$2a$hash")).isFalse();
    }

    @Test
    void verifyPasswordResetToken_malformedToken_returnsFalse() throws Exception {
        assertThat(jwtUtils.verifyPasswordResetToken("invalid.jwt.token", "$2a$hash")).isFalse();
    }
}
