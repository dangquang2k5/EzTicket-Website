package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class MockPaymentService {
    private final OrderItemRepository items;
    private final TicketInventoryLock locks;
    private final PaymentTransactionService transactions;

    public PaymentStatusResponse confirm(Long orderId, String actorEmail, boolean isAdmin, String paymentMethod) {
        return confirm(orderId, actorEmail, isAdmin, paymentMethod, null);
    }

    public PaymentStatusResponse confirm(
            Long orderId,
            String actorEmail,
            boolean isAdmin,
            String paymentMethod,
            CheckoutDetailsRequest details) {
        var ids = items.findTicketTypeIdsByOrderId(orderId);
        if (ids.isEmpty()) {
            throw new PaymentException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng.");
        }
        return locks.withLocks(ids, () -> transactions.confirmMock(orderId, ids, actorEmail, isAdmin, paymentMethod, details));
    }
}
