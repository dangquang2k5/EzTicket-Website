package huce.fit.ezticket_backend.service.qr;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.ReaderException;
import com.google.zxing.WriterException;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import com.google.zxing.qrcode.decoder.Decoder;
import com.google.zxing.qrcode.detector.Detector;
import com.google.zxing.qrcode.encoder.QRCode;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.util.EnumMap;

/**
 * Render nội dung QR thành ảnh PNG sắc nét (BR-09, US-KH-06 AC-02).
 */
@Service
public class QrImageService {

    public static final int MIN_SIZE = 300;
    public static final int DEFAULT_SIZE = 350;

    /**
     * @param qrContent nội dung QR đã ký (qrContent từ {@link QrPayloadCodec})
     * @return bytes ảnh PNG vuông, cạnh >= 300px
     */
    public byte[] generateQrPng(String qrContent) {
        return generateQrPng(qrContent, DEFAULT_SIZE);
    }

    public byte[] generateQrPng(String qrContent, int size) {
        if (qrContent == null || qrContent.isBlank()) {
            throw new IllegalArgumentException("qrContent is required");
        }
        int edge = Math.max(size, MIN_SIZE);
        try {
            BitMatrix matrix = readableMatrix(qrContent, edge);
            try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                MatrixToImageWriter.writeToStream(matrix, "PNG", out);
                return out.toByteArray();
            }
        } catch (Exception e) {
            throw new IllegalStateException("Khong the sinh anh QR", e);
        }
    }

    private BitMatrix readableMatrix(String content, int edge) throws WriterException {
        QRCodeWriter writer = new QRCodeWriter();
        var hints = new EnumMap<EncodeHintType, Object>(EncodeHintType.class);
        hints.put(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M);
        hints.put(EncodeHintType.MARGIN, 4);
        if (!content.chars().allMatch(c -> c < 128)) hints.put(EncodeHintType.CHARACTER_SET, "UTF-8");
        // Try the writer's preferred mask first. Some patterns confuse the QR detector.
        for (int mask = -1; mask < QRCode.NUM_MASK_PATTERNS; mask++) {
            if (mask >= 0) hints.put(EncodeHintType.QR_MASK_PATTERN, mask);
            BitMatrix matrix = writer.encode(content, BarcodeFormat.QR_CODE, edge, edge, hints);
            try {
                var detected = new Detector(matrix).detect();
                if (content.equals(new Decoder().decode(detected.getBits()).getText())) return matrix;
            } catch (ReaderException unreadable) {
                // A different mask preserves the payload and changes the visual pattern.
            }
        }
        throw new WriterException("No decodable QR mask found");
    }
}
