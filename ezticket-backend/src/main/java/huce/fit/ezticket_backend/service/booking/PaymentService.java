package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.dto.payment.PaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.OrderItem;
import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import huce.fit.ezticket_backend.event.OrderPaidEvent;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.repository.TicketTypeRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RLock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Thanh toan don HOLDING (API Spec 8.4, BR-03, BR-06).
 *
 * <p>Trong mot transaction: khoa bi quan tung ticket_type, kiem tra va tru
 * sold_quantity, chuyen don sang PAID, phat OrderPaidEvent de worker sinh ve.
 * Khoa Redis duoc giu den khi commit xong.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {

    private static final String SUPPORTED_METHOD = "VN_PAY_SANDBOX";

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final TicketTypeRepository ticketTypeRepository;
    private final TicketRepository ticketRepository;
    private final ReservationService reservationService;
    private final ApplicationEventPublisher eventPublisher;

    @Value("${app.booking.lock-wait-seconds:5}")
    private long lockWaitSeconds;

    @Value("${app.booking.lock-lease-seconds:15}")
    private long lockLeaseSeconds;

    @Transactional
    public PaymentResponse pay(Long orderId, String email, PaymentRequest request) {
        if (request.getPaymentMethod() == null
                || !SUPPORTED_METHOD.equals(request.getPaymentMethod())) {
            throw BookingException.unsupportedPaymentMethod();
        }

        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(BookingException::orderNotFound);
        if (!order.getUser().getEmail().equals(email)) {
            throw BookingException.forbidden();
        }
        if (order.getStatus() != OrderStatus.HOLDING) {
            throw BookingException.invalidOrderStatus(
                    "Đơn hàng không ở trạng thái giữ chỗ (hiện tại: " + order.getStatus() + ")");
        }
        if (order.getHoldExpiresAt() == null
                || LocalDateTime.now().isAfter(order.getHoldExpiresAt())) {
            throw BookingException.holdExpired();
        }

        List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
        List<Long> ticketTypeIds = items.stream()
                .map(item -> item.getTicketType().getId())
                .distinct()
                .sorted(Comparator.naturalOrder())
                .toList();

        List<RLock> locks = acquireLocks(ticketTypeIds);
        boolean synchronizationRegistered = false;
        try {
            for (OrderItem item : items) {
                TicketType ticketType = ticketTypeRepository
                        .findByIdForUpdate(item.getTicketType().getId())
                        .orElseThrow(BookingException::ticketTypeNotFound);
                int sold = ticketType.getSoldQuantity() == null ? 0 : ticketType.getSoldQuantity();
                int newSold = sold + item.getQuantity();
                if (newSold > ticketType.getTotalQuantity()) {
                    throw BookingException.soldOut();
                }
                ticketType.setSoldQuantity(newSold);
                if (newSold == ticketType.getTotalQuantity()) {
                    ticketType.setStatus(TicketTypeStatus.SOLD_OUT);
                }
            }

            LocalDateTime paidAt = LocalDateTime.now();
            order.setStatus(OrderStatus.PAID);
            order.setPaidAt(paidAt);
            order.setPaymentMethod(SUPPORTED_METHOD);
            order.setPaymentRef("PAY-" + order.getOrderCode());
            orderRepository.save(order);

            // Worker sinh ve chay AFTER_COMMIT; khong chan response thanh toan.
            eventPublisher.publishEvent(new OrderPaidEvent(orderId));
            registerAfterCompletion(orderId, locks);
            synchronizationRegistered = true;

            List<PaymentResponse.TicketSummary> tickets = ticketRepository.findByOrderId(orderId)
                    .stream()
                    .map(this::toSummary)
                    .toList();

            log.info("Thanh toan thanh cong orderId={} user={} soVe={}",
                    orderId, email, items.stream().mapToInt(OrderItem::getQuantity).sum());
            return PaymentResponse.builder()
                    .orderId(orderId)
                    .orderCode(order.getOrderCode())
                    .status(OrderStatus.PAID.name())
                    .totalAmount(order.getTotalAmount())
                    .transactionId(order.getPaymentRef())
                    .paidAt(paidAt)
                    .tickets(tickets)
                    .build();
        } finally {
            if (!synchronizationRegistered) {
                releaseLocks(locks);
            }
        }
    }

    private PaymentResponse.TicketSummary toSummary(Ticket ticket) {
        return PaymentResponse.TicketSummary.builder()
                .code(ticket.getTicketCode())
                .qrContent(ticket.getQrPayload() + "." + ticket.getQrSignature())
                .status(ticket.getStatus().name())
                .build();
    }

    private void registerAfterCompletion(Long orderId, List<RLock> locks) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                releaseLocks(locks);
                if (status == STATUS_COMMITTED) {
                    // Da tru kho trong DB nen chi can giai phong bo dem giu cho.
                    reservationService.release(orderId);
                }
            }
        });
    }

    private List<RLock> acquireLocks(List<Long> ticketTypeIds) {
        List<RLock> acquired = new ArrayList<>();
        try {
            for (Long ticketTypeId : ticketTypeIds) {
                RLock lock = reservationService.ticketTypeLock(ticketTypeId);
                boolean locked = lock.tryLock(lockWaitSeconds, lockLeaseSeconds, TimeUnit.SECONDS);
                if (!locked) {
                    throw BookingException.ticketBusy();
                }
                acquired.add(lock);
            }
            return acquired;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            releaseLocks(acquired);
            throw BookingException.ticketBusy();
        } catch (RuntimeException e) {
            releaseLocks(acquired);
            throw e;
        }
    }

    private void releaseLocks(List<RLock> locks) {
        for (int i = locks.size() - 1; i >= 0; i--) {
            RLock lock = locks.get(i);
            try {
                if (lock.isHeldByCurrentThread()) {
                    lock.unlock();
                }
            } catch (Exception e) {
                log.warn("Khong mo duoc khoa {}", lock.getName());
            }
        }
    }
}
