package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.dto.payment.PaymentRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentResponse;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.service.payment.PaymentTransactionService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Thanh toán đơn HOLDING qua endpoint POST /api/orders/{id}/payment (API Spec 8.4, BR-03, BR-06).
 * Đồng bộ hoàn toàn với PaymentTransactionService: khóa phân tán TicketInventoryLock trước khi mở transaction,
 * sinh vé đồng bộ, dọn ReservationStore sau commit, phát OrderPaidEvent (sinh PDF + gửi mail) và InventoryChangedEvent.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {

    private static final String SUPPORTED_METHOD = "VN_PAY_SANDBOX";

    private final OrderItemRepository orderItemRepository;
    private final TicketInventoryLock inventoryLock;
    private final PaymentTransactionService paymentTransactionService;

    public PaymentResponse pay(Long orderId, String email, PaymentRequest request) {
        if (request == null || request.getPaymentMethod() == null
                || !SUPPORTED_METHOD.equals(request.getPaymentMethod())) {
            throw BookingException.unsupportedPaymentMethod();
        }

        List<Long> ticketTypeIds = orderItemRepository.findTicketTypeIdsByOrderId(orderId);
        if (ticketTypeIds.isEmpty()) {
            throw BookingException.orderNotFound();
        }

        PaymentResponse response = inventoryLock.withLocks(ticketTypeIds, () ->
                paymentTransactionService.payOrder(orderId, ticketTypeIds, email, SUPPORTED_METHOD));

        log.info("Thanh toan thanh cong orderId={} user={} soVe={}",
                orderId, email, response.getTickets() != null ? response.getTickets().size() : 0);
        return response;
    }
}
