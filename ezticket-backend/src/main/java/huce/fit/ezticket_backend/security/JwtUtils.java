package huce.fit.ezticket_backend.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Date;
import java.util.HexFormat;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class JwtUtils {

    private static final long PASSWORD_RESET_EXPIRATION_MS = 15L * 60L * 1000L; // 15 phút

    @Value("${jwt.secret}")
    private String jwtSecret;

    @Value("${jwt.access-token-expiration}")
    private long accessTokenExpiration;

    @Value("${jwt.refresh-token-expiration}")
    private long refreshTokenExpiration;

    private SecretKey getSigningKey() {
        byte[] keyBytes = Decoders.BASE64.decode(jwtSecret);
        return Keys.hmacShaKeyFor(keyBytes);
    }

    public String generateAccessToken(String email, String role) {
        return Jwts.builder()
                .subject(email)
                .claim("role", role)
                .claim("token_type", "access")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + accessTokenExpiration))
                .signWith(getSigningKey())
                .compact();
    }

    public String generateRefreshToken(String email) {
        return generateRefreshToken(email, null);
    }

    public String generateRefreshToken(String email, String currentPasswordHash) {
        var builder = Jwts.builder()
                .subject(email)
                .claim("token_type", "refresh")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + refreshTokenExpiration));
        if (currentPasswordHash != null && !currentPasswordHash.isBlank()) {
            builder.claim("pwd_fp", passwordFingerprint(currentPasswordHash));
        }
        return builder.signWith(getSigningKey()).compact();
    }

    public boolean verifyRefreshToken(String token, String currentPasswordHash) {
        try {
            Claims claims = extractAllClaims(token);
            if (!"refresh".equals(claims.get("token_type", String.class))) {
                return false;
            }
            String fp = claims.get("pwd_fp", String.class);
            if (fp == null) {
                return true;
            }
            if (currentPasswordHash == null || currentPasswordHash.isBlank()) {
                return false;
            }
            String expected = passwordFingerprint(currentPasswordHash);
            return MessageDigest.isEqual(
                    fp.getBytes(StandardCharsets.UTF_8),
                    expected.getBytes(StandardCharsets.UTF_8)
            );
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    /**
     * Sinh token đặt lại mật khẩu có hiệu lực 15 phút và chỉ dùng được 1 lần duy nhất
     * (nhờ nhúng vân tay SHA-256 của passwordHash hiện tại — ngay khi mật khẩu đổi, token cũ tự mất hiệu lực).
     */
    public String generatePasswordResetToken(String email, String currentPasswordHash) {
        return Jwts.builder()
                .subject(email)
                .claim("token_type", "password_reset")
                .claim("pwd_fp", passwordFingerprint(currentPasswordHash))
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + PASSWORD_RESET_EXPIRATION_MS))
                .signWith(getSigningKey())
                .compact();
    }

    public boolean verifyPasswordResetToken(String token, String currentPasswordHash) {
        try {
            Claims claims = extractAllClaims(token);
            String tokenType = claims.get("token_type", String.class);
            String fp = claims.get("pwd_fp", String.class);
            if (!"password_reset".equals(tokenType) || fp == null) {
                return false;
            }
            String expected = passwordFingerprint(currentPasswordHash);
            return MessageDigest.isEqual(
                    fp.getBytes(StandardCharsets.UTF_8),
                    expected.getBytes(StandardCharsets.UTF_8)
            );
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    public String getEmailFromToken(String token) {
        return extractAllClaims(token).getSubject();
    }

    public String getRoleFromToken(String token) {
        return extractAllClaims(token).get("role", String.class);
    }

    public boolean validateToken(String token) {
        try {
            extractAllClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    public long getAccessTokenExpiration() {
        return accessTokenExpiration;
    }

    public boolean isTokenType(String token, String type) {
        try {
            return type.equals(extractAllClaims(token).get("token_type", String.class));
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    private Claims extractAllClaims(String token) {
        return Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    private String passwordFingerprint(String passwordHash) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest((passwordHash + ":" + jwtSecret).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest).substring(0, 24);
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
