package huce.fit.ezticket_backend.service.pdf;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.pdf.BaseFont;
import com.lowagie.text.pdf.PdfWriter;
import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.service.qr.QrImageService;
import jakarta.persistence.EntityNotFoundException;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.text.Normalizer;
import java.time.Duration;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Kết xuất PDF vé khổ A4 bằng OpenPDF (BR-09, BR-10, M-02, H-NEW-03):
 * - Nhúng font Unicode TrueType (IDENTITY_H, EMBEDDED) hiển thị đầy đủ tiếng Việt có dấu.
 * - Tách giao dịch DB khỏi bước tải HTTP / ghi đĩa PDF để không giữ kết nối HikariCP.
 * - Chặn hoàn toàn đọc file cục bộ (LFI) và dải IP nội bộ/loopback/metadata (SSRF).
 */
@Slf4j
@Service
public class TicketPdfServiceImpl implements TicketPdfService {

    private static final DateTimeFormatter VN_TIME = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");
    private static final int MAX_BANNER_BYTES = 5 * 1024 * 1024;

    private static final List<String> REGULAR_FONT_CANDIDATES = List.of(
            "C:/Windows/Fonts/arial.ttf",
            "C:/Windows/Fonts/segoeui.ttf",
            "C:/Windows/Fonts/tahoma.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
            "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
            "/System/Library/Fonts/Supplemental/Arial.ttf"
    );

    private static final List<String> BOLD_FONT_CANDIDATES = List.of(
            "C:/Windows/Fonts/arialbd.ttf",
            "C:/Windows/Fonts/segoeuib.ttf",
            "C:/Windows/Fonts/tahomabd.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
    );

    private final TicketRepository ticketRepository;
    private final QrImageService qrImageService;
    private final TransactionTemplate transactionTemplate;
    private final String storageDir;
    private final HttpClient httpClient;
    private final BaseFont unicodeRegular;
    private final BaseFont unicodeBold;

    public TicketPdfServiceImpl(TicketRepository ticketRepository,
                                QrImageService qrImageService,
                                String storageDir) {
        this(ticketRepository, qrImageService, null, storageDir);
    }

    @Autowired
    public TicketPdfServiceImpl(TicketRepository ticketRepository,
                                QrImageService qrImageService,
                                TransactionTemplate transactionTemplate,
                                @Value("${ticket.pdf.storage-dir:./storage/tickets}") String storageDir) {
        this.ticketRepository = ticketRepository;
        this.qrImageService = qrImageService;
        this.transactionTemplate = transactionTemplate;
        this.storageDir = storageDir;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
        this.unicodeRegular = loadFirstUnicodeFont(REGULAR_FONT_CANDIDATES);
        BaseFont bold = loadFirstUnicodeFont(BOLD_FONT_CANDIDATES);
        this.unicodeBold = bold != null ? bold : this.unicodeRegular;
    }

    @Override
    public byte[] generatePdf(Long ticketId) {
        Ticket ticket = inReadTx(() -> ticketRepository.findDetailById(ticketId)
                .or(() -> ticketRepository.findById(ticketId))
                .orElseThrow(() -> new EntityNotFoundException("Khong tim thay ve " + ticketId)));

        byte[] pdf = renderPdf(ticket);
        try {
            Path dir = Paths.get(storageDir);
            Files.createDirectories(dir);
            Path file = dir.resolve(ticket.getTicketCode() + ".pdf");
            writeAtomic(dir, file, pdf);
            String savedPath = file.toAbsolutePath().toString();
            ticket.setPdfUrl(savedPath);
            inWriteTx(() -> {
                Ticket managed = ticketRepository.findById(ticketId).orElse(ticket);
                managed.setPdfUrl(savedPath);
                ticketRepository.save(managed);
            });
        } catch (Exception e) {
            log.error("Khong ghi duoc file PDF cho ve {}", ticketId, e);
            throw new IllegalStateException("Khong luu duoc file PDF ve", e);
        }
        return pdf;
    }

