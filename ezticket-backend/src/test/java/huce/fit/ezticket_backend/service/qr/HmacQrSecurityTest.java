package huce.fit.ezticket_backend.service.qr;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import java.time.*;
import java.util.stream.Stream;
import static org.assertj.core.api.Assertions.*;

class HmacQrSecurityTest {
    private static final String CODE = "11111111-1111-4111-8111-111111111111";
    private static final String SECRET = "scrum30-qr-reference-secret";
    private static final String PAYLOAD = CODE + ".101.1700000000";
    // Independently calculated with Node crypto.createHmac('sha256', SECRET), base64url without padding.
    private static final String SIGNATURE = "10IvP5zvLwmY8ElcQF1q71cLs1zvpI3_2E28an8T3NQ";
    private final HmacQrPayloadCodec codec = new HmacQrPayloadCodec(SECRET,
            Clock.fixed(Instant.ofEpochSecond(1700000000), ZoneOffset.UTC));

    @Test
    void sign_knownReferenceVector_returnsExpectedSignedContent() throws Exception {
        var signed = codec.sign(CODE, 101L);
        assertThat(signed.payload()).isEqualTo(PAYLOAD);
        assertThat(signed.signature()).isEqualTo(SIGNATURE);
        assertThat(signed.qrContent()).isEqualTo(PAYLOAD + "." + SIGNATURE);
    }

    @Test
    void verify_knownReferenceVector_returnsDecodedClaims() throws Exception {
        var decoded = codec.verify(PAYLOAD + "." + SIGNATURE);
        assertThat(decoded.signatureValid()).isTrue();
        assertThat(decoded.ticketCode()).isEqualTo(CODE);
        assertThat(decoded.eventId()).isEqualTo(101L);
        assertThat(decoded.issuedAtEpochSec()).isEqualTo(1700000000L);
    }

    static Stream<String> malformed() {
        var valid = PAYLOAD + "." + SIGNATURE;
        return Stream.of(valid + ".", valid + "..", "." + valid, valid + ".extra", " " + valid, valid + " ",
                valid + "\n", PAYLOAD + ".", PAYLOAD + "." + SIGNATURE + "=", valid.replace(".101.", ".-1."),
                valid.replace(".101.", ".0."), valid.replace(".101.", ".9223372036854775808."),
                valid.replace("1700000000", "-1"), "x".repeat(300),
                valid.replace(CODE, "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"));
    }
    @ParameterizedTest @MethodSource("malformed")
    void verify_nonCanonicalContent_returnsInvalidSignature(String content) {
        assertThat(codec.verify(content).signatureValid()).isFalse();
    }

    @Test
    void verify_tamperedEventId_returnsInvalidSignature() throws Exception {
        assertThat(codec.verify(PAYLOAD.replace(".101.", ".102.") + "." + SIGNATURE).signatureValid()).isFalse();
    }

    @Test
    void verify_tamperedSignature_returnsInvalidSignature() throws Exception {
        assertThat(codec.verify(PAYLOAD + ".0" + SIGNATURE.substring(1)).signatureValid()).isFalse();
    }

    @Test
    void verify_wrongSecret_returnsInvalidSignature() throws Exception {
        assertThat(new HmacQrPayloadCodec("another-secret").verify(PAYLOAD + "." + SIGNATURE).signatureValid()).isFalse();
    }

    @ParameterizedTest @NullAndEmptySource
    @ValueSource(strings = {"not-a-uuid", "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx", "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA"})
    void sign_invalidTicketCode_throwsIllegalArgumentException(String code) {
        assertThatThrownBy(() -> codec.sign(code, 101L)).isInstanceOf(IllegalArgumentException.class);
    }

    @ParameterizedTest @NullSource @ValueSource(longs = {0, -1, Long.MIN_VALUE})
    void sign_nonPositiveEventId_throwsIllegalArgumentException(Long eventId) {
        assertThatThrownBy(() -> codec.sign(CODE, eventId)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test void verify_maximumEventId_preservesValidEventId() {
        var signed = codec.sign(CODE, Long.MAX_VALUE);
        assertThat(codec.verify(signed.qrContent()).eventId()).isEqualTo(Long.MAX_VALUE);
        assertThat(codec.verify(signed.qrContent()).signatureValid()).isTrue();
    }

    @Test
    void verify_replacedTicketCode_rejectsOriginalSignature() throws Exception {
        var modified = PAYLOAD.replace(CODE, "22222222-2222-4222-8222-222222222222");
        assertThat(codec.verify(modified + "." + SIGNATURE).signatureValid()).isFalse();
    }
}
