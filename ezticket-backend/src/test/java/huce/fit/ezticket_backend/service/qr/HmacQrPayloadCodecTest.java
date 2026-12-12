package huce.fit.ezticket_backend.service.qr;

import org.junit.jupiter.params.provider.ValueSource;

import org.junit.jupiter.params.provider.NullAndEmptySource;

import org.junit.jupiter.params.ParameterizedTest;

import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class HmacQrPayloadCodecTest {

    private final HmacQrPayloadCodec codec = new HmacQrPayloadCodec("test-secret-123");

    @Test
    void verify_validSignedQr_returnsOriginalTicketAndEvent() {
        String ticketCode = UUID.randomUUID().toString();
        QrPayloadCodec.SignedQr signed = codec.sign(ticketCode, 101L);

        assertNotNull(signed.payload());
        assertNotNull(signed.signature());
        assertEquals(signed.payload() + "." + signed.signature(), signed.qrContent());

        QrPayloadCodec.QrVerifyResult result = codec.verify(signed.qrContent());
        assertTrue(result.signatureValid());
        assertEquals(ticketCode, result.ticketCode());
        assertEquals(101L, result.eventId());
        assertNotNull(result.issuedAtEpochSec());
    }

    @Test
    void verify_tamperedPayload_returnsInvalidSignature() {
        QrPayloadCodec.SignedQr signed = codec.sign(UUID.randomUUID().toString(), 101L);
        String tampered = "x" + signed.qrContent().substring(1);

        QrPayloadCodec.QrVerifyResult result = codec.verify(tampered);
        assertFalse(result.signatureValid());
    }

    @Test
    void verify_wrongSecret_returnsInvalidSignature() {
        QrPayloadCodec.SignedQr signed = codec.sign(UUID.randomUUID().toString(), 101L);
        HmacQrPayloadCodec otherCodec = new HmacQrPayloadCodec("secret-khac");

        QrPayloadCodec.QrVerifyResult result = otherCodec.verify(signed.qrContent());
        assertFalse(result.signatureValid());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   ", "abc", "a.b", "a.b.c", "a.b.c.d.e", "..", "x.notanumber.123.sig"})
    void verify_malformedContent_returnsInvalidSignature(String input) {
        QrPayloadCodec.QrVerifyResult result = codec.verify(input);
        assertNotNull(result);
        assertFalse(result.signatureValid());
    }
}