    static void writeAtomic(Path dir, Path target, byte[] bytes) throws IOException {
        Path tmp = Files.createTempFile(dir, "pdf-", ".tmp");
        try {
            Files.write(tmp, bytes);
            try {
                Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException ignored) {
                Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING);
            }
        } finally {
            Files.deleteIfExists(tmp);
        }
    }

    @Override
    public byte[] getPdfBytes(Long ticketId) {
        String existingPdfUrl = inReadTx(() -> {
            Ticket ticket = ticketRepository.findDetailById(ticketId)
                    .or(() -> ticketRepository.findById(ticketId))
                    .orElseThrow(() -> new EntityNotFoundException("Khong tim thay ve " + ticketId));
            return ticket.getPdfUrl();
        });
        if (existingPdfUrl != null && !existingPdfUrl.isBlank()) {
            try {
                Path file = Paths.get(existingPdfUrl);
                if (Files.isRegularFile(file)) {
                    return Files.readAllBytes(file);
                }
            } catch (Exception e) {
                log.warn("Khong doc duoc PDF da luu cua ve {}, sinh lai", ticketId);
            }
        }
        return generatePdf(ticketId);
    }

    private <T> T inReadTx(Supplier<T> supplier) {
        if (transactionTemplate == null) {
            return supplier.get();
        }
        TransactionTemplate readTx = new TransactionTemplate(transactionTemplate.getTransactionManager());
        readTx.setReadOnly(true);
        return readTx.execute(status -> supplier.get());
    }

    private void inWriteTx(Runnable action) {
        if (transactionTemplate == null) {
            action.run();
            return;
        }
        transactionTemplate.executeWithoutResult(status -> action.run());
    }

    private byte[] renderPdf(Ticket ticket) {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4, 48, 48, 48, 48);
            PdfWriter.getInstance(doc, out);
            doc.open();
            try {
                boolean hasUnicode = unicodeRegular != null;
                Font titleFont = hasUnicode
                        ? new Font(unicodeBold, 20, Font.BOLD)
                        : FontFactory.getFont(FontFactory.HELVETICA_BOLD, 20);
                Font hFont = hasUnicode
                        ? new Font(unicodeBold, 13, Font.BOLD)
                        : FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13);
                Font bodyFont = hasUnicode
                        ? new Font(unicodeRegular, 12, Font.NORMAL)
                        : FontFactory.getFont(FontFactory.HELVETICA, 12);
                Font smallFont = hasUnicode
                        ? new Font(unicodeRegular, 10, Font.NORMAL)
                        : FontFactory.getFont(FontFactory.HELVETICA, 10);

                addBanner(doc, ticket);

                Paragraph brand = new Paragraph(safeText("EzTicket — Vé điện tử", hasUnicode), titleFont);
                brand.setAlignment(Element.ALIGN_CENTER);
                doc.add(brand);
                doc.add(new Paragraph(" "));

                doc.add(new Paragraph(safeText("Sự kiện: " + nz(ticket.getEvent().getTitle()), hasUnicode), hFont));
                doc.add(new Paragraph(safeText("Thời gian: " + formatTime(ticket), hasUnicode), bodyFont));
                doc.add(new Paragraph(safeText("Địa điểm: " + nz(ticket.getEvent().getVenue())
                        + (ticket.getEvent().getCity() != null ? ", " + ticket.getEvent().getCity() : ""), hasUnicode), bodyFont));
                doc.add(new Paragraph(safeText("Người giữ vé: " + nz(ticket.getHolderName()), hasUnicode), bodyFont));
                doc.add(new Paragraph(safeText("Hạng vé: " + nz(ticket.getTicketType().getName()), hasUnicode), bodyFont));
                doc.add(new Paragraph(safeText("Mã vé: " + nz(ticket.getTicketCode()), hasUnicode), bodyFont));
                doc.add(new Paragraph(" "));

                byte[] qrPng = qrImageService.generateQrPng(
                        ticket.getQrPayload() + "." + ticket.getQrSignature());
                Image qr = Image.getInstance(qrPng);
                qr.scaleToFit(220, 220);
                qr.setAlignment(Element.ALIGN_CENTER);
                doc.add(qr);
                doc.add(new Paragraph(" "));

                Paragraph termsTitle = new Paragraph(safeText("Điều khoản sử dụng:", hasUnicode), hFont);
                doc.add(termsTitle);
                doc.add(new Paragraph(safeText(
                        "1. Mỗi vé chỉ sử dụng một lần cho một người. "
                                + "2. Vui lòng đến trước giờ bắt đầu 30 phút và xuất trình mã QR tại cổng. "
                                + "3. Vé không có giá trị quy đổi thành tiền mặt. "
                                + "4. Ban tổ chức có quyền từ chối vé có dấu hiệu làm giả.",
                        hasUnicode), smallFont));
            } finally {
                if (doc.isOpen()) {
                    doc.close();
                }
            }
            return out.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException("Khong ket xuat duoc PDF ve", e);
        }
    }

    private void addBanner(Document doc, Ticket ticket) {
        String bannerUrl = ticket.getEvent() != null ? ticket.getEvent().getBannerUrl() : null;
        if (bannerUrl == null || bannerUrl.isBlank() || bannerUrl.contains("cdn.ezticket.vn")) {
            return;
        }
        String trimmed = bannerUrl.trim();
        if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) {
            log.warn("Bo qua banner khong dung giao thuc HTTP(S) cua su kien {}", ticket.getEvent().getId());
            return;
        }
        try {
            URI uri = URI.create(trimmed);
            if (!isSafePublicUri(uri)) {
                log.warn("Chan URL banner noi bo hoac khong an toan cua su kien {}", ticket.getEvent().getId());
                return;
            }
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(uri)
                    .timeout(Duration.ofSeconds(5))
                    .GET()
                    .build();
            HttpResponse<InputStream> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofInputStream());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300 || resp.body() == null) {
                if (resp.body() != null) resp.body().close();
                log.warn("Bo qua banner HTTP {} cua su kien {}", resp.statusCode(), ticket.getEvent().getId());
                return;
            }
            byte[] imageBytes = readBoundedBytes(resp.body(), MAX_BANNER_BYTES);
            if (imageBytes.length == 0) {
                return;
            }
            Image banner = Image.getInstance(imageBytes);
            banner.scaleToFit(PageSize.A4.getWidth() - 96, 180);
            banner.setAlignment(Element.ALIGN_CENTER);
            doc.add(banner);
            doc.add(new Paragraph(" "));
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            log.warn("Tam dung tai banner cua su kien {}", ticket.getEvent().getId());
        } catch (Exception e) {
            log.warn("Bo qua banner loi cua su kien {}", ticket.getEvent().getId());
        }
    }

    static boolean isSafePublicUri(URI uri) {
        if (uri == null || uri.getScheme() == null || uri.getHost() == null) {
            return false;
        }
        String scheme = uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"https".equals(scheme) && !"http".equals(scheme)) {
            return false;
        }
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        if ("localhost".equals(host) || host.endsWith(".local") || host.endsWith(".internal")) {
            return false;
        }
        try {
            InetAddress[] addresses = InetAddress.getAllByName(host);
            if (addresses.length == 0) {
                return false;
            }
            for (InetAddress addr : addresses) {
                if (isPrivateOrReservedAddress(addr)) {
                    return false;
                }
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    static boolean isPrivateOrReservedAddress(InetAddress addr) {
        if (addr == null
                || addr.isAnyLocalAddress()
                || addr.isLoopbackAddress()
                || addr.isLinkLocalAddress()
                || addr.isSiteLocalAddress()
                || addr.isMulticastAddress()) {
            return true;
        }
        byte[] raw = addr.getAddress();
        if (addr instanceof Inet6Address && raw.length == 16) {
            // Chặn IPv6 Unique Local Address fc00::/7
            int firstByte = raw[0] & 0xFF;
            if ((firstByte & 0xFE) == 0xFC) {
                return true;
            }
        } else if (raw.length == 4) {
            int b0 = raw[0] & 0xFF;
            int b1 = raw[1] & 0xFF;
            // Chặn CGNAT 100.64.0.0/10 và metadata 169.254.0.0/16
            if (b0 == 100 && (b1 >= 64 && b1 <= 127)) {
                return true;
            }
        }
        return false;
    }

    private static byte[] readBoundedBytes(InputStream in, int maxBytes) throws IOException {
        try (InputStream stream = in; ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
            byte[] chunk = new byte[8192];
            int total = 0;
            int read;
            while ((read = stream.read(chunk)) != -1) {
                total += read;
                if (total > maxBytes) {
                    throw new IOException("Kich thuoc anh banner vuot qua gioi han an toan");
                }
                buffer.write(chunk, 0, read);
            }
            return buffer.toByteArray();
        }
    }

    private static BaseFont loadFirstUnicodeFont(List<String> candidates) {
        for (String path : candidates) {
            try {
                if (Files.isRegularFile(Path.of(path))) {
                    return BaseFont.createFont(path, BaseFont.IDENTITY_H, BaseFont.EMBEDDED);
                }
            } catch (Exception ignored) {
                // Thu font tiep theo
            }
        }
        return null;
    }

    private static String safeText(String text, boolean hasUnicodeFont) {
        if (text == null) return "";
        if (hasUnicodeFont) return text;
        return Normalizer.normalize(
                        text.replace('đ', 'd').replace('Đ', 'D').replace('—', '-'),
                        Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
    }

    private String formatTime(Ticket ticket) {
        String start = ticket.getTicketType().getShowing().getStartTime() != null
                ? ticket.getTicketType().getShowing().getStartTime().format(VN_TIME) : "?";
        String end = ticket.getTicketType().getShowing().getEndTime() != null
                ? " - " + ticket.getTicketType().getShowing().getEndTime().format(VN_TIME) : "";
        return start + end;
    }

    private static String nz(String value) {
        return value != null ? value : "";
    }
}
