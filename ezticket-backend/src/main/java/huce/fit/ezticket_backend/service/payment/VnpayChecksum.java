package huce.fit.ezticket_backend.service.payment;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public final class VnpayChecksum {
    private VnpayChecksum() {
    }

    public static String canonicalQuery(Map<String, String> parameters) {
        return new TreeMap<>(parameters).entrySet().stream()
                .filter(e -> !"vnp_SecureHash".equals(e.getKey()) && !"vnp_SecureHashType".equals(e.getKey()))
                .filter(e -> e.getValue() != null && !e.getValue().isEmpty())
                .map(e -> encode(e.getKey()) + "=" + encode(e.getValue()))
                .collect(Collectors.joining("&"));
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    public static String sign(Map<String, String> parameters, String secret) {
        return HexFormat.of().formatHex(hmac(canonicalQuery(parameters), secret));
    }

    public static boolean matches(Map<String, String> parameters, String secret, String signature) {
        if (signature == null || !signature.matches("[A-Fa-f0-9]{128}")) {
            return false;
        }
        return MessageDigest.isEqual(hmac(canonicalQuery(parameters), secret), HexFormat.of().parseHex(signature));
    }

    private static byte[] hmac(String value, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            return mac.doFinal(value.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Cannot initialize VNPay checksum", e);
        }
    }
}
