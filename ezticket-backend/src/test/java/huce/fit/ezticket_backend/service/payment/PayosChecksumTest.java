package huce.fit.ezticket_backend.service.payment;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PayosChecksumTest {

    private static final String CHECKSUM_KEY = "test-payos-checksum-key-1234567890";
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void signCreateLink_validFields_returnsCanonicalSignature() {
        String sig1 = PayosChecksum.signCreateLink(
                50000L,
                "http://localhost:8080/cancel",
                "EZORD42",
                42000001L,
                "http://localhost:8080/return",
                CHECKSUM_KEY);
        String expectedRaw = "amount=50000&cancelUrl=http://localhost:8080/cancel&description=EZORD42"
                + "&orderCode=42000001&returnUrl=http://localhost:8080/return";

        assertThat(sig1).isEqualTo(PayosChecksum.hmacSha256Hex(expectedRaw, CHECKSUM_KEY));
        assertThat(sig1).matches("[0-9a-f]{64}");
    }

    @Test
    void signWebhookData_unorderedKeysAndNullValues_returnsCanonicalSignature() throws Exception {
        ObjectNode data = mapper.createObjectNode();
        data.put("reference", "FT26001");
        data.put("amount", 100000);
        data.putNull("virtualAccountNumber");
        data.put("description", "EZORD42");
        data.put("orderCode", 42123456L);
        data.put("counterAccountName", "null");
        data.put("code", "00");

        String sig = PayosChecksum.signWebhookData(data, CHECKSUM_KEY);
        String manual = "amount=100000&code=00&counterAccountName=&description=EZORD42"
                + "&orderCode=42123456&reference=FT26001&virtualAccountNumber=";
        assertThat(sig).isEqualTo(PayosChecksum.hmacSha256Hex(manual, CHECKSUM_KEY));
    }

    @Test
    void matchesWebhookData_uppercaseSignature_returnsTrue() throws Exception {
        ObjectNode data = mapper.createObjectNode();
        data.put("reference", "FT26001");
        data.put("amount", 100000);
        data.putNull("virtualAccountNumber");
        data.put("description", "EZORD42");
        data.put("orderCode", 42123456L);
        data.put("counterAccountName", "null");
        data.put("code", "00");

        String sig = PayosChecksum.signWebhookData(data, CHECKSUM_KEY);
        assertThat(PayosChecksum.matchesWebhookData(data, CHECKSUM_KEY, sig.toUpperCase())).isTrue();
    }

    @Test
    void matchesWebhookData_tamperedAmount_returnsFalse() throws Exception {
        ObjectNode data = mapper.createObjectNode();
        data.put("reference", "FT26001");
        data.put("amount", 100000);
        data.putNull("virtualAccountNumber");
        data.put("description", "EZORD42");
        data.put("orderCode", 42123456L);
        data.put("counterAccountName", "null");
        data.put("code", "00");

        String sig = PayosChecksum.signWebhookData(data, CHECKSUM_KEY);
        data.put("amount", 99000);
        assertThat(PayosChecksum.matchesWebhookData(data, CHECKSUM_KEY, sig)).isFalse();
    }

    @Test
    void matchesWebhookData_missingKey_returnsFalse() throws Exception {
        ObjectNode data = mapper.createObjectNode();
        data.put("reference", "FT26001");
        data.put("amount", 100000);
        data.putNull("virtualAccountNumber");
        data.put("description", "EZORD42");
        data.put("orderCode", 42123456L);
        data.put("counterAccountName", "null");
        data.put("code", "00");

        String sig = PayosChecksum.signWebhookData(data, CHECKSUM_KEY);
        assertThat(PayosChecksum.matchesWebhookData(data, "", sig)).isFalse();
    }

    @Test
    void matchesWebhookData_nullSignature_returnsFalse() throws Exception {
        ObjectNode data = mapper.createObjectNode();
        data.put("reference", "FT26001");
        data.put("amount", 100000);
        data.putNull("virtualAccountNumber");
        data.put("description", "EZORD42");
        data.put("orderCode", 42123456L);
        data.put("counterAccountName", "null");
        data.put("code", "00");
        assertThat(PayosChecksum.matchesWebhookData(data, CHECKSUM_KEY, null)).isFalse();
    }

    @Test
    void matchesWebhookData_nullData_returnsFalse() throws Exception {
        ObjectNode data = mapper.createObjectNode();
        data.put("reference", "FT26001");
        data.put("amount", 100000);
        data.putNull("virtualAccountNumber");
        data.put("description", "EZORD42");
        data.put("orderCode", 42123456L);
        data.put("counterAccountName", "null");
        data.put("code", "00");

        String sig = PayosChecksum.signWebhookData(data, CHECKSUM_KEY);
        assertThat(PayosChecksum.matchesWebhookData(null, CHECKSUM_KEY, sig)).isFalse();
    }

    @Test
    void hmacSha256Hex_missingKey_throwsIllegalStateException() {
        assertThatThrownBy(() -> PayosChecksum.hmacSha256Hex("abc", ""))
                .isInstanceOf(IllegalStateException.class);
    }
}
