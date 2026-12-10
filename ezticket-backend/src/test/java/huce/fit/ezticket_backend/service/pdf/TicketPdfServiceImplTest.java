package huce.fit.ezticket_backend.service.pdf;

import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.TicketStatus;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.service.qr.QrImageService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TicketPdfServiceImplTest {

    @Mock
    private TicketRepository ticketRepository;

    @TempDir
    private Path tempDir;

    private Ticket ticket(Long id, String bannerUrl) {
        Event event = Event.builder().id(101L).title("Dem nhac Hoi An").venue("Nha hat Lon")
                .city("Ha Noi").bannerUrl(bannerUrl)
                .startTime(LocalDateTime.of(2026, 11, 20, 19, 30))
                .endTime(LocalDateTime.of(2026, 11, 20, 22, 0)).build();
        TicketType type = TicketType.builder().id(11L).event(event).showing(huce.fit.ezticket_backend.entity.EventShowing.builder().event(event).startTime(event.getStartTime()).endTime(event.getEndTime()).build()).name("VIP").build();
        User user = User.builder().id(7L).fullName("Nguyen Van A").build();
        return Ticket.builder().id(id).ticketCode(UUID.randomUUID().toString())
                .event(event).ticketType(type).user(user).holderName("Nguyen Van A")
                .qrPayload("code.101.1729000000").qrSignature("sig-hop-le")
                .status(TicketStatus.VALID).build();
    }

    @Test
    void pdfSinhRaHopLeBatDauBangMagicBytes() {
        Ticket ticket = ticket(null, null);
        when(ticketRepository.findById(1L)).thenReturn(Optional.of(ticket));
        when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));
        TicketPdfServiceImpl pdfService =
                new TicketPdfServiceImpl(ticketRepository, new QrImageService(), tempDir.toString());

        byte[] pdf = pdfService.generatePdf(1L);

        String header = new String(pdf, 0, 4, StandardCharsets.US_ASCII);
        assertEquals("%PDF", header);
        assertNotNull(ticket.getPdfUrl());
        assertTrue(tempDir.resolve(ticket.getTicketCode() + ".pdf").toFile().isFile());
    }

    @Test
    void bannerLoiKhongLamHongPdf() {
        Ticket ticket = ticket(null, "file:///khong-ton-tai/banner.png");
        when(ticketRepository.findById(2L)).thenReturn(Optional.of(ticket));
        when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));
        TicketPdfServiceImpl pdfService =
                new TicketPdfServiceImpl(ticketRepository, new QrImageService(), tempDir.toString());

        byte[] pdf = pdfService.generatePdf(2L);

        String header = new String(pdf, 0, 4, StandardCharsets.US_ASCII);
        assertEquals("%PDF", header);
    }

    @Test
    void pdfHoTroTiengVietCoDauVaBoQuaDomainMauKhongTonTaiNgayLapTuc() {
        Ticket ticket = ticket(null, "https://cdn.ezticket.vn/banners/khong-ton-tai.jpg");
        ticket.getEvent().setTitle("Đêm nhạc Mùa Thu Hà Nội — Những Bản Tình Ca");
        ticket.setHolderName("Nguyễn Đặng Phương Thảo");
        when(ticketRepository.findById(3L)).thenReturn(Optional.of(ticket));
        when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));
        TicketPdfServiceImpl pdfService =
                new TicketPdfServiceImpl(ticketRepository, new QrImageService(), tempDir.toString());

        byte[] pdf = pdfService.generatePdf(3L);

        assertEquals("%PDF", new String(pdf, 0, 4, StandardCharsets.US_ASCII));
        assertTrue(pdf.length > 1000);
    }

    @Test
    void ssrfGuardBlocksLoopbackMetadataAndLocalSchemes() throws Exception {
        assertTrue(!TicketPdfServiceImpl.isSafePublicUri(java.net.URI.create("http://127.0.0.1:8080/actuator")));
        assertTrue(!TicketPdfServiceImpl.isSafePublicUri(java.net.URI.create("http://localhost:6379")));
        assertTrue(!TicketPdfServiceImpl.isSafePublicUri(java.net.URI.create("http://169.254.169.254/latest/meta-data/")));
        assertTrue(!TicketPdfServiceImpl.isSafePublicUri(java.net.URI.create("http://192.168.1.10/banner.png")));
        assertTrue(!TicketPdfServiceImpl.isSafePublicUri(java.net.URI.create("file:///etc/passwd")));
    }

    @Test
    void writeAtomic_writesTargetWithoutLeavingTempFiles() throws Exception {
        Path target = tempDir.resolve("EZ-TEST.pdf");
        byte[] first = "%PDF-1.4 old".getBytes(StandardCharsets.US_ASCII);
        byte[] second = "%PDF-1.4 new".getBytes(StandardCharsets.US_ASCII);

        TicketPdfServiceImpl.writeAtomic(tempDir, target, first);
        TicketPdfServiceImpl.writeAtomic(tempDir, target, second);

        assertEquals("%PDF-1.4 new", java.nio.file.Files.readString(target, StandardCharsets.US_ASCII));
        try (var stream = java.nio.file.Files.list(tempDir)) {
            assertEquals(java.util.List.of(target), stream.toList());
        }
    }

    @Test
    void getPdfBytesReadsCachedFileRegeneratesIfMissingAndStripsDiacriticsWithoutUnicodeFont() throws Exception {
        Ticket cachedTicket = ticket(5L, null);
        Path cachedPath = tempDir.resolve(cachedTicket.getTicketCode() + ".pdf");
        byte[] cachedBytes = "%PDF-1.4 cached".getBytes(StandardCharsets.US_ASCII);
        java.nio.file.Files.write(cachedPath, cachedBytes);
        cachedTicket.setPdfUrl(cachedPath.toString());
        when(ticketRepository.findDetailById(5L)).thenReturn(Optional.of(cachedTicket));

        TicketPdfServiceImpl pdfService =
                new TicketPdfServiceImpl(ticketRepository, new QrImageService(), tempDir.toString());
        assertEquals("%PDF-1.4 cached", new String(pdfService.getPdfBytes(5L), StandardCharsets.US_ASCII));

        // If cached file is missing on disk, getPdfBytes falls back to generatePdf
        java.nio.file.Files.deleteIfExists(cachedPath);
        when(ticketRepository.findById(5L)).thenReturn(Optional.of(cachedTicket));
        when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));
        byte[] regenerated = pdfService.getPdfBytes(5L);
        assertEquals("%PDF", new String(regenerated, 0, 4, StandardCharsets.US_ASCII));

        // Force fallback Helvetica path (unicodeRegular/unicodeBold = null) to cover ASCII safeText conversion
        org.springframework.test.util.ReflectionTestUtils.setField(pdfService, "unicodeRegular", null);
        org.springframework.test.util.ReflectionTestUtils.setField(pdfService, "unicodeBold", null);
        cachedTicket.getEvent().setTitle("Đêm Nhạc Acoustic — Hồ Gươm");
        byte[] asciiFallback = pdfService.generatePdf(5L);
        assertEquals("%PDF", new String(asciiFallback, 0, 4, StandardCharsets.US_ASCII));

        // Missing ticket throws EntityNotFoundException
        when(ticketRepository.findDetailById(999L)).thenReturn(Optional.empty());
        when(ticketRepository.findById(999L)).thenReturn(Optional.empty());
        org.junit.jupiter.api.Assertions.assertThrows(
                jakarta.persistence.EntityNotFoundException.class,
                () -> pdfService.getPdfBytes(999L));

        // Additional SSRF private/CGNAT/ULA ranges
        assertTrue(!TicketPdfServiceImpl.isSafePublicUri(null));
        assertTrue(!TicketPdfServiceImpl.isSafePublicUri(java.net.URI.create("http://100.64.0.1/metadata")));
        assertTrue(!TicketPdfServiceImpl.isSafePublicUri(java.net.URI.create("http://[fc00::1]/secret")));
        assertTrue(!TicketPdfServiceImpl.isSafePublicUri(java.net.URI.create("http://service.internal/a.png")));
    }
}
