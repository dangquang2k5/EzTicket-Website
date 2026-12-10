package huce.fit.ezticket_backend.service.payment;

import com.fasterxml.jackson.databind.JsonNode;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

public final class PayosChecksum {

    private static final HexFormat HEX = HexFormat.of();

    private PayosChecksum() {
    }

    public static String signCreateLink(
            long amount,
            String cancelUrl,
            String description,
            long orderCode,
            String returnUrl,
            String checksumKey) {
        String payload = "amount=" + amount
                + "&cancelUrl=" + nonNull(cancelUrl)
                + "&description=" + nonNull(description)
                + "&orderCode=" + orderCode
                + "&returnUrl=" + nonNull(returnUrl);
        return hmacSha256Hex(payload, checksumKey);
    }

    public static String signWebhookData(JsonNode dataNode, String checksumKey) {
        if (dataNode == null || !dataNode.isObject()) {
            return "";
        }
        Map<String, String> sorted = new TreeMap<>();
        var fields = dataNode.fields();
        while (fields.hasNext()) {
            var entry = fields.next();
            sorted.put(entry.getKey(), stringifyValue(entry.getValue()));
        }
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, String> entry : sorted.entrySet()) {
            if (!sb.isEmpty()) {
                sb.append('&');
            }
            sb.append(entry.getKey()).append('=').append(entry.getValue());
        }
        return hmacSha256Hex(sb.toString(), checksumKey);
    }

    public static boolean matchesWebhookData(JsonNode dataNode, String checksumKey, String providedSignature) {
        if (dataNode == null || !dataNode.isObject() || checksumKey == null || checksumKey.isBlank()
                || providedSignature == null || providedSignature.isBlank()) {
            return false;
        }
        String expected = signWebhookData(dataNode, checksumKey);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                providedSignature.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
    }

    public static String hmacSha256Hex(String data, String key) {
        if (key == null || key.isEmpty()) {
            throw new IllegalStateException("PayOS checksum key is missing");
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return HEX.formatHex(digest);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Unable to compute HmacSHA256", ex);
        }
    }

    private static String stringifyValue(JsonNode node) {
        if (node == null || node.isNull() || node.isMissingNode()) {
            return "";
        }
        if (node.isValueNode()) {
            String raw = node.asText();
            if ("null".equals(raw) || "undefined".equals(raw)) {
                return "";
            }
            return raw;
        }
        return node.toString();
    }

    private static String nonNull(String value) {
        return value == null ? "" : value;
    }
}
