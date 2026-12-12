package huce.fit.ezticket_backend.service.payment;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import org.junit.jupiter.api.Test;

class VnpayChecksumTest {
    private static final String EXPECTED =
            "9b91db11e1e1623a5f0bf60c6e17c29e2a50def8bf7b262e01a856e07ba27234d66ffd11387505d57ecb7c09d447a056d8fc600d87929a593bfac7b60bc34811";

    private Map<String, String> fields() {
        Map<String, String> fields = new LinkedHashMap<>();
        fields.put("vnp_TmnCode", "TESTCODE");
        fields.put("vnp_OrderInfo", "Thanh toan ve EZ+01");
        fields.put("vnp_Amount", "10000000");
        return fields;
    }

    @Test
    void canonicalQuery_unsortedFields_returnsSortedEncodedQuery() throws Exception {
        assertThat(VnpayChecksum.canonicalQuery(fields()))
                .isEqualTo("vnp_Amount=10000000&vnp_OrderInfo=Thanh+toan+ve+EZ%2B01&vnp_TmnCode=TESTCODE");
    }

    @Test
    void sign_knownReferenceVector_returnsExpectedHmac() throws Exception {
        assertThat(VnpayChecksum.sign(fields(), "reference-test-secret")).isEqualTo(EXPECTED);
    }

    @Test
    void matches_hashMetadataPresent_ignoresMetadata() throws Exception {
        var values = fields();
        values.put("vnp_SecureHash", EXPECTED);
        values.put("vnp_SecureHashType", "HmacSHA512");
        assertThat(VnpayChecksum.matches(values, "reference-test-secret", EXPECTED)).isTrue();
    }

    @Test
    void matches_tamperedAmount_returnsFalse() throws Exception {
        var values = fields();
        values.put("vnp_SecureHash", EXPECTED);
        values.put("vnp_SecureHashType", "HmacSHA512");
        values.put("vnp_Amount", "1");
        assertThat(VnpayChecksum.matches(values, "reference-test-secret", EXPECTED)).isFalse();
    }

    @Test
    void matches_nullSignature_returnsFalse() throws Exception {
        assertThat(VnpayChecksum.matches(fields(), "reference-test-secret", null)).isFalse();
    }

    @Test
    void matches_malformedSignature_returnsFalse() throws Exception {
        assertThat(VnpayChecksum.matches(fields(), "reference-test-secret", "xyz")).isFalse();
    }

    @Test
    void matches_wrongSecret_returnsFalse() throws Exception {
        assertThat(VnpayChecksum.matches(fields(), "wrong-secret", EXPECTED)).isFalse();
    }

    @Test
    void matches_uppercaseSignature_returnsTrue() throws Exception {
        assertThat(VnpayChecksum.matches(fields(), "reference-test-secret", EXPECTED.toUpperCase(Locale.ROOT))).isTrue();
    }
}
