package huce.fit.ezticket_backend.service.mail;

import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.OrderItem;
import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;

/**
 * SCRUM-28: gửi email xác nhận đơn kèm PDF vé (BR-10, US-KH-05, H-NEW-03, H-NEW-06).
 * - Luồng nền sau thanh toán: bắt và log lỗi SMTP để không ảnh hưởng trạng thái đơn PAID.
 * - Luồng Admin gửi lại email thủ công (sendOrderConfirmationStrict): báo lỗi 503 rõ ràng nếu máy chủ SMTP không gửi được.
 */
@Slf4j
@Service
public class OrderMailServiceImpl implements OrderMailService {

    private static final DateTimeFormatter DATE_TIME_FMT =
            DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");

    private final JavaMailSender mailSender;
    private final TemplateEngine templateEngine;
    private final TicketPdfService ticketPdfService;
    private final OrderRepository orderRepository;
    private final TicketRepository ticketRepository;
    private final TransactionTemplate transactionTemplate;

    @Value("${app.mail.from:no-reply@ezticket.vn}")
    private String mailFrom;

    @Value("${app.mail.enabled:true}")
    private boolean mailEnabled = true;

    public OrderMailServiceImpl(JavaMailSender mailSender,
                                TemplateEngine templateEngine,
                                TicketPdfService ticketPdfService,
                                OrderRepository orderRepository,
                                TicketRepository ticketRepository) {
        this(mailSender, templateEngine, ticketPdfService, orderRepository, ticketRepository, null);
    }

    @Autowired
    public OrderMailServiceImpl(JavaMailSender mailSender,
                                TemplateEngine templateEngine,
                                TicketPdfService ticketPdfService,
                                OrderRepository orderRepository,
                                TicketRepository ticketRepository,
                                TransactionTemplate transactionTemplate) {
        this.mailSender = mailSender;
        this.templateEngine = templateEngine;
        this.ticketPdfService = ticketPdfService;
        this.orderRepository = orderRepository;
        this.ticketRepository = ticketRepository;
        this.transactionTemplate = transactionTemplate;
    }

    @Override
    public void sendOrderConfirmation(Long orderId, List<Long> ticketIds) {
        sendOrderConfirmation(orderId, ticketIds, null, null);
    }

    @Override
    public void sendOrderConfirmation(Long orderId, List<Long> ticketIds, String recipientEmail, String recipientName) {
        if (!mailEnabled) {
            log.info("Order confirmation email skipped because email delivery is disabled, orderId={}", orderId);
            return;
        }
        try {
            doSend(orderId, ticketIds, recipientEmail, recipientName);
        } catch (MailException | MessagingException | IllegalStateException | IllegalArgumentException e) {
            String target = (recipientEmail != null && recipientEmail.contains("@"))
                    ? recipientEmail.trim()
                    : resolveRecipientSafe(orderId);
            log.warn("[SCRUM-28] Gui email that bai orderId={} toi={} lyDo={}: {}",
                    orderId, maskEmail(target),
                    e.getClass().getSimpleName(), e.getMessage());
        } catch (Exception e) {
            log.warn("[SCRUM-28] Gui email that bai (unexpected) orderId={} lyDo={}: {}",
                    orderId, e.getClass().getSimpleName(), e.getMessage());
        }
    }

    @Override
    public void sendOrderConfirmationStrict(Long orderId, List<Long> ticketIds, String recipientEmail, String recipientName) {
        if (!mailEnabled) {
            throw new BookingException(HttpStatus.SERVICE_UNAVAILABLE, "MAIL_DISABLED",
                    "Tính năng gửi email đang tạm tắt.");
        }
        try {
            doSend(orderId, ticketIds, recipientEmail, recipientName);
        } catch (IllegalArgumentException ex) {
            throw new BookingException(HttpStatus.BAD_REQUEST, "INVALID_MAIL_DATA", ex.getMessage());
        } catch (MailException | MessagingException | IllegalStateException ex) {
            log.warn("[SCRUM-28] Admin gui lai email that bai orderId={} lyDo={}: {}",
                    orderId, ex.getClass().getSimpleName(), ex.getMessage());
            throw new BookingException(HttpStatus.SERVICE_UNAVAILABLE, "MAIL_SEND_FAILED",
                    "Không thể gửi email xác nhận lúc này. Vui lòng kiểm tra cấu hình máy chủ SMTP.");
        }
    }

    private record MailData(
            String orderCode,
            String recipient,
            String fullName,
            String eventTitle,
            String startTime,
            String venue,
            List<Map<String, Object>> items,
            String totalStr,
            List<Ticket> tickets
    ) {}

