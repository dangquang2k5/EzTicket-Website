package huce.fit.ezticket_backend.service;

import huce.fit.ezticket_backend.dto.booking.HoldTicketRequest;
import huce.fit.ezticket_backend.dto.booking.HoldTicketResponse;
import huce.fit.ezticket_backend.dto.order.OrderResponse;
import huce.fit.ezticket_backend.dto.payment.PaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.service.booking.BookingService;
import huce.fit.ezticket_backend.service.booking.OrderExpiryService;
import huce.fit.ezticket_backend.service.booking.OrderService;
import huce.fit.ezticket_backend.service.booking.PaymentService;
import huce.fit.ezticket_backend.service.mail.OrderMailService;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Application Service điều phối nghiệp vụ Đơn hàng & Giữ chỗ (theo Class Diagram v2),
 * ủy quyền cho các thành phần hạ tầng khóa phân tán / hết hạn giữ chỗ / gửi email vé.
 */
@Service
@RequiredArgsConstructor
public class OrdersService {

    private final BookingService bookingService;
    private final OrderService orderService;
    private final OrderExpiryService orderExpiryService;
    private final PaymentService paymentService;
    private final OrderRepository orderRepository;
    private final TicketRepository ticketRepository;
    private final TicketPdfService ticketPdfService;
    private final OrderMailService orderMailService;
    private final TransactionTemplate transactionTemplate;
    private final Clock bookingClock;

    public HoldTicketResponse createHoldOrder(String email, HoldTicketRequest req) {
        return bookingService.hold(email, req);
    }

    @Transactional(readOnly = true)
    public Page<OrderResponse> listMine(String email, Pageable pageable) {
        return orderService.listMine(email, null, pageable);
    }

    @Transactional(readOnly = true)
    public Page<OrderResponse> listMine(String email, OrderStatus status, Pageable pageable) {
        return orderService.listMine(email, status, pageable);
    }

    @Transactional(readOnly = true)
    public OrderResponse getDetail(Long orderId, String email, boolean isAdmin) {
        return orderService.getDetail(orderId, email, isAdmin);
    }

    @Transactional
    public OrderResponse cancelOrder(Long orderId, String email, boolean isAdmin, String reason) {
        return orderService.cancel(orderId, email, isAdmin, reason);
    }

    @Transactional
    public int expireOverdue(LocalDateTime now) {
        return orderExpiryService.expireOverdue(now);
    }

    @Transactional
    public int expireOverdueHolds() {
        return orderExpiryService.expireOverdue(LocalDateTime.now(bookingClock));
    }

    public PaymentResponse payLegacy(Long orderId, String email, PaymentRequest req) {
        return paymentService.pay(orderId, email, req);
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> listAllOrders() {
        return orderRepository.findAllByOrderByCreatedAtDescIdDesc().stream()
                .map(order -> {
                    OrderResponse dto = orderService.toResponse(order);
                    // Revenue requires explicit payment confirmation, even for legacy orders.
                    if (order.getStatus() == OrderStatus.PAID && order.getPaymentStatus() == null) {
                        dto.setPaymentStatus(null);
                    }
                    return dto;
                })
                .toList();
    }

    public Map<String, Object> resendOrderEmail(Long orderId, String overrideRecipientEmail) {
        record ResendTarget(String orderCode, String recipient, List<Long> ticketIds) {}

        TransactionTemplate readTx = new TransactionTemplate(transactionTemplate.getTransactionManager());
        readTx.setReadOnly(true);
        ResendTarget target = readTx.execute(status -> {
            Order order = orderRepository.findForMail(orderId)
                    .orElseThrow(BookingException::orderNotFound);
            if (order.getStatus() != OrderStatus.PAID) {
                throw BookingException.invalidOrderStatus(
                        "Chỉ có thể gửi lại email vé cho đơn đã thanh toán (PAID). Trạng thái hiện tại: " + order.getStatus());
            }
            List<Ticket> tickets = ticketRepository.findByOrderId(orderId);
            if (tickets.isEmpty()) {
                throw BookingException.invalidOrderStatus("Đơn hàng chưa có vé được phát hành để gửi email.");
            }
            String recipient = (overrideRecipientEmail != null && overrideRecipientEmail.trim().contains("@"))
                    ? overrideRecipientEmail.trim()
                    : (order.getUser() != null ? order.getUser().getEmail() : "");
            if (recipient == null || !recipient.contains("@")) {
                throw BookingException.invalid("INVALID_EMAIL", "Không tìm thấy địa chỉ email nhận vé hợp lệ.");
            }
            List<Long> ticketIds = tickets.stream().map(Ticket::getId).toList();
            return new ResendTarget(order.getOrderCode(), recipient, ticketIds);
        });

        for (Long ticketId : target.ticketIds()) {
            ticketPdfService.getPdfBytes(ticketId);
        }
        orderMailService.sendOrderConfirmationStrict(orderId, target.ticketIds(), target.recipient(), null);
        return Map.of(
                "orderId", orderId,
                "orderCode", target.orderCode(),
                "recipientEmail", target.recipient(),
                "ticketCount", target.ticketIds().size()
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getOrdersSummary() {
        long total = 0;
        long paid = 0;
        long holding = 0;
        long expired = 0;
        long cancelled = 0;
        long totalRevenue = 0;
        for (Object[] row : orderRepository.summarizeByStatus()) {
            if (row == null || row.length < 3 || !(row[0] instanceof OrderStatus status) || !(row[1] instanceof Number cnt)) {
                continue;
            }
            long count = cnt.longValue();
            total += count;
            BigDecimal sum = row[2] instanceof BigDecimal bd ? bd
                    : (row[2] instanceof Number num ? BigDecimal.valueOf(num.longValue()) : BigDecimal.ZERO);
            switch (status) {
                case PAID -> {
                    paid += count;
                    totalRevenue += sum.longValue();
                }
                case HOLDING, PENDING -> holding += count;
                case EXPIRED -> expired += count;
                case CANCELLED -> cancelled += count;
            }
        }
        return Map.of(
                "total", total,
                "paid", paid,
                "holding", holding,
                "expired", expired,
                "cancelled", cancelled,
                "totalRevenue", totalRevenue
        );
    }
}
