package huce.fit.ezticket_backend.service.qr;

import org.junit.jupiter.params.provider.ValueSource;

import org.junit.jupiter.params.provider.NullAndEmptySource;

import org.junit.jupiter.params.ParameterizedTest;

import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class QrImageServiceTest {

    private final QrImageService qrImageService = new QrImageService();

    @ParameterizedTest
    @ValueSource(longs = {1797064020L, 1797064021L})
    void generateQrPng_signedContent_decodesToOriginalContent(long issuedAt) throws Exception {
        Clock clock = Clock.fixed(Instant.ofEpochSecond(issuedAt), ZoneOffset.UTC);
        String content = new HmacQrPayloadCodec("test-only-roundtrip-secret", clock)
                .sign("11111111-1111-4111-8111-111111111111", 101L).qrContent();
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(qrImageService.generateQrPng(content)));
        var bitmap = new com.google.zxing.BinaryBitmap(new com.google.zxing.common.HybridBinarizer(
                new com.google.zxing.client.j2se.BufferedImageLuminanceSource(image)));
        assertEquals(content, new com.google.zxing.MultiFormatReader().decode(bitmap).getText());
    }

    @Test
    void generateQrPng_validContent_returnsPngAtLeast300Pixels() throws Exception {
        byte[] png = qrImageService.generateQrPng("ticket-code.101.1729000000.signature");

        // Magic bytes PNG: 89 50 4E 47
        assertTrue(png.length > 100);
        assertEquals((byte) 0x89, png[0]);
        assertEquals((byte) 0x50, png[1]);
        assertEquals((byte) 0x4E, png[2]);
        assertEquals((byte) 0x47, png[3]);

        BufferedImage image;
        try (ByteArrayInputStream in = new ByteArrayInputStream(png)) {
            image = ImageIO.read(in);
        }
        assertNotNull(image);
        assertTrue(image.getWidth() >= 300, "Rong QR: " + image.getWidth());
        assertTrue(image.getHeight() >= 300, "Cao QR: " + image.getHeight());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"  "})
    void generateQrPng_blankContent_throwsIllegalArgumentException(String content) {
        assertThrows(IllegalArgumentException.class, () -> qrImageService.generateQrPng(content));
    }
}