    private void doSend(Long orderId, List<Long> ticketIds, String overrideEmail, String overrideName) throws MessagingException {
        if (orderId == null || ticketIds == null || ticketIds.isEmpty()) {
            throw new IllegalArgumentException("orderId/ticketIds khong duoc rong");
        }
        MailData data = inReadTx(() -> {
            Order order = orderRepository.findForMail(orderId)
                    .orElseThrow(() -> new IllegalStateException("Khong tim thay don hang id=" + orderId));
            List<Ticket> tickets = ticketRepository.findAllByIdIn(ticketIds);
            if (tickets.isEmpty()) {
                throw new IllegalStateException("Khong tim thay ve nao cho orderId=" + orderId);
            }
            if (tickets.stream().anyMatch(ticket -> ticket.getOrder() == null
                    || !orderId.equals(ticket.getOrder().getId()))) {
                throw new IllegalArgumentException("Danh sach ve khong thuoc cung don hang");
            }
            String recipient = (overrideEmail != null && overrideEmail.trim().contains("@"))
                    ? overrideEmail.trim()
                    : (order.getUser() != null ? order.getUser().getEmail() : null);
            if (recipient == null || recipient.isBlank()) {
                throw new IllegalStateException("Don hang thieu email nguoi nhan, orderId=" + orderId);
            }
            String fullName = (overrideName != null && !overrideName.isBlank())
                    ? overrideName.trim()
                    : (order.getUser() != null && order.getUser().getFullName() != null
                    ? order.getUser().getFullName() : "Quý khách");

            Ticket first = tickets.get(0);
            String eventTitle = first.getEvent() != null ? first.getEvent().getTitle() : "Sự kiện EzTicket";
            String startTime = first.getEvent() != null && first.getTicketType().getShowing().getStartTime() != null
                    ? first.getTicketType().getShowing().getStartTime().format(DATE_TIME_FMT) : "Đang cập nhật";
            String venue = first.getEvent() != null
                    ? joinNonBlank(first.getEvent().getVenue(), first.getEvent().getCity()) : "Đang cập nhật";

            return new MailData(
                    order.getOrderCode(),
                    recipient,
                    fullName,
                    eventTitle,
                    startTime,
                    venue,
                    buildItems(order),
                    formatVnd(order.getTotalAmount()),
                    tickets
            );
        });

        Context ctx = new Context(Locale.forLanguageTag("vi-VN"));
        ctx.setVariable("fullName", data.fullName());
        ctx.setVariable("orderCode", data.orderCode());
        ctx.setVariable("eventTitle", data.eventTitle());
        ctx.setVariable("startTime", data.startTime());
        ctx.setVariable("venue", data.venue());
        ctx.setVariable("items", data.items());
        ctx.setVariable("totalAmount", data.totalStr());
        ctx.setVariable("ticketCount", data.tickets().size());
        String html = templateEngine.process("mail/order-confirmation", ctx);

        MimeMessage message = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
        helper.setFrom(mailFrom);
        helper.setTo(data.recipient());
        helper.setSubject("[EzTicket] Xác nhận đặt vé đơn " + data.orderCode());
        helper.setText(html, true);

        int attached = 0;
        for (Ticket ticket : data.tickets()) {
            byte[] pdf;
            try {
                pdf = ticketPdfService.getPdfBytes(ticket.getId());
            } catch (Exception e) {
                log.warn("[SCRUM-28] Thieu PDF, bo qua dinh kem orderId={} ticketId={} lyDo={}: {}",
                        orderId, ticket.getId(), e.getClass().getSimpleName(), e.getMessage());
                continue;
            }
            if (pdf == null || pdf.length == 0) {
                log.warn("[SCRUM-28] Thieu PDF (rong), bo qua dinh kem orderId={} ticketId={}",
                        orderId, ticket.getId());
                continue;
            }
            String code = ticket.getTicketCode() != null ? ticket.getTicketCode() : String.valueOf(ticket.getId());
            helper.addAttachment("ve-" + code + ".pdf", new ByteArrayResource(pdf));
            attached++;
        }
        if (attached == 0) {
            throw new IllegalStateException("Khong co file PDF nao de dinh kem, orderId=" + orderId);
        }

        mailSender.send(message);
        log.info("[SCRUM-28] Da gui email xac nhan orderId={} toi={} kem {} tep PDF",
                orderId, maskEmail(data.recipient()), attached);
    }

    private <T> T inReadTx(Supplier<T> supplier) {
        if (transactionTemplate == null) {
            return supplier.get();
        }
        TransactionTemplate readTx = new TransactionTemplate(transactionTemplate.getTransactionManager());
        readTx.setReadOnly(true);
        return readTx.execute(status -> supplier.get());
    }

    private List<Map<String, Object>> buildItems(Order order) {
        Map<String, Map<String, Object>> grouped = new LinkedHashMap<>();
        if (order.getOrderItems() != null && !order.getOrderItems().isEmpty()) {
            for (OrderItem item : order.getOrderItems()) {
                String name = item.getTicketType() != null ? item.getTicketType().getName() : "Vé";
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("name", name);
                row.put("quantity", item.getQuantity());
                row.put("unitPrice", formatVnd(item.getUnitPrice()));
                grouped.put(name, row);
            }
            return new ArrayList<>(grouped.values());
        }
        return List.of();
    }

    private String formatVnd(BigDecimal amount) {
        if (amount == null) {
            return "0 ₫";
        }
        NumberFormat fmt = NumberFormat.getNumberInstance(Locale.forLanguageTag("vi-VN"));
        fmt.setMaximumFractionDigits(0);
        return fmt.format(amount) + " ₫";
    }

    private String joinNonBlank(String... parts) {
        StringBuilder sb = new StringBuilder();
        for (String p : parts) {
            if (p != null && !p.isBlank()) {
                if (sb.length() > 0) {
                    sb.append(" - ");
                }
                sb.append(p.strip());
            }
        }
        return sb.length() == 0 ? "Đang cập nhật" : sb.toString();
    }

    private String resolveRecipientSafe(Long orderId) {
        try {
            return inReadTx(() -> orderRepository.findForMail(orderId)
                    .map(o -> o.getUser() != null ? o.getUser().getEmail() : null)
                    .orElse(null));
        } catch (Exception e) {
            return null;
        }
    }

    static String maskEmail(String email) {
        if (email == null || !email.contains("@")) {
            return "***";
        }
        String[] parts = email.split("@", 2);
        String local = parts[0];
        String masked = local.length() <= 2 ? "***" : local.substring(0, 2) + "***";
        return masked + "@" + parts[1];
    }
}
